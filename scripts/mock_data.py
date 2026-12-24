"""Fake metrics.parquet in the real schema, so estimators can be built before the simulator exists.

Outcomes are NOT from an auction: treatment just gets +5% revenue and clicks, no interference.
"""

import argparse
from pathlib import Path

import numpy as np

from algorithms.market import generate_market
from engine.router import assign
from engine.traffic import SEC_PER_DAY, SEC_PER_HOUR, generate_arrivals
from engine.writer import MetricsWriter

DEFAULT_CFG = {
    "experiment": {"design": "naive_user", "master_seed": 42, "switchback_window_sec": 14400},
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
}


def build_mock(cfg, path, seed, lift=0.05):
    # order of rng calls matters: market, then arrivals, then router, then outcomes
    rng = np.random.default_rng(seed)
    market = generate_market(cfg, rng)
    day, ts, user_id = generate_arrivals(cfg, rng)
    a = assign(cfg, (day, ts, user_id), market, rng)
    n = len(ts)
    winner = rng.integers(0, len(market.adv_segment), n)  # fake winner
    # cluster: the winning adv decides the arm
    arm = a.adv_arm[winner] if a.auction_arm is None else a.auction_arm

    # pre-period (day < 0) is never treated, even though the router labels an arm
    treated = (arm == 1) & (day >= 0)
    revenue = rng.exponential(1.0, n) * np.where(treated, 1 + lift, 1.0)
    clicks = rng.random(n) < 0.05 * np.where(treated, 1 + lift, 1.0)

    w = MetricsWriter(path)
    w.add(
        {
            "day": day,
            "hour": (ts % SEC_PER_DAY) // SEC_PER_HOUR,
            "arm": arm,
            "user_bucket": user_id % 100,  # ids are random so mod works as a hash
            "adv_segment": market.adv_segment[winner],
            "revenue": revenue,
            "clicks": clicks,
        }
    )
    w.close()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--design", default="naive_user")
    p.add_argument("--budget", default="1.0")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--window-hours", type=int, default=4)
    a = p.parse_args()
    exp = {
        **DEFAULT_CFG["experiment"],
        "design": a.design,
        "switchback_window_sec": a.window_hours * SEC_PER_HOUR,
    }
    cfg = {**DEFAULT_CFG, "experiment": exp}
    folder_name = f"switchback_{a.window_hours}h" if a.design == "switchback" else a.design
    folder = Path("data") / f"design={folder_name}" / f"budget={a.budget}" / f"seed={a.seed}"
    build_mock(cfg, folder / "metrics.parquet", a.seed)
    print(folder / "metrics.parquet")


if __name__ == "__main__":
    main()
