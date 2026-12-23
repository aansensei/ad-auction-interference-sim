import sys

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from analytics.estimators import cluster_estimate, estimate, ratio_estimate
from engine.traffic import SEC_PER_HOUR
from scripts.mock_data import build_mock
from scripts.mock_data import main as mock_main


def write_rows(path, rows):
    table = pa.table(
        {
            "day": pa.array([r[0] for r in rows], type=pa.int16()),
            "hour": pa.array([0] * len(rows), type=pa.int8()),
            "arm": pa.array([r[1] for r in rows], type=pa.int8()),
            "user_bucket": pa.array([0] * len(rows), type=pa.int16()),
            "adv_segment": pa.array([r[2] for r in rows], type=pa.int16()),
            "auctions": pa.array([r[3] for r in rows], type=pa.int64()),
            "revenue": pa.array([r[4] for r in rows], type=pa.float64()),
            "clicks": pa.array([0] * len(rows), type=pa.int64()),
        }
    )
    pq.write_table(table, path)


def test_ratio_estimate_matches_hand_calculation():
    # 3 units: r = [60/30, 66/30] = [2.0, 2.2]
    # z0 = [-1/6, 0, 1/6], z1 = [-5/33, 1/33, 4/33]
    # d = z1 - z0 = [1/66, 2/66, -3/66], sum(d^2) = 14/4356
    # se = sqrt((3/2) * 14/4356) = sqrt(7/1452)
    y = np.array([[10.0, 20.0, 30.0], [12.0, 24.0, 30.0]])
    n = np.array([[10, 10, 10], [10, 10, 10]])
    est = ratio_estimate(y, n)

    assert abs(est.log_lift - np.log(1.1)) < 1e-12
    assert abs(est.lift - 0.1) < 1e-12
    assert abs(est.se - np.sqrt(7.0 / 1452.0)) < 1e-12
    assert est.df == 2


def test_ratio_estimate_is_scale_invariant():
    y = np.array([[10.0, 20.0, 30.0], [12.0, 24.0, 30.0]])
    n = np.array([[10, 12, 8], [9, 11, 10]])
    a = ratio_estimate(y, n)
    b = ratio_estimate(10.0 * y, n)

    assert np.isclose(a.log_lift, b.log_lift, atol=1e-15)
    assert np.isclose(a.lift, b.lift, atol=1e-15)
    assert np.isclose(a.se, b.se, atol=1e-15)
    assert a.df == b.df


def test_ratio_estimate_rejects_bad_inputs():
    with pytest.raises(ValueError, match="shapes"):
        ratio_estimate(np.ones((3, 2)), np.ones((3, 2)))
    with pytest.raises(ValueError, match="2 units"):
        ratio_estimate(np.ones((2, 1)), np.ones((2, 1)))
    with pytest.raises(ValueError, match="auction"):
        ratio_estimate(np.ones((2, 2)), np.array([[0, 0], [5, 5]]))
    with pytest.raises(ValueError, match="metric"):
        ratio_estimate(np.array([[0.0, 0.0], [5.0, 5.0]]), np.ones((2, 2)))


def test_cluster_estimate_matches_hand_calculation():
    # arm 0 (k=2): P=[100,300], E=[120,300], z=[1/28,-1/28], var0=1/196
    # arm 1 (k=3): P=[100,100,200], E=[110,130,240], z=[-1/48,1/48,0], var1=1/768
    pre = np.array([100.0, 300.0, 100.0, 100.0, 200.0])
    exp = np.array([120.0, 300.0, 110.0, 130.0, 240.0])
    arm = np.array([0, 0, 1, 1, 1])
    est = cluster_estimate(exp, pre, arm)

    assert abs(est.log_lift - np.log(8.0 / 7.0)) < 1e-12
    assert abs(est.lift - (1.0 / 7.0)) < 1e-12
    assert abs(est.se - np.sqrt(1.0 / 196.0 + 1.0 / 768.0)) < 1e-12
    assert est.df == 1


def test_cluster_doubling_one_segment_keeps_equal_growth_lift():
    pre = np.array([10.0, 20.0, 15.0, 25.0])
    exp = pre * np.array([1.0, 1.0, 1.05, 1.05])
    arm = np.array([0, 0, 1, 1])
    base = cluster_estimate(exp, pre, arm)

    pre_big = pre.copy()
    exp_big = exp.copy()
    pre_big[0] *= 2.0
    exp_big[0] *= 2.0
    bigger = cluster_estimate(exp_big, pre_big, arm)

    assert abs(base.lift - 0.05) < 1e-12
    assert abs(bigger.lift - base.lift) < 1e-12
    assert abs(bigger.se) < 1e-12


