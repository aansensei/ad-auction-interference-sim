import argparse
import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from scipy import stats

from algorithms.market import generate_market
from analytics.estimators import cluster_estimate, estimate, ratio_estimate
from analytics.inference import interval, ship
from analytics.report import wilson
from engine.router import assign
from engine.runner import BUDGETS, DEFAULT_CFG, make_config
from engine.simulator import run_experiment
from engine.traffic import generate_arrivals
from engine.writer import MetricsWriter

SHARED_DESIGNS = (
    "naive_user",
    "switchback_1h",
    "switchback_4h",
    "switchback_12h",
    "cluster",
)
ALL_DESIGNS = (*SHARED_DESIGNS, "budget_split")
N_DRAWS = 20
DRAW_TAG = 21
MAX_WORKERS = 5


def make_aa_cfg():
    # copy nested dicts so DEFAULT_CFG keeps its own lift range
    return {
        **DEFAULT_CFG,
        "market": {**DEFAULT_CFG["market"], "lift_low": 0.0, "lift_high": 0.0},
    }


def sum_by_unit(unit, arm, revenue, n_units):
    y = np.zeros((2, n_units), dtype=np.float64)
    n = np.zeros((2, n_units), dtype=np.int64)
    for a in (0, 1):
        mask = arm == a
        y[a] = np.bincount(unit[mask], weights=revenue[mask], minlength=n_units)
        n[a] = np.bincount(unit[mask], minlength=n_units)
    # match unit_totals: empty units change g and degrees of freedom
    keep = n.sum(axis=0) > 0
    return y[:, keep], n[:, keep]


def score_ratio(out, unit_col, arm, n_units):
    exp = out["day"] >= 0
    y, n = sum_by_unit(out[unit_col][exp], arm[exp], out["revenue"][exp], n_units)
    return ratio_estimate(y, n)


def score_cluster(out, market, assignment, n_segments):
    won = out["adv_segment"] >= 0
    seg = out["adv_segment"][won]
    rev = out["revenue"][won]
    is_exp = out["day"][won] >= 0

    exp_y = np.bincount(seg[is_exp], weights=rev[is_exp], minlength=n_segments)
    pre_y = np.bincount(seg[~is_exp], weights=rev[~is_exp], minlength=n_segments)
    exp_n = np.bincount(seg[is_exp], minlength=n_segments)
    pre_n = np.bincount(seg[~is_exp], minlength=n_segments)
    # match _estimate_cluster: leave out segments with no winning auctions in both periods
    keep = (exp_n + pre_n) > 0

    seg_arm = np.zeros(n_segments, dtype=np.int64)
    seg_arm[market.adv_segment] = assignment.adv_arm
    return cluster_estimate(exp_y[keep], pre_y[keep], seg_arm[keep])


def pack_draw(est):
    low, high = interval(est)
    return {
        "log_lift": float(est.log_lift),
        "lift": float(est.lift),
        "se": float(est.se),
        "low": float(low),
        "high": float(high),
        "holds_zero": bool(low <= 0.0 <= high),
        "ship": bool(ship(est)),
    }


def score_shared(out, cfg, budget, seed, market, arrivals, n_draws=N_DRAWS):
    # same version in both arms: labels change no bid, so 1 run serves 5 designs
    streams = np.random.SeedSequence(seed).spawn(5)
    n_days = int(out["day"].max()) + 1
    n_segments = cfg["market"]["num_segments"]
    scores = {}
    for k, design in enumerate(SHARED_DESIGNS):
        design_cfg = make_config(cfg, design, budget, seed)
        # draw 0 uses the simulator's router stream so it matches a real run
        extra_rng = np.random.default_rng([seed, DRAW_TAG, k])
        rows = []
        for draw in range(n_draws):
            rng = np.random.default_rng(streams[2]) if draw == 0 else extra_rng
            assignment = assign(design_cfg, arrivals, market, rng)
            if design == "naive_user":
                est = score_ratio(out, "user_bucket", assignment.auction_arm, 100)
            elif design == "cluster":
                est = score_cluster(out, market, assignment, n_segments)
            else:
                est = score_ratio(out, "day", assignment.auction_arm, n_days)
            rows.append(pack_draw(est))
        scores[design] = rows
    return scores


