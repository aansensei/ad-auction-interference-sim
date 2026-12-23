import json
from functools import partial
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from analytics.estimators import estimate
from analytics.evaluate import own_estimator, score
from analytics.plan import FULL_DAYS, build_rows, check_days, main
from analytics.read import metrics_path, unit_totals
from scripts.mock_data import build_mock

ROW_KEYS = {
    "budget",
    "leak",
    "days",
    "design",
    "wrong_decision_rate",
    "wrong_decision_se",
    "bias_pct",
    "rmse_pct",
}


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


def write_run(leak_root, design, budget_dir, seed, daily_lifts):
    control_rows = []
    treat_rows = []
    test_rows = []
    for day, lift in enumerate(daily_lifts):
        t_rev = 100.0 * (1.0 + lift)
        control_rows.append((day, 0, 0, 0, 100, 100.0))
        treat_rows.append((day, 1, 0, 0, 100, t_rev))
        # two buckets per arm so ratio_estimate has g >= 2
        test_rows.extend(
            [
                (day, 0, 0, 0, 50, 50.0),
                (day, 0, 1, 0, 50, 50.0),
                (day, 1, 0, 0, 50, t_rev / 2.0),
                (day, 1, 1, 0, 50, t_rev / 2.0),
            ]
        )
    write_rows(metrics_path(leak_root, "global_control", budget_dir, seed), control_rows)
    write_rows(metrics_path(leak_root, "global_treatment", budget_dir, seed), treat_rows)
    write_rows(metrics_path(leak_root, design, budget_dir, seed), test_rows)


def write_cluster_rows(path, pre_rev_seg2=100.0, day2_rev_seg2=100.0):
    # segments 0 and 1 in control, segments 2 and 3 in treatment
    rows = []
    for day in (-2, -1):
        for seg, arm in ((0, 0), (1, 0), (2, 1), (3, 1)):
            rev = pre_rev_seg2 if (day == -2 and seg == 2) else 100.0
            rows.append((day, arm, 0, seg, 100, rev))
    for day in (0, 1, 2):
        for seg, arm in ((0, 0), (1, 0), (2, 1), (3, 1)):
            rev = day2_rev_seg2 if (day == 2 and seg == 2) else 100.0
            rows.append((day, arm, 0, seg, 100, rev))
    write_rows(path, rows)


def test_unit_totals_days_keeps_only_early_experiment_days(tmp_path):
    path = tmp_path / "metrics.parquet"
    write_rows(
        path,
        [
            (-1, 0, 0, 0, 50, 500.0),
            (0, 0, 0, 0, 10, 100.0),
            (0, 1, 0, 0, 20, 220.0),
            (1, 0, 1, 0, 30, 300.0),
            (1, 1, 1, 0, 40, 440.0),
            (2, 0, 0, 0, 99, 990.0),
            (2, 1, 1, 0, 99, 990.0),
        ],
    )
    ids, y, n = unit_totals(path, "user_bucket", period="experiment", days=2)
    np.testing.assert_array_equal(ids, [0, 1])
    np.testing.assert_allclose(y, [[100.0, 300.0], [220.0, 440.0]])
    np.testing.assert_array_equal(n, [[10, 30], [20, 40]])


@pytest.mark.parametrize(
    ("period", "days"),
    [
        ("experiment", 0),
        ("experiment", -3),
        ("pre", 2),
        ("experiment", True),
        ("experiment", 1.5),
    ],
)
def test_unit_totals_rejects_bad_days(tmp_path, period, days):
    with pytest.raises(ValueError):
        unit_totals(tmp_path / "unused.parquet", "day", period=period, days=days)


def test_cluster_keeps_full_pre_period_and_cuts_later_days(tmp_path):
    base = tmp_path / "base.parquet"
    pre_changed = tmp_path / "pre_changed.parquet"
    after_changed = tmp_path / "after_changed.parquet"
    write_cluster_rows(base)
    write_cluster_rows(pre_changed, pre_rev_seg2=200.0)
    write_cluster_rows(after_changed, day2_rev_seg2=500.0)

    e_base = estimate(base, "cluster", days=2)
    e_pre = estimate(pre_changed, "cluster", days=2)
    e_after = estimate(after_changed, "cluster", days=2)
    assert abs(e_pre.log_lift - e_base.log_lift) > 1e-6
    assert e_after == e_base


