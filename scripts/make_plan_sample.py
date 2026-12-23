import argparse
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from analytics.plan import BUDGETS, FULL_DAYS, LEAKS
from analytics.read import metrics_path
from engine.traffic import SEC_PER_HOUR
from scripts.mock_data import DEFAULT_CFG, build_mock

ALL_DESIGNS = (
    "global_control",
    "global_treatment",
    "naive_user",
    "budget_split",
    "cluster",
    "switchback",
)
BUDGET_LIFTS = {"loose": 0.05, "medium": 0.02, "tight": -0.03}
DEFAULT_ROOT = "data/plan_sample"


def _build_seed(job):
    cfg, root, leak, budget_dir, seed, lift = job
    leak_root = Path(root) / f"leak={leak}"
    for design in ALL_DESIGNS:
        d_cfg = {**cfg, "experiment": {**cfg["experiment"], "design": design}}
        folder = "switchback_4h" if design == "switchback" else design
        build_mock(d_cfg, metrics_path(leak_root, folder, budget_dir, seed), seed, lift=lift)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=3)
    a = p.parse_args()
    if a.seeds < 1:
        raise SystemExit("need at least 1 seed")

    cfg = {
        **DEFAULT_CFG,
        "experiment": {**DEFAULT_CFG["experiment"], "switchback_window_sec": 4 * SEC_PER_HOUR},
        "market": {**DEFAULT_CFG["market"], "num_users": 2_000, "latent_dim": 4},
        "traffic": {"auctions_per_day": 5_000, "pre_days": 7, "experiment_days": FULL_DAYS},
    }
    jobs = [
        (cfg, DEFAULT_ROOT, leak, budget_dir, seed, BUDGET_LIFTS[budget])
        for leak in LEAKS
        for budget, budget_dir in BUDGETS
        for seed in range(a.seeds)
    ]
    with ProcessPoolExecutor(max_workers=4) as pool:
        list(pool.map(_build_seed, jobs))

    print(DEFAULT_ROOT)
    print(
        "Practice data: fixed lift per budget, no auction, no shared budgets, "
        "leak has no effect. Not project results."
    )


if __name__ == "__main__":
    main()