def run_budget_split(cfg, budget, seed, root):
    # budget_split cuts every wallet in two, so it needs its own simulation
    bs_cfg = make_config(cfg, "budget_split", budget, seed)
    path = Path(root) / f".tmp_budget_split_b{budget}_s{seed}.parquet"
    try:
        writer = MetricsWriter(path)
        writer.add(run_experiment(bs_cfg))
        writer.close()
        est = estimate(path, "budget_split")
    finally:
        path.unlink(missing_ok=True)
    return [pack_draw(est)]


def job_cache_path(root, budget, seed):
    return Path(root) / f"budget={budget}_seed={seed}.json"


def make_cache_key(run_cfg, n_draws):
    return json.loads(json.dumps({"config": run_cfg, "n_draws": n_draws}, sort_keys=True))


def load_job(path, cache_key):
    if not path.exists():
        return None
    saved = json.loads(path.read_text(encoding="utf-8"))
    if saved.get("key") != cache_key:
        return None
    return saved["result"]


def save_job(path, cache_key, result):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps({"key": cache_key, "result": result}, indent=1), encoding="utf-8")
    tmp.replace(path)


def run_job(cfg, budget, seed, root, n_draws=N_DRAWS):
    run_cfg = make_config(cfg, "global_control", budget, seed)
    cache_key = make_cache_key(run_cfg, n_draws)
    path = job_cache_path(root, budget, seed)
    cached = load_job(path, cache_key)
    if cached is not None:
        return cached, True

    out = run_experiment(run_cfg)
    streams = np.random.SeedSequence(seed).spawn(5)
    market = generate_market(run_cfg, np.random.default_rng(streams[0]))
    arrivals = generate_arrivals(run_cfg, np.random.default_rng(streams[1]))

    designs = score_shared(out, cfg, budget, seed, market, arrivals, n_draws=n_draws)
    designs["budget_split"] = run_budget_split(cfg, budget, seed, root)
    result = {"budget": budget, "seed": seed, "designs": designs}
    save_job(path, cache_key, result)
    return result, False


def summarize_design(rows_by_market):
    n_markets = len(rows_by_market)
    draws = len(rows_by_market[0])
    n_tests = n_markets * draws

    lifts = np.array([[r["lift"] for r in m] for m in rows_by_market], dtype=np.float64)
    log_lifts = np.array([[r["log_lift"] for r in m] for m in rows_by_market], dtype=np.float64)
    ses = np.array([[r["se"] for r in m] for m in rows_by_market], dtype=np.float64)
    holds = np.array([[float(r["holds_zero"]) for r in m] for m in rows_by_market])
    ships = np.array([[bool(r["ship"]) for r in m] for m in rows_by_market])

    # draws inside one market share auctions, so average per market before taking SE
    market_lift = lifts.mean(axis=1)
    mean_lift = float(market_lift.mean())
    mean_lift_se = float(market_lift.std(ddof=1) / np.sqrt(n_markets)) if n_markets > 1 else None

    spread = float(log_lifts.std(ddof=1)) if n_tests > 1 else 0.0
    reported_se = float(np.sqrt(np.mean(ses**2)))
    ratio = float(spread / reported_se) if reported_se > 0 else float("nan")

    holds_count = int(holds.sum())
    holds_rate = float(holds.mean())
    market_holds = holds.mean(axis=1)
    if draws == 1 or n_markets < 2 or np.ptp(market_holds) == 0:
        holds_low, holds_high = wilson(holds_rate, n_markets)
        holds_se = None
    else:
        holds_se = float(market_holds.std(ddof=1) / np.sqrt(n_markets))
        q = float(stats.t.ppf(0.975, n_markets - 1))
        holds_low = max(0.0, holds_rate - q * holds_se)
        holds_high = min(1.0, holds_rate + q * holds_se)

    return {
        "markets": n_markets,
        "tests": n_tests,
        "mean_lift": mean_lift,
        "mean_lift_se": mean_lift_se,
        "spread": spread,
        "reported_se": reported_se,
        "ratio": ratio,
        "holds_zero_count": holds_count,
        "holds_zero": holds_rate,
        "holds_zero_se": holds_se,
        "holds_zero_low": holds_low,
        "holds_zero_high": holds_high,
        "launches": int(ships.sum()),
        "largest": float(np.max(np.abs(lifts))),
    }