def test_cluster_rejects_fewer_than_two_segments_per_arm():
    with pytest.raises(ValueError, match="at least 2 segments"):
        cluster_estimate([10.0, 10.0, 10.0], [10.0, 10.0, 10.0], [0, 1, 1])


def test_cluster_fills_one_period_only_segments_and_rejects_both_arms(tmp_path):
    path = tmp_path / "cluster.parquet"
    # seg 0: both periods; seg 1: exp only; seg 2: pre only; seg 3: both periods
    # arm 0: P=100+0=100, E=100+10=110; arm 1: P=50+150=200, E=0+120=120
    write_rows(
        path,
        [
            (-1, 0, 0, 10, 100.0),
            (0, 0, 0, 10, 100.0),
            (0, 0, 1, 5, 10.0),
            (-1, 1, 2, 5, 50.0),
            (-1, 1, 3, 5, 150.0),
            (0, 1, 3, 10, 120.0),
            (0, 0, -1, 10, 0.0),
        ],
    )
    est = estimate(path, "cluster")
    assert abs(est.lift - (0.6 / 1.1 - 1.0)) < 1e-12
    assert est.df == 1

    bad = tmp_path / "bad_cluster.parquet"
    write_rows(
        bad,
        [(-1, 0, 0, 5, 10.0), (0, 1, 0, 5, 10.0), (-1, 1, 1, 5, 10.0), (0, 1, 1, 5, 10.0)],
    )
    with pytest.raises(ValueError, match="both arms"):
        estimate(bad, "cluster")


@pytest.mark.parametrize(
    "mode",
    ["naive_user", "budget_split", "switchback_1h", "switchback_4h", "switchback_12h", "cluster"],
)
def test_mock_recovers_five_percent_lift(cfg, tmp_path, mode):
    run_cfg = {
        **cfg,
        "market": {**cfg["market"], "num_advertisers": 200, "num_segments": 20},
        "traffic": {"auctions_per_day": 10_000, "pre_days": 7, "experiment_days": 14},
    }
    if mode.startswith("switchback_"):
        hours = int(mode.removeprefix("switchback_").removesuffix("h"))
        run_cfg["experiment"] = {
            **cfg["experiment"],
            "design": "switchback",
            "switchback_window_sec": hours * SEC_PER_HOUR,
        }
    else:
        run_cfg["experiment"] = {**cfg["experiment"], "design": mode}

    path = tmp_path / f"{mode}.parquet"
    build_mock(run_cfg, path, seed=1, lift=0.05)
    est = estimate(path, mode)
    assert abs(est.log_lift - np.log(1.05)) < 4 * est.se
    if mode in ("naive_user", "budget_split"):
        assert est.df == 99
    elif mode.startswith("switchback_"):
        assert est.df == 13
    else:
        assert est.df == 9


def test_pre_period_rows_do_not_affect_estimate(cfg, tmp_path):
    path = tmp_path / "m.parquet"
    build_mock(cfg, path, seed=2, lift=0.05)
    before = estimate(path, "naive_user")

    table = pq.read_table(path)
    day = table["day"].to_numpy()
    rev = table["revenue"].to_numpy().copy()
    rev[day < 0] *= 10.0
    changed = table.set_column(
        table.schema.get_field_index("revenue"), "revenue", pa.array(rev, type=pa.float64())
    )
    out = tmp_path / "m_changed.parquet"
    pq.write_table(changed, out)
    after = estimate(out, "naive_user")

    assert after == before


def test_estimate_rejects_unknown_design(cfg, tmp_path):
    path = tmp_path / "m.parquet"
    build_mock(cfg, path, seed=1)
    with pytest.raises(ValueError, match="unknown design"):
        estimate(path, "bogus")


def test_mock_cli_uses_switchback_window_folder(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(
        sys,
        "argv",
        ["mock_data", "--design", "switchback", "--budget", "1.0", "--seed", "0",
         "--window-hours", "12"],
    )
    mock_main()
    expected = tmp_path / "data" / "design=switchback_12h" / "budget=1.0" / "seed=0"
    assert (expected / "metrics.parquet").exists()
