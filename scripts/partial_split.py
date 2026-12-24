import argparse
import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np

from algorithms.market import generate_market
from analytics.estimators import estimate
from analytics.ground_truth import true_lift
from analytics.inference import SHIP_THRESHOLD, interval, ship
from analytics.read import metrics_path
from engine.simulator import calibrate_budgets, run_experiment
from engine.traffic import generate_arrivals
from scripts.model_experiment import BASE_CFG, fit_with_stats, make_run_cfg, save_metrics

PARTIAL_CFG = {
    **BASE_CFG,
    "auction": {**BASE_CFG["auction"], "budget_mix": 0.5},
    "traffic": {**BASE_CFG["traffic"], "auctions_per_day": 25_000},
}
RULES = (
    "none",
    "top_10",
    "top_25",
    "top_50",
    "top_100",
    "random_25",
    "random_100",
    "runs_out",
    "all",
)
TOP_KS = (10, 25, 50, 100)
RANDOM_KS = (25, 100)
MAX_WORKERS = 4
RUNS_OUT_SHARE = 0.9
RANDOM_TAG = 18


def seed_inputs(cfg):
    seeds = np.random.SeedSequence(cfg["experiment"]["master_seed"]).spawn(5)
    market_rng, traffic_rng = map(np.random.default_rng, seeds[:2])
    return generate_market(cfg, market_rng), generate_arrivals(cfg, traffic_rng)


def compute_budgets(cfg, market, arrivals, models):
    # stream 4 matches run_experiment so budgets do not shift with router draws
    budget_rng = np.random.default_rng(
        np.random.SeedSequence(cfg["experiment"]["master_seed"]).spawn(5)[4]
    )
    return calibrate_budgets(cfg, market, arrivals, budget_rng, models=models)


def pre_runs_out(control_out, budgets):
    # only days before the test, a real team cannot see the test days yet
    pre = control_out["day"] < 0
    n_days = len(np.unique(control_out["day"][pre]))
    if n_days == 0:
        return []
    won = pre & (control_out["adv_id"] >= 0)
    spend = np.bincount(
        control_out["adv_id"][won],
        weights=control_out["revenue"][won],
        minlength=len(budgets),
    )
    avg_spend = spend / n_days
    return np.flatnonzero((budgets > 0) & (avg_spend > RUNS_OUT_SHARE * budgets)).tolist()


def choose_splits(budgets, control_out, seed):
    # stable sort keeps top_k sets nested even when budgets tie
    order = np.argsort(-budgets, kind="stable")
    perm = np.random.default_rng([seed, RANDOM_TAG]).permutation(len(budgets))
    splits = {"none": [], "all": None, "runs_out": pre_runs_out(control_out, budgets)}
    for k in TOP_KS:
        splits[f"top_{k}"] = order[:k].tolist()
    for k in RANDOM_KS:
        splits[f"random_{k}"] = perm[:k].tolist()
    return splits


def arm_rev_parts(out, arm, is_group):
    mask = (out["day"] >= 0) & (out["arm"] == arm)
    n_auctions = int(mask.sum())
    if n_auctions == 0:
        raise ValueError(f"no experiment auctions for arm {arm}")
    won = mask & (out["adv_id"] >= 0)
    in_group = np.zeros(len(out["day"]), dtype=bool)
    in_group[won] = is_group[out["adv_id"][won]]
    group_rev = float(out["revenue"][won & in_group].sum() / n_auctions)
    rest_rev = float(out["revenue"][won & ~in_group].sum() / n_auctions)
    return group_rev, rest_rev


def lift_parts(old_out, new_out, group_advs, n_advs):
    is_group = np.zeros(n_advs, dtype=bool)
    is_group[np.asarray(group_advs, dtype=np.intp)] = True
    old_group, old_rest = arm_rev_parts(old_out, 0, is_group)
    new_group, new_rest = arm_rev_parts(new_out, 1, is_group)
    old_all = old_group + old_rest
    if old_all == 0:
        raise ValueError("old arm revenue is zero")
    return (new_group - old_group) / old_all, (new_rest - old_rest) / old_all


