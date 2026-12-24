import argparse
import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np

from analytics.estimators import estimate
from analytics.ground_truth import true_lift
from analytics.inference import SHIP_THRESHOLD, interval, ship
from analytics.read import metrics_path
from analytics.replay import replay
from engine.simulator import MemoryWriter, run_experiment
from scripts.model_experiment import fit_with_stats, make_run_cfg, save_metrics
from scripts.partial_split import PARTIAL_CFG, compute_budgets, seed_inputs

METHODS = ("naive", "replay", "budget_split")
# what if the platform only kept the k highest bids of each auction
SHORT_LOGS = (1, 3)
MAX_WORKERS = 4


class BidLog(MemoryWriter):
    """Keeps only what replay needs, a full log does not fit in memory for many workers."""

    def add(self, columns):
        test_day = columns["day"] >= 0
        if test_day.any():
            super().add({k: columns[k][test_day] for k in ("auction", "adv_id", "bid")})


def keep_top(log, k):
    # highest bid first inside each auction
    order = np.lexsort((-log["bid"], log["auction"]))
    auction = log["auction"][order]
    first = np.flatnonzero(np.r_[True, auction[1:] != auction[:-1]])
    place = np.arange(len(auction)) - np.repeat(first, np.diff(np.r_[first, len(auction)]))
    return {name: col[order][place < k] for name, col in log.items()}


def as_row(est, truth):
    low, high = interval(est)
    did_ship = ship(est)
    return {
        "lift": est.lift,
        "low": low,
        "high": high,
        "ship": did_ship,
        "right": did_ship == (truth > SHIP_THRESHOLD),
    }


def run_case(base_cfg, mix, budget, seed, root, models):
    base = {**base_cfg, "auction": {**base_cfg["auction"], "budget_mix": mix}}
    root = Path(root) / f"mix_{mix:g}"

    def reuse_models(_cfg, _market):
        return models

    def run(design, bid_writer=None):
        cfg = make_run_cfg(base, design, seed, budget)
        out = run_experiment(cfg, bid_writer=bid_writer, fit_models=reuse_models)
        path = metrics_path(root, design, budget, seed)
        save_metrics(path, out)
        return out, path

    _, old_path = run("global_control")
    _, new_path = run("global_treatment")
    _, split_path = run("budget_split")
    writer = BidLog()
    out, naive_path = run("naive_user", writer)
    log = writer.columns()

    cfg = make_run_cfg(base, "naive_user", seed, budget)
    market, arrivals = seed_inputs(cfg)
    budgets = compute_budgets(cfg, market, arrivals, models)

    truth = true_lift(new_path, old_path)
    case = {"mix": mix, "budget": budget, "seed": seed, "truth": truth}
    case["naive"] = as_row(estimate(naive_path, "naive_user"), truth)
    case["budget_split"] = as_row(estimate(split_path, "budget_split"), truth)
    case["replay"] = as_row(replay(log, out, budgets), truth)
    for k in SHORT_LOGS:
        case[f"top_{k}"] = {"lift": replay(keep_top(log, k), out, budgets, groups=0).lift}
    return case


def run_seed(seed, mixes, budgets, root, base_cfg=None):
    base_cfg = base_cfg or PARTIAL_CFG
    cfg = make_run_cfg(base_cfg, "global_control", seed, budgets[0])
    # the models do not depend on the money, so 1 fit per seed is enough
    models, _ = fit_with_stats(cfg, seed_inputs(cfg)[0])
    return [run_case(base_cfg, m, b, seed, root, models) for m in mixes for b in budgets]


def print_table(cases):
    print(f"{'mix':>4s} {'budget':>6s} {'truth':>7s} {'method':13s} {'bias':>7s} {'abs_err':>7s} "
          f"{'bad_ship':>8s} {'missed':>6s} {'covered':>7s} {'width':>6s}")
    for mix, budget in sorted({(c["mix"], c["budget"]) for c in cases}):
        rows = [c for c in cases if (c["mix"], c["budget"]) == (mix, budget)]
        truth = np.array([c["truth"] for c in rows])
        for name in METHODS + tuple(f"top_{k}" for k in SHORT_LOGS):
            error = np.array([c[name]["lift"] for c in rows]) - truth
            line = (f"{mix:4g} {budget:6g} {truth.mean():+7.2%} {name:13s} "
                    f"{error.mean():+7.2%} {np.abs(error).mean():7.2%}")
            if name in METHODS:
                low, high = (np.array([c[name][k] for c in rows]) for k in ("low", "high"))
                wrong = [c[name] for c in rows if not c[name]["right"]]
                bad = sum(w["ship"] for w in wrong)
                covered = int(((low <= truth) & (truth <= high)).sum())
                line += (f" {bad:8d} {len(wrong) - bad:6d} {covered:4d}/{len(rows):<2d} "
                         f"{(high - low).mean():6.1%}")
            print(line)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", nargs="+", type=int, default=list(range(10)))
    p.add_argument("--mixes", nargs="+", type=float, default=[0.0, 0.5])
    p.add_argument("--budgets", nargs="+", type=float, default=[0.4, 1.0, 2.0])
    p.add_argument("--root", default="data/replay")
    p.add_argument("--out", help="also save the numbers as JSON")
    p.add_argument("--workers", type=int, default=MAX_WORKERS)
    a = p.parse_args(argv)

    cases = []
    with ProcessPoolExecutor(max_workers=min(a.workers, len(a.seeds))) as pool:
        jobs = {pool.submit(run_seed, s, a.mixes, a.budgets, a.root): s for s in a.seeds}
        for job in as_completed(jobs):
            cases += job.result()
            print(f"seed={jobs[job]} done", flush=True)
    cases.sort(key=lambda c: (c["mix"], c["budget"], c["seed"]))
    print_table(cases)
    if a.out:
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        Path(a.out).write_text(json.dumps(cases, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
