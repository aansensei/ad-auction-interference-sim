"""Run a batch of experiments in parallel, 1 folder per run.

python -m engine.runner --root data --seeds 10                              # exact wallets
python -m engine.runner --root data/noise_0.5 --seeds 10 --budget-noise 0.5  # uneven wallets
python -m engine.runner --root data/plan --seeds 10 --plan   # 3 leaks, 28 days, for the Plan page

The path has no place for the noise, the pacing or the leak, so give each batch its own --root.

Each folder gets metrics.parquet and run.json (code version, config, seed, seconds).
A run that is already there with the same config is skipped, so a stopped batch can continue.
"""

import argparse
import json
import subprocess
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

from analytics.read import metrics_path
from engine.simulator import run_experiment
from engine.traffic import SEC_PER_HOUR
from engine.writer import MetricsWriter

DEFAULT_CFG = {
    "experiment": {"switchback_window_sec": 14400},
    "market": {
        "num_users": 50_000,
        "num_advertisers": 200,
        "latent_dim": 16,
        "num_segments": 20,
        "leak": 0.01,
        "lift_low": -0.10,
        "lift_high": 0.20,
    },
    "traffic": {"auctions_per_day": 100_000, "pre_days": 7, "experiment_days": 14},
    "auction": {
        "mechanism": "first_price",
        "reserve_price": 0.0,
        "pacing": "pid",
        "budget_noise": 0.0,
    },
}

# folder name -> config. each switchback window needs its own folder
DESIGNS = {
    "global_control": {"design": "global_control"},
    "global_treatment": {"design": "global_treatment"},
    "naive_user": {"design": "naive_user"},
    "budget_split": {"design": "budget_split"},
    "cluster": {"design": "cluster"},
    "switchback_1h": {"design": "switchback", "switchback_window_sec": SEC_PER_HOUR},
    "switchback_4h": {"design": "switchback", "switchback_window_sec": 4 * SEC_PER_HOUR},
    "switchback_12h": {"design": "switchback", "switchback_window_sec": 12 * SEC_PER_HOUR},
}
BUDGETS = ("2.0", "1.0", "0.4")
PLAN_LEAKS = {"low": 0.01, "medium": 0.03, "high": 0.1}
PLAN_DAYS = 28


class BidLogWriter:
    """Writes the bid log to disk piece by piece, it is too big to keep in memory."""

    def __init__(self, path):
        self.path, self.file = path, None

    def add(self, columns):
        table = pa.table(columns)
        if self.file is None:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.file = pq.ParquetWriter(self.path, table.schema)
        self.file.write_table(table)

    def close(self):
        if self.file is not None:
            self.file.close()


def make_config(cfg, folder, budget, seed):
    """budget is the folder name: "2.0", "1.0", "0.4", or "unlimited" for no wallets."""
    if budget == "unlimited":
        auction = {**cfg["auction"], "pacing": "none", "budget_ratio": None}
    else:
        auction = {**cfg["auction"], "budget_ratio": float(budget)}
    experiment = {**cfg["experiment"], **DESIGNS[folder], "master_seed": seed}
    return {**cfg, "experiment": experiment, "auction": auction}


def code_version():
    def git(*args):
        return subprocess.run(["git", *args], capture_output=True, text=True).stdout.strip()

    changed = git("status", "--porcelain", "--untracked-files=no")
    return git("rev-parse", "HEAD") + ("-changed" if changed else "")


def run_one(cfg, path, version="", bid_log=False):
    """Run 1 config, save it to path and return the seconds it took."""
    start = time.perf_counter()
    bids = BidLogWriter(path.with_name("bids.parquet")) if bid_log else None
    writer = MetricsWriter(path)
    writer.add(run_experiment(cfg, bids))
    writer.close()
    if bids:
        bids.close()
    seconds = round(time.perf_counter() - start, 2)

    # written last: a folder w/o run.json is an unfinished run
    seed = cfg["experiment"]["master_seed"]
    info = {"commit": version, "seed": seed, "seconds": seconds, "config": cfg}
    path.with_name("run.json").write_text(json.dumps(info, indent=2) + "\n", encoding="utf-8")
    return seconds


