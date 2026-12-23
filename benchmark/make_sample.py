import argparse

from analytics.read import metrics_path
from engine.traffic import SEC_PER_HOUR
from scripts.mock_data import DEFAULT_CFG, build_mock

DESIGNS = (
    "global_control",
    "global_treatment",
    "naive_user",
    "budget_split",
    "cluster",
    "switchback",
)
DEFAULT_ROOT = "data/benchmark_sample"
BUDGET = "1.0"


def make_sample(cfg, root, seeds):
    for seed in seeds:
        for design in DESIGNS:
            d_cfg = {**cfg, "experiment": {**cfg["experiment"], "design": design}}
            folder = "switchback_4h" if design == "switchback" else design
            build_mock(d_cfg, metrics_path(root, folder, BUDGET, seed), seed)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=10)
    a = p.parse_args()
    if a.seeds < 1:
        raise SystemExit("need at least 1 seed")
    cfg = {
        **DEFAULT_CFG,
        "experiment": {**DEFAULT_CFG["experiment"], "switchback_window_sec": 4 * SEC_PER_HOUR},
        "market": {**DEFAULT_CFG["market"], "num_users": 2_000, "latent_dim": 4},
        "traffic": {**DEFAULT_CFG["traffic"], "auctions_per_day": 20_000},
    }
    make_sample(cfg, DEFAULT_ROOT, range(a.seeds))
    print(DEFAULT_ROOT)
    print(
        "Practice data: treatment adds a fixed 5%, no auction and no shared budgets. "
        "Not project results."
    )


if __name__ == "__main__":
    main()
