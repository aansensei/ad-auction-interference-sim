"""Run global_control and global_treatment on the same seed, save both and print the lift."""

import argparse

from analytics.ground_truth import true_lift
from analytics.read import metrics_path
from engine.runner import DEFAULT_CFG, code_version, make_config, run_one


def run_and_save(cfg, design, seed, root, budget="unlimited"):
    path = metrics_path(root, design, budget, seed)
    run_one(make_config(cfg, design, budget, seed), path, code_version())
    return path


def run_globals(cfg, seed, root, budget="unlimited"):
    # same seed: both runs get the same market, the same arrivals and the same budgets
    control = run_and_save(cfg, "global_control", seed, root, budget)
    treatment = run_and_save(cfg, "global_treatment", seed, root, budget)
    return control, treatment, true_lift(treatment, control)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--root", default="data")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--budget", default="unlimited", help="unlimited, 2.0, 1.0 or 0.4")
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
    control, treatment, lift = run_globals(cfg, a.seed, a.root, a.budget)
    print(control)
    print(treatment)
    print(f"seed={a.seed} budget={a.budget} revenue lift={lift:+.4f}")


if __name__ == "__main__":
    main()