def is_done(cfg, path):
    info = path.with_name("run.json")
    return path.exists() and info.exists() and json.loads(info.read_text())["config"] == cfg


def make_jobs(cfg, root, seeds, budgets=BUDGETS, designs=tuple(DESIGNS), leaks=None):
    """List of (config, path). leaks: {folder name: leak}, adds a leak=... folder level."""
    roots = [(cfg, Path(root))]
    if leaks:
        roots = [
            ({**cfg, "market": {**cfg["market"], "leak": leak}}, Path(root) / f"leak={name}")
            for name, leak in leaks.items()
        ]
    return [
        (make_config(c, design, budget, seed), metrics_path(r, design, budget, seed))
        for c, r in roots
        for seed in range(seeds)
        for budget in budgets
        for design in designs
    ]


def run_batch(jobs, workers, bid_log=False, force=False, time_only=False):
    todo = [(cfg, path) for cfg, path in jobs if force or not is_done(cfg, path)]
    print(f"{len(jobs)} runs, {len(jobs) - len(todo)} already done", flush=True)
    if not todo:
        return

    # the first run alone gives a time estimate before the big batch starts
    version = code_version()
    seconds = run_one(*todo[0], version, bid_log)
    left = len(todo) - 1
    print(f"1 run: {seconds:.1f} s. {left} left, about {left * seconds / workers / 60:.1f} min "
          f"w/ {workers} workers, more if they slow each other down", flush=True)
    if time_only:
        return

    with ProcessPoolExecutor(workers) as pool:
        futures = [pool.submit(run_one, cfg, path, version, bid_log) for cfg, path in todo[1:]]
        for i, future in enumerate(as_completed(futures), start=1):
            future.result()  # raises here if the run failed
            if i % max(1, left // 10) == 0:
                print(f"{i + 1} of {len(todo)} done", flush=True)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--root", required=True)
    p.add_argument("--seeds", type=int, default=10)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--budgets", nargs="+", default=list(BUDGETS))
    p.add_argument("--designs", nargs="+", choices=list(DESIGNS), default=list(DESIGNS))
    p.add_argument("--leak", type=float, default=DEFAULT_CFG["market"]["leak"])
    p.add_argument("--pacing", default="pid", help="use another --root for each kind of pacing")
    p.add_argument("--budget-noise", type=float, default=0.0,
                   help="0.5 moves each budget by about 50%%, use another --root")
    p.add_argument("--plan", action="store_true", help="3 leaks and 28 days, ignores --leak")
    p.add_argument("--auctions-per-day", type=int, default=100_000)
    p.add_argument("--advertisers", type=int, default=200)
    p.add_argument("--segments", type=int, default=20)
    p.add_argument("--users", type=int, default=50_000)
    p.add_argument("--pre-days", type=int, default=7)
    p.add_argument("--days", type=int, default=14)
    p.add_argument("--bid-log", action="store_true", help="also save every bid, a big file")
    p.add_argument("--force", action="store_true", help="run again even if the run is there")
    p.add_argument("--time-only", action="store_true", help="do 1 run, print the estimate, stop")
    a = p.parse_args(argv)

    market = {
        **DEFAULT_CFG["market"],
        "num_users": a.users,
        "num_advertisers": a.advertisers,
        "num_segments": a.segments,
        "leak": a.leak,
    }
    traffic = {
        "auctions_per_day": a.auctions_per_day,
        "pre_days": a.pre_days,
        "experiment_days": PLAN_DAYS if a.plan else a.days,
    }
    auction = {**DEFAULT_CFG["auction"], "pacing": a.pacing, "budget_noise": a.budget_noise}
    cfg = {**DEFAULT_CFG, "market": market, "traffic": traffic, "auction": auction}
    leaks = PLAN_LEAKS if a.plan else None
    jobs = make_jobs(cfg, a.root, a.seeds, a.budgets, a.designs, leaks)
    run_batch(jobs, a.workers, a.bid_log, a.force, a.time_only)


if __name__ == "__main__":
    main()