def compute_overflow(out, budgets, control_rev_per_day):
    exp = out["day"] >= 0
    n_days = len(np.unique(out["day"][exp]))
    n_total = int(exp.sum())
    if n_days == 0 or n_total == 0:
        raise ValueError("no experiment auctions found")
    if control_rev_per_day <= 0:
        raise ValueError("control revenue per day must be positive")

    overflows = []
    for arm in (0, 1):
        arm_mask = exp & (out["arm"] == arm)
        share = float(arm_mask.sum() / n_total)
        if share == 0:
            raise ValueError(f"no experiment auctions for arm {arm}")
        won = arm_mask & (out["adv_id"] >= 0)
        spend_per_day = (
            np.bincount(
                out["adv_id"][won],
                weights=out["revenue"][won],
                minlength=len(budgets),
            )
            / n_days
        )
        scaled = spend_per_day / share
        # clip each advertiser before summing so spare budget cannot hide overflow
        above = float(np.maximum(0.0, scaled - budgets).sum())
        overflows.append(above / control_rev_per_day)
    return overflows[0], overflows[1]


def seed_cache_path(root, seed):
    return Path(root) / f"seed_{seed}.json"


def make_cache_cfg(base_cfg, budgets):
    raw = {"base_cfg": base_cfg, "budgets": [float(b) for b in budgets]}
    return json.loads(json.dumps(raw, sort_keys=True))


def load_cached_seed(root, seed, cache_cfg):
    path = seed_cache_path(root, seed)
    if not path.exists():
        return None
    saved = json.loads(path.read_text(encoding="utf-8"))
    if saved.get("config") != cache_cfg:
        return None
    return saved["result"]


def save_cached_seed(root, seed, cache_cfg, result):
    path = seed_cache_path(root, seed)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    payload = {"config": cache_cfg, "result": result}
    tmp.write_text(json.dumps(payload, indent=1, default=float), encoding="utf-8")
    tmp.replace(path)


def run_one_split(base_cfg, name, split_advs, seed, budget, root, fit_fn):
    cfg = make_run_cfg(base_cfg, "budget_split", seed, budget)
    if split_advs is None:
        cfg["experiment"].pop("split_advs", None)
    else:
        cfg["experiment"]["split_advs"] = list(split_advs)
    out = run_experiment(cfg, fit_models=fit_fn)
    path = metrics_path(root, f"split_{name}", budget, seed)
    save_metrics(path, out)
    return out, path


def run_budget(base_cfg, seed, budget, root, market, arrivals, models):
    def reuse_models(_cfg, _market):
        return models

    def reuse_same(_cfg, _market):
        return models[0], models[0]

    globals_out = {}
    global_paths = {}
    for folder in ("global_control", "global_treatment"):
        cfg = make_run_cfg(base_cfg, folder, seed, budget)
        out = run_experiment(cfg, fit_models=reuse_models)
        path = metrics_path(root, folder, budget, seed)
        save_metrics(path, out)
        globals_out[folder] = out
        global_paths[folder] = path

    control_out = globals_out["global_control"]
    treatment_out = globals_out["global_treatment"]
    gc_exp = control_out["day"] >= 0
    gc_days = len(np.unique(control_out["day"][gc_exp]))
    control_rev_per_day = float(control_out["revenue"][gc_exp].sum() / gc_days)

    budget_cfg = make_run_cfg(base_cfg, "budget_split", seed, budget)
    budgets = compute_budgets(budget_cfg, market, arrivals, models)
    total_money = float(budgets.sum())
    n_advs = len(budgets)

    splits = choose_splits(budgets, control_out, seed)
    truth = true_lift(global_paths["global_treatment"], global_paths["global_control"])
    should_ship = truth > SHIP_THRESHOLD

    same_out, _ = run_one_split(base_cfg, "same_model", [], seed, budget, root, reuse_same)
    same_old, same_new = compute_overflow(same_out, budgets, control_rev_per_day)

    rules = {}
    for name in RULES:
        split_advs = splits[name]
        out, path = run_one_split(base_cfg, name, split_advs, seed, budget, root, reuse_models)
        est = estimate(path, "budget_split")
        low, high = interval(est)
        did_ship = ship(est)

        # compare none and all on the 25 biggest budgets so every row shares a reference
        part_advs = splits["top_25"] if name in ("none", "all") else split_advs
        part_group, part_rest = lift_parts(out, out, part_advs, n_advs)
        true_group, true_rest = lift_parts(control_out, treatment_out, part_advs, n_advs)
        overflow_old, overflow_new = compute_overflow(out, budgets, control_rev_per_day)

        if split_advs is None:
            n_split = n_advs
            money_share = 1.0
        else:
            n_split = len(split_advs)
            money_share = float(budgets[split_advs].sum() / total_money) if total_money > 0 else 0.0

        rules[name] = {
            "n_split": n_split,
            "money_share": money_share,
            "lift": est.lift,
            "low": low,
            "high": high,
            "ship": did_ship,
            "right": did_ship == should_ship,
            "part_group": part_group,
            "part_rest": part_rest,
            "true_part_group": true_group,
            "true_part_rest": true_rest,
            "overflow_old": overflow_old,
            "overflow_new": overflow_new,
        }

    return {
        "truth": truth,
        "same_model": {"overflow_old": same_old, "overflow_new": same_new},
        "rules": rules,
    }