def summarize(results, budgets=BUDGETS):
    out = {}
    for budget in budgets:
        b_rows = sorted((r for r in results if r["budget"] == budget), key=lambda r: r["seed"])
        out[budget] = {
            design: summarize_design([r["designs"][design] for r in b_rows])
            for design in ALL_DESIGNS
        }
    return out


def print_tables(summary):
    header = (
        f"{'design':15s} {'mkts':>4s} {'tests':>5s} {'mean lift (se)':>18s} "
        f"{'spread':>7s} {'rep_se':>7s} {'ratio':>6s} {'holds 0 (95% range)':>23s} "
        f"{'launch':>6s} {'largest':>8s}"
    )
    for budget, designs in summary.items():
        print(f"\nbudget={budget}")
        print(header)
        for design, s in designs.items():
            se = s["mean_lift_se"]
            se_text = f"({se * 100:.3f})" if se is not None else "(n/a)"
            mean_text = f"{s['mean_lift']:+.3%} {se_text}"
            holds_text = (
                f"{s['holds_zero']:.1%} ({s['holds_zero_low']:.1%} to {s['holds_zero_high']:.1%})"
            )
            print(
                f"{design:15s} {s['markets']:4d} {s['tests']:5d} {mean_text:>18s} "
                f"{s['spread']:7.5f} {s['reported_se']:7.5f} {s['ratio']:6.2f} "
                f"{holds_text:>23s} {s['launches']:6d} {s['largest']:8.2%}"
            )


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=50)
    p.add_argument("--workers", type=int, default=MAX_WORKERS)
    p.add_argument("--root", default="data/aa")
    p.add_argument("--out", default="data/aa/numbers.json")
    args = p.parse_args(argv)
    if args.seeds < 2:
        p.error("--seeds must be at least 2")
    if not 1 <= args.workers <= MAX_WORKERS:
        p.error(f"--workers must be between 1 and {MAX_WORKERS}")

    cfg = make_aa_cfg()
    tasks = [(budget, seed) for budget in BUDGETS for seed in range(args.seeds)]
    total = len(tasks)
    results = []

    if args.workers == 1 or total == 1:
        for i, (budget, seed) in enumerate(tasks, start=1):
            result, cached = run_job(cfg, budget, seed, args.root, n_draws=N_DRAWS)
            results.append(result)
            state = "cached" if cached else "done"
            print(f"budget={budget} seed={seed} {state} ({i}/{total})", flush=True)
    else:
        with ProcessPoolExecutor(max_workers=min(args.workers, total)) as pool:
            futures = {
                pool.submit(run_job, cfg, budget, seed, args.root, N_DRAWS): (budget, seed)
                for budget, seed in tasks
            }
            for i, fut in enumerate(as_completed(futures), start=1):
                budget, seed = futures[fut]
                result, cached = fut.result()
                results.append(result)
                state = "cached" if cached else "done"
                print(f"budget={budget} seed={seed} {state} ({i}/{total})", flush=True)

    summary = summarize(results, budgets=BUDGETS)
    print_tables(summary)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"config": cfg, "budgets": list(BUDGETS), "n_draws": N_DRAWS, "summary": summary}
    tmp = out_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    tmp.replace(out_path)


if __name__ == "__main__":
    main()