def test_days_none_matches_full_length_for_all_designs(cfg, tmp_path):
    full_cfg = {**cfg, "market": {**cfg["market"], "num_segments": 20}}
    full_days = full_cfg["traffic"]["experiment_days"]
    for design, folder in (
        ("naive_user", "naive_user"),
        ("budget_split", "budget_split"),
        ("cluster", "cluster"),
        ("switchback", "switchback_4h"),
    ):
        d_cfg = {**full_cfg, "experiment": {**full_cfg["experiment"], "design": design}}
        path = metrics_path(tmp_path, folder, "1.0", 0)
        build_mock(d_cfg, path, seed=0)
        assert estimate(path, folder, days=None) == estimate(path, folder, days=full_days)


def test_short_duration_bias_uses_full_run_truth(tmp_path):
    # days 0..6 lift = 0.20, days 7..27 lift = 0.00 -> full 28 day truth = 0.05
    daily_lifts = [0.20] * 7 + [0.00] * 21
    write_run(tmp_path / "leak=low", "naive_user", "2.0", 0, daily_lifts)

    rows = build_rows(tmp_path, [0])
    by_days = {r["days"]: r for r in rows}
    assert set(by_days) == {7, 14, 28}
    assert abs(by_days[7]["bias_pct"] - 15.0) < 1e-10
    assert abs(by_days[7]["rmse_pct"] - 15.0) < 1e-10
    assert abs(by_days[28]["bias_pct"]) < 1e-10


def test_check_days_rejects_short_and_gapped_runs(tmp_path):
    short_path = tmp_path / "short.parquet"
    write_rows(short_path, [(d, 0, 0, 0, 10, 10.0) for d in range(14)])
    with pytest.raises(ValueError) as exc_short:
        check_days(short_path)
    assert str(short_path) in str(exc_short.value)

    gapped_path = tmp_path / "gapped.parquet"
    write_rows(gapped_path, [(d, 0, 0, 0, 10, 10.0) for d in range(FULL_DAYS) if d != 12])
    with pytest.raises(ValueError) as exc_gapped:
        check_days(gapped_path)
    assert str(gapped_path) in str(exc_gapped.value)

    full_path = tmp_path / "full.parquet"
    write_rows(full_path, [(d, 0, 0, 0, 10, 10.0) for d in range(FULL_DAYS)])
    check_days(full_path)

    # build_rows must also catch a 14 day run instead of reporting it as 28 days
    leak_root = tmp_path / "runs" / "leak=low"
    write_run(leak_root, "naive_user", "2.0", 0, [0.05] * 14)
    with pytest.raises(ValueError) as exc_rows:
        build_rows(tmp_path / "runs", [0])
    assert "naive_user" in str(exc_rows.value)