def run_seed(seed, budgets, root, base_cfg=None):
    base_cfg = base_cfg or PARTIAL_CFG
    seed_cfg = make_run_cfg(base_cfg, "global_control", seed, budgets[0])
    market, arrivals = seed_inputs(seed_cfg)
    models, model_stats = fit_with_stats(seed_cfg, market)
    by_budget = {}
    for budget in budgets:
        by_budget[str(float(budget))] = run_budget(
            base_cfg, seed, budget, root, market, arrivals, models
        )
    return {"seed": seed, "model": model_stats, "budgets": by_budget}


def run_or_load_seed(seed, budgets, root, base_cfg, cache_cfg):
    cached = load_cached_seed(root, seed, cache_cfg)
    if cached is not None:
        return cached, True
    result = run_seed(seed, budgets, root, base_cfg)
    save_cached_seed(root, seed, cache_cfg, result)
    return result, False


def print_budget_table(results, budget):
    bk = str(float(budget))
    n_seeds = len(results)
    mean_truth = float(np.mean([r["budgets"][bk]["truth"] for r in results]))
    print(f"budget={budget} mean_truth={mean_truth:+.2%}")
    print(
        f"{'rule':11s} {'split':>5s} {'money':>7s} {'truth':>7s} {'lift':>7s} "
        f"{'abs_err':>7s} {'wrong':>6s} {'worse':>6s}"
    )
    for name in RULES:
        rows = [r["budgets"][bk]["rules"][name] for r in results]
        truths = [r["budgets"][bk]["truth"] for r in results]
        none_errs = [
            abs(r["budgets"][bk]["rules"]["none"]["lift"] - t)
            for r, t in zip(results, truths, strict=True)
        ]
        errs = [abs(row["lift"] - t) for row, t in zip(rows, truths, strict=True)]
        n_split = float(np.mean([row["n_split"] for row in rows]))
        money = float(np.mean([row["money_share"] for row in rows]))
        mean_lift = float(np.mean([row["lift"] for row in rows]))
        mean_err = float(np.mean(errs))
        wrong = sum(not row["right"] for row in rows)
        worse = sum(err > n_err for err, n_err in zip(errs, none_errs, strict=True))
        print(
            f"{name:11s} {n_split:5.1f} {money:7.1%} {mean_truth:+7.2%} {mean_lift:+7.2%} "
            f"{mean_err:7.2%} {wrong:2d}/{n_seeds:<3d} {worse:2d}/{n_seeds:<3d}"
        )

    print(
        f"{'rule':11s} {'meas_grp':>9s} {'meas_rest':>10s} {'true_grp':>9s} {'true_rest':>10s}"
    )
    for name in RULES:
        rows = [r["budgets"][bk]["rules"][name] for r in results]
        mg = float(np.mean([row["part_group"] for row in rows]))
        mr = float(np.mean([row["part_rest"] for row in rows]))
        tg = float(np.mean([row["true_part_group"] for row in rows]))
        tr = float(np.mean([row["true_part_rest"] for row in rows]))
        print(f"{name:11s} {mg:+9.2%} {mr:+10.2%} {tg:+9.2%} {tr:+10.2%}")

    print("overflow")
    for name in ("none", "all", "same_model"):
        if name == "same_model":
            olds = [r["budgets"][bk]["same_model"]["overflow_old"] for r in results]
            news = [r["budgets"][bk]["same_model"]["overflow_new"] for r in results]
        else:
            olds = [r["budgets"][bk]["rules"][name]["overflow_old"] for r in results]
            news = [r["budgets"][bk]["rules"][name]["overflow_new"] for r in results]
        print(
            f"  {name:11s} old={float(np.mean(olds)):.2%} new={float(np.mean(news)):.2%}"
        )

    noise_max = max(
        max(
            r["budgets"][bk]["same_model"]["overflow_old"],
            r["budgets"][bk]["same_model"]["overflow_new"],
        )
        for r in results
    )
    flagged = 0
    for r in results:
        b = r["budgets"][bk]
        none_row = b["rules"]["none"]
        sm = b["same_model"]
        err = abs(none_row["lift"] - b["truth"])
        hit = none_row["overflow_old"] > noise_max or none_row["overflow_new"] > noise_max
        flagged += int(hit)
        flag_text = "yes" if hit else "no"
        print(
            f"  seed={r['seed']} abs_err={err:.2%} "
            f"none=({none_row['overflow_old']:.2%}, {none_row['overflow_new']:.2%}) "
            f"same=({sm['overflow_old']:.2%}, {sm['overflow_new']:.2%}) "
            f"above_max={flag_text}"
        )
    print(f"  none above same_model max ({noise_max:.2%}): {flagged}/{n_seeds}")


