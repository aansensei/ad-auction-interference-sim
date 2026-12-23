from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from analytics.ground_truth import true_lift
from analytics.read import metrics_path, unit_totals
from scripts.mock_data import build_mock


def write_global_pair(cfg, tmp_path, seed=1, lift=0.05):
    t_cfg = {**cfg, "experiment": {**cfg["experiment"], "design": "global_treatment"}}
    c_cfg = {**cfg, "experiment": {**cfg["experiment"], "design": "global_control"}}
    t_path = tmp_path / "t.parquet"
    c_path = tmp_path / "c.parquet"
    build_mock(t_cfg, t_path, seed=seed, lift=lift)
    build_mock(c_cfg, c_path, seed=seed, lift=lift)
    return t_path, c_path


def write_rows(path, rows):
    table = pa.table(
        {
            "day": pa.array([r[0] for r in rows], type=pa.int16()),
            "hour": pa.array([0] * len(rows), type=pa.int8()),
            "arm": pa.array([r[1] for r in rows], type=pa.int8()),
            "user_bucket": pa.array([r[2] for r in rows], type=pa.int16()),
            "adv_segment": pa.array([r[3] for r in rows], type=pa.int16()),
            "auctions": pa.array([r[4] for r in rows], type=pa.int64()),
            "revenue": pa.array([r[5] for r in rows], type=pa.float64()),
            "clicks": pa.array([r[6] for r in rows], type=pa.int64()),
        }
    )
    pq.write_table(table, path)


def test_metrics_path_layout():
    p = metrics_path("data", "naive_user", "1.0", 7)
    assert p == Path("data") / "design=naive_user" / "budget=1.0" / "seed=7" / "metrics.parquet"


def test_mock_truth_matches_configured_lift(cfg, tmp_path):
    t_path, c_path = write_global_pair(cfg, tmp_path, seed=1, lift=0.05)
    assert abs(true_lift(t_path, c_path) - 0.05) < 1e-9

    t_aa, c_aa = write_global_pair(cfg, tmp_path / "aa", seed=1, lift=0.0)
    assert abs(true_lift(t_aa, c_aa)) < 1e-9


def test_changing_pre_period_revenue_keeps_truth_unchanged(cfg, tmp_path):
    t_path, c_path = write_global_pair(cfg, tmp_path, seed=1, lift=0.05)
    before = true_lift(t_path, c_path)

    table = pq.read_table(t_path)
    day = table["day"].to_numpy()
    rev = table["revenue"].to_numpy().copy()
    rev[day < 0] *= 10.0
    changed = table.set_column(
        table.schema.get_field_index("revenue"), "revenue", pa.array(rev, type=pa.float64())
    )
    t_changed = tmp_path / "t_changed.parquet"
    pq.write_table(changed, t_changed)

    assert true_lift(t_changed, c_path) == before


def test_different_auction_counts_raise(cfg, tmp_path):
    t_path, c_path = write_global_pair(cfg, tmp_path, seed=1, lift=0.05)
    table = pq.read_table(t_path)
    day = table["day"].to_numpy()
    auctions = table["auctions"].to_numpy().copy()
    auctions[np.nonzero(day >= 0)[0][0]] += 1
    bad = table.set_column(
        table.schema.get_field_index("auctions"), "auctions", pa.array(auctions, type=pa.int64())
    )
    t_bad = tmp_path / "t_bad.parquet"
    pq.write_table(bad, t_bad)

    with pytest.raises(ValueError, match="auction count mismatch"):
        true_lift(t_bad, c_path)


def test_truth_rejects_wrong_arms_and_zero_control(cfg, tmp_path):
    t_path, c_path = write_global_pair(cfg, tmp_path, seed=1, lift=0.05)
    with pytest.raises(ValueError, match="global_treatment"):
        true_lift(c_path, t_path)

    zero_c = tmp_path / "zero_c.parquet"
    t_zero = tmp_path / "t_zero.parquet"
    write_rows(zero_c, [(0, 0, 1, 0, 10, 0.0, 0)])
    write_rows(t_zero, [(0, 1, 1, 0, 10, 5.0, 1)])
    with pytest.raises(ValueError, match="zero"):
        true_lift(t_zero, zero_c)


def test_unit_totals_fills_missing_cells_and_handles_no_winner(tmp_path):
    path = tmp_path / "m.parquet"
    write_rows(
        path,
        [
            (-1, 0, 5, 0, 100, 999.0, 50),
            (0, 0, 5, 1, 10, 20.0, 2),
            (0, 1, 2, 1, 4, 8.0, 1),
            (0, 0, 5, -1, 6, 0.0, 0),
        ],
    )

    ids, y, n = unit_totals(path, "user_bucket", metric="revenue", period="experiment")
    assert np.array_equal(ids, np.array([2, 5]))
    assert np.array_equal(y, np.array([[0.0, 20.0], [8.0, 0.0]]))
    assert np.array_equal(n, np.array([[0, 16], [4, 0]]))

    seg_ids, seg_y, seg_n = unit_totals(path, "adv_segment", metric="clicks", period="experiment")
    assert np.array_equal(seg_ids, np.array([1]))
    assert np.array_equal(seg_y, np.array([[2.0], [1.0]]))
    assert np.array_equal(seg_n, np.array([[10], [4]]))

    pre_ids, pre_y, pre_n = unit_totals(path, "user_bucket", metric="revenue", period="pre")
    assert np.array_equal(pre_ids, np.array([5]))
    assert np.array_equal(pre_y, np.array([[999.0], [0.0]]))
    assert np.array_equal(pre_n, np.array([[100], [0]]))


def test_truth_keeps_no_winner_auctions(tmp_path):
    t_path = tmp_path / "t.parquet"
    c_path = tmp_path / "c.parquet"
    write_rows(t_path, [(0, 1, 0, 0, 10, 105.0, 5), (0, 1, 0, -1, 5, 0.0, 0)])
    write_rows(c_path, [(0, 0, 0, 0, 10, 100.0, 5), (0, 0, 0, -1, 5, 0.0, 0)])
    assert abs(true_lift(t_path, c_path) - 0.05) < 1e-12

    t_bad = tmp_path / "t_bad.parquet"
    write_rows(t_bad, [(0, 1, 0, 0, 10, 105.0, 5)])
    with pytest.raises(ValueError, match="auction count mismatch"):
        true_lift(t_bad, c_path)


def test_unit_totals_rejects_invalid_arguments(tmp_path):
    path = tmp_path / "m.parquet"
    write_rows(path, [(0, 0, 0, 0, 1, 1.0, 0)])
    with pytest.raises(ValueError, match="unit"):
        unit_totals(path, "hour")
    with pytest.raises(ValueError, match="metric"):
        unit_totals(path, "day", metric="profit")
    with pytest.raises(ValueError, match="period"):
        unit_totals(path, "day", period="all")

    bad_arm = tmp_path / "bad_arm.parquet"
    write_rows(bad_arm, [(0, -1, 0, 0, 1, 1.0, 0)])
    with pytest.raises(ValueError, match="arm"):
        unit_totals(bad_arm, "day")