def test_build_rows_maps_budgets_skips_missing_design_and_fails_missing_seed(tmp_path):
    leak_root = tmp_path / "leak=low"
    # loose (2.0): full truth = 0.20, test = 0.25 -> bias_pct = +5.0
    write_run(leak_root, "naive_user", "2.0", 0, [0.20] * FULL_DAYS)
    write_rows(
        metrics_path(leak_root, "naive_user", "2.0", 0),
        [
            (d, arm, bucket, 0, 50, 50.0 if arm == 0 else 62.5)
            for d in range(FULL_DAYS)
            for arm in (0, 1)
            for bucket in (0, 1)
        ],
    )
    # tight (0.4): full truth = -0.10, test = -0.13 -> bias_pct = -3.0
    write_run(leak_root, "naive_user", "0.4", 0, [-0.10] * FULL_DAYS)
    write_rows(
        metrics_path(leak_root, "naive_user", "0.4", 0),
        [
            (d, arm, bucket, 0, 50, 50.0 if arm == 0 else 43.5)
            for d in range(FULL_DAYS)
            for arm in (0, 1)
            for bucket in (0, 1)
        ],
    )

    rows = build_rows(tmp_path, [0])
    assert len(rows) == 6
    keys = {(r["budget"], r["leak"], r["days"], r["design"]) for r in rows}
    assert len(keys) == len(rows)
    for row in rows:
        assert set(row.keys()) == ROW_KEYS
        assert row["leak"] == "low"
        assert row["design"] == "naive_user"
        budget_dir = "2.0" if row["budget"] == "loose" else "0.4"
        expected_bias = 5.0 if row["budget"] == "loose" else -3.0
        assert abs(row["bias_pct"] - expected_bias) < 1e-10
        res = score(
            partial(own_estimator, days=row["days"]),
            leak_root,
            "naive_user",
            budget_dir,
            [0],
        )
        assert abs(row["bias_pct"] - res["bias"] * 100.0) < 1e-12
        assert abs(row["rmse_pct"] - res["rmse"] * 100.0) < 1e-12
        assert row["wrong_decision_rate"] == res["wrong_rate"]
        assert row["wrong_decision_se"] == res["wrong_rate_se"]

    # folder exists for seed 0, seed 1 is missing -> must raise
    with pytest.raises(FileNotFoundError):
        build_rows(tmp_path, [0, 1])


def test_check_covers_the_global_runs(tmp_path):
    leak_root = tmp_path / "leak=low"
    write_run(leak_root, "naive_user", "2.0", 0, [0.05] * FULL_DAYS)
    short = [(d, 1, 0, 0, 100, 105.0) for d in range(14)]
    write_rows(metrics_path(leak_root, "global_treatment", "2.0", 0), short)
    with pytest.raises(ValueError, match="global_treatment"):
        build_rows(tmp_path, [0])


def test_every_folder_lands_in_the_right_row(tmp_path):
    # truth is 0 everywhere and each folder has its own lift, so bias tells which folder was read
    expected = {}
    for leak in ("low", "medium", "high"):
        leak_root = tmp_path / f"leak={leak}"
        for budget, budget_dir in (("loose", "2.0"), ("medium", "1.0"), ("tight", "0.4")):
            for design, folder in (
                ("naive_user", "naive_user"),
                ("budget_split", "budget_split"),
                ("switchback", "switchback_4h"),
                ("cluster", "cluster"),
            ):
                pct = len(expected) + 1
                expected[leak, budget, design] = pct
                write_run(leak_root, folder, budget_dir, 0, [0.0] * FULL_DAYS)
                rows = [
                    (d, arm, unit, 2 * arm + unit, 50, 50.0 + (pct / 2 if arm and d >= 0 else 0))
                    for d in range(-2, FULL_DAYS)
                    for arm in (0, 1)
                    for unit in (0, 1)
                ]
                write_rows(metrics_path(leak_root, folder, budget_dir, 0), rows)

    rows = build_rows(tmp_path, [0])
    assert len(rows) == 108
    for r in rows:
        assert abs(r["bias_pct"] - expected[r["leak"], r["budget"], r["design"]]) < 1e-9


def test_main_writes_valid_plan_json(tmp_path, capsys):
    write_run(tmp_path / "leak=low", "naive_user", "2.0", 0, [0.05] * FULL_DAYS)
    out_file = Path(tmp_path) / "out" / "plan.json"
    main(
        [
            "--root",
            str(tmp_path),
            "--seeds",
            "1",
            "--source",
            "Hand-made test runs",
            "--out",
            str(out_file),
        ]
    )
    assert "3 of 108 rows" in capsys.readouterr().out
    data = json.loads(out_file.read_text(encoding="utf-8"))
    assert data["version"] == 1
    assert data["source"] == "Hand-made test runs"
    assert data["seeds"] == 1
    assert len(data["rows"]) == 3

    empty_root = tmp_path / "empty"
    empty_root.mkdir()
    with pytest.raises(SystemExit):
        main(
            [
                "--root",
                str(empty_root),
                "--seeds",
                "1",
                "--source",
                "Empty",
                "--out",
                str(tmp_path / "unused.json"),
            ]
        )