def print_results(results, budgets):
    for budget in budgets:
        print_budget_table(results, budget)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", nargs="+", type=int, default=list(range(10)))
    p.add_argument("--budgets", nargs="+", type=float, default=[0.4, 1.0, 2.0])
    p.add_argument("--root", default="data/partial")
    p.add_argument("--out", help="also save the numbers as JSON")
    p.add_argument("--workers", type=int, default=MAX_WORKERS)
    args = p.parse_args(argv)
    if not 1 <= args.workers <= MAX_WORKERS:
        p.error(f"--workers must be between 1 and {MAX_WORKERS}")

    base_cfg = PARTIAL_CFG
    budgets = tuple(args.budgets)
    cache_cfg = make_cache_cfg(base_cfg, budgets)
    total = len(args.seeds)
    by_seed = {}

    if args.workers == 1 or len(args.seeds) == 1:
        for i, seed in enumerate(args.seeds, start=1):
            result, was_cached = run_or_load_seed(seed, budgets, args.root, base_cfg, cache_cfg)
            by_seed[seed] = result
            state = "cached" if was_cached else "done"
            print(f"seed={seed} {state} ({i}/{total})", flush=True)
    else:
        with ProcessPoolExecutor(max_workers=min(args.workers, total)) as pool:
            futures = {
                pool.submit(run_or_load_seed, seed, budgets, args.root, base_cfg, cache_cfg): seed
                for seed in args.seeds
            }
            for i, fut in enumerate(as_completed(futures), start=1):
                seed = futures[fut]
                result, was_cached = fut.result()
                by_seed[seed] = result
                state = "cached" if was_cached else "done"
                print(f"seed={seed} {state} ({i}/{total})", flush=True)

    results = [by_seed[seed] for seed in args.seeds]
    print_results(results, budgets)
    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        saved = {"config": base_cfg, "results": results}
        out_path.write_text(json.dumps(saved, indent=1, default=float), encoding="utf-8")


if __name__ == "__main__":
    main()
