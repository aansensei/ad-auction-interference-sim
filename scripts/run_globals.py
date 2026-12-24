"""Run global_control and global_treatment on the same seed, save both and print the revenue lift.

This check runs without budgets, so the files go to budget=unlimited.
"""

import argparse

from analytics.ground_truth import true_lift
from analytics.read import metrics_path
from engine.simulator import run_experiment
from engine.writer import MetricsWriter

BUDGET = "unlimited"
DESIGNS = ("global_control", "global_treatment")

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
    "auction": {"mechanism": "first_price", "reserve_price": 0.0, "pacing": "none"},
}


def run_and_save(cfg, design, seed, root):
    exp = {**cfg["experiment"], "design": design, "master_seed": seed}
    path = metrics_path(root, design, BUDGET, seed)
    writer = MetricsWriter(path)
    writer.add(run_experiment({**cfg, "experiment": exp}))
    writer.close()
    return path


def run_globals(cfg, seed, root):
    # same seed: both runs get the same market and the same arrivals
    control, treatment = (run_and_save(cfg, design, seed, root) for design in DESIGNS)
    return control, treatment, true_lift(treatment, control)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--root", default="data")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--auctions-per-day", type=int, default=100_000)
    p.add_argument("--pre-days", type=int, default=7)
    p.add_argument("--days", type=int, default=14)
    p.add_argument("--leak", type=float, default=DEFAULT_CFG["market"]["leak"])
    a = p.parse_args(argv)
    cfg = {
        **DEFAULT_CFG,
        "market": {**DEFAULT_CFG["market"], "leak": a.leak},
        "traffic": {
            "auctions_per_day": a.auctions_per_day,
            "pre_days": a.pre_days,
            "experiment_days": a.days,
        },
    }
    control, treatment, lift = run_globals(cfg, a.seed, a.root)
    print(control)
    print(treatment)
    print(f"seed={a.seed} revenue lift={lift:+.4f}")


if __name__ == "__main__":
    main()
