import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from analytics.evaluate import evaluate
from analytics.read import metrics_path
from scripts.mock_data import build_mock


def write_rows(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    table = pa.table(
        {
            "day": pa.array([r[0] for r in rows], type=pa.int16()),
            "hour": pa.array([0] * len(rows), type=pa.int8()),
            "arm": pa.array([r[1] for r in rows], type=pa.int8()),
            "user_bucket": pa.array([r[2] for r in rows], type=pa.int16()),
            "adv_segment": pa.array([r[3] for r in rows], type=pa.int16()),
            "auctions": pa.array([r[4] for r in rows], type=pa.int64()),
            "revenue": pa.array([r[5] for r in rows], type=pa.float64()),
            "clicks": pa.array([0] * len(rows), type=pa.int64()),
        }
    )
    pq.write_table(table, path)


def test_evaluate_matches_hand_calculation_for_two_seeds(tmp_path):
    # seed 0: truth = 0.05, lift = 0.07, se = 0.4, df = 1 -> covered, ship = False (wrong)
    # seed 1: truth = 0.10, lift = 0.06, se = 0.0, df = 1 -> not covered, ship = True (right)
    write_rows(metrics_path(tmp_path, "global_control", "1.0", 0), [(0, 0, 0, 0, 100, 100.0)])
    write_rows(metrics_path(tmp_path, "global_treatment", "1.0", 0), [(0, 1, 0, 0, 100, 105.0)])
    write_rows(
        metrics_path(tmp_path, "naive_user", "1.0", 0),
        [(0, 0, 0, 0, 50, 40.0), (0, 0, 1, 0, 50, 60.0),
         (0, 1, 0, 0, 50, 64.2), (0, 1, 1, 0, 50, 42.8)],
    )

    write_rows(metrics_path(tmp_path, "global_control", "1.0", 1), [(0, 0, 0, 0, 100, 200.0)])
    write_rows(metrics_path(tmp_path, "global_treatment", "1.0", 1), [(0, 1, 0, 0, 100, 220.0)])
    write_rows(
        metrics_path(tmp_path, "naive_user", "1.0", 1),
        [(0, 0, 0, 0, 50, 100.0), (0, 0, 1, 0, 50, 100.0),
         (0, 1, 0, 0, 50, 106.0), (0, 1, 1, 0, 50, 106.0)],
    )

    res = evaluate(tmp_path, "naive_user", "1.0", [0, 1])
    assert res["seeds"] == 2
    assert abs(res["mean_truth"] - 0.075) < 1e-12
    assert abs(res["mean_lift"] - 0.065) < 1e-12
    assert abs(res["bias"] - (-0.01)) < 1e-12
    # sd([0.02, -0.04], ddof=1) / sqrt(2) = 0.03
    assert abs(res["bias_se"] - 0.03) < 1e-12
    # sqrt((0.02^2 + (-0.04)^2) / 2) = sqrt(0.001)
    assert abs(res["rmse"] - np.sqrt(0.001)) < 1e-12
    assert res["coverage"] == 0.5
    assert abs(res["coverage_se"] - np.sqrt(0.25 / 2.0)) < 1e-12
    assert res["wrong_rate"] == 0.5
    assert abs(res["wrong_rate_se"] - np.sqrt(0.25 / 2.0)) < 1e-12

    # 1 of 2 looks the same if right and wrong are swapped, so check each seed alone
    first = evaluate(tmp_path, "naive_user", "1.0", [0])
    second = evaluate(tmp_path, "naive_user", "1.0", [1])
    assert (first["coverage"], first["wrong_rate"]) == (1.0, 1.0)
    assert (second["coverage"], second["wrong_rate"]) == (0.0, 0.0)


def test_evaluate_missing_file_names_path(tmp_path):
    missing = metrics_path(tmp_path, "naive_user", "1.0", 9)
    with pytest.raises(FileNotFoundError) as exc:
        evaluate(tmp_path, "naive_user", "1.0", [9])
    assert str(missing) in str(exc.value)


def test_end_to_end_aa_mock(cfg, tmp_path):
    aa_cfg = {
        **cfg,
        "market": {**cfg["market"], "num_advertisers": 200, "num_segments": 20},
        "traffic": {"auctions_per_day": 2000, "pre_days": 7, "experiment_days": 14},
    }
    for seed in range(20):
        for design in ("global_control", "global_treatment", "naive_user"):
            d_cfg = {**aa_cfg, "experiment": {**aa_cfg["experiment"], "design": design}}
            build_mock(d_cfg, metrics_path(tmp_path, design, "1.0", seed), seed=seed, lift=0.0)

    res = evaluate(tmp_path, "naive_user", "1.0", range(20))
    assert abs(res["mean_truth"]) < 1e-12
    assert abs(res["mean_lift"]) < 4 * res["bias_se"]
    assert 0.0 <= res["coverage"] <= 1.0
    assert 0.0 <= res["wrong_rate"] <= 1.0
