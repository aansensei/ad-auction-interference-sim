import json

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from analytics.evaluate import evaluate, own_estimator, score
from analytics.read import metrics_path
from benchmark.make_sample import make_sample
from benchmark.run import load_estimator, main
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


def write_fixed_truth_runs(root, design="naive_user", budget="1.0"):
    # seed 0: truth = +0.05 (inside [0.01, 0.09], ship right)
    # seed 1: truth = +0.13 (above interval, ship right)
    # seed 2: truth = -0.07 (negative, below interval, ship wrong)
    truths = {0: 105.0, 1: 113.0, 2: 93.0}
    for seed, treat_rev in truths.items():
        write_rows(metrics_path(root, "global_control", budget, seed), [(0, 0, 0, 0, 100, 100.0)])
        write_rows(
            metrics_path(root, "global_treatment", budget, seed),
            [(0, 1, 0, 0, 100, treat_rev)],
        )
        write_rows(metrics_path(root, design, budget, seed), [(0, 0, 0, 0, 100, 100.0)])


def test_score_matches_hand_calculation_with_asymmetric_truths(tmp_path):
    write_fixed_truth_runs(tmp_path)

    def fixed_est(metrics, design):
        return (0.05, 0.01, 0.09)

    res = score(fixed_est, tmp_path, "naive_user", "1.0", [0, 1, 2])
    assert res["design"] == "naive_user"
    assert res["seeds"] == 3
    assert abs(res["mean_truth"] - 0.11 / 3.0) < 1e-12
    assert abs(res["mean_lift"] - 0.05) < 1e-12
    # errors = [0.00, -0.08, 0.12]
    assert abs(res["bias"] - 0.04 / 3.0) < 1e-12
    assert abs(res["bias_se"] - np.sqrt(0.0304) / 3.0) < 1e-12
    assert abs(res["rmse"] - np.sqrt(0.0208 / 3.0)) < 1e-12
    # 1 of 3 for both so swapping right and wrong gives 2/3 instead
    assert abs(res["coverage"] - 1.0 / 3.0) < 1e-12
    assert abs(res["coverage_se"] - np.sqrt(2.0 / 27.0)) < 1e-12
    assert abs(res["wrong_rate"] - 1.0 / 3.0) < 1e-12
    assert abs(res["wrong_rate_se"] - np.sqrt(2.0 / 27.0)) < 1e-12


def test_score_own_estimator_matches_evaluate(cfg, tmp_path):
    for seed in (0, 1):
        for design in ("global_control", "global_treatment", "naive_user"):
            d_cfg = {**cfg, "experiment": {**cfg["experiment"], "design": design}}
            build_mock(d_cfg, metrics_path(tmp_path, design, "1.0", seed), seed=seed)

    assert score(own_estimator, tmp_path, "naive_user", "1.0", [0, 1]) == evaluate(
        tmp_path, "naive_user", "1.0", [0, 1]
    )


@pytest.mark.parametrize(
    "bad_output",
    [
        (float("nan"), 0.0, 0.1),
        (0.05, float("inf"), 0.1),
        (0.05, 0.09, 0.01),
        (0.05, 0.09),
    ],
)
def test_score_rejects_bad_estimator_output(tmp_path, bad_output):
    seed = 7
    write_rows(metrics_path(tmp_path, "global_control", "1.0", seed), [(0, 0, 0, 0, 100, 100.0)])
    write_rows(metrics_path(tmp_path, "global_treatment", "1.0", seed), [(0, 1, 0, 0, 100, 105.0)])
    write_rows(metrics_path(tmp_path, "naive_user", "1.0", seed), [(0, 0, 0, 0, 100, 100.0)])

    with pytest.raises(ValueError) as exc:
        score(lambda p, d: bad_output, tmp_path, "naive_user", "1.0", [seed])
    msg = str(exc.value)
    assert "naive_user" in msg
    assert str(seed) in msg


def test_load_estimator_valid_and_errors(tmp_path):
    good = tmp_path / "good_est.py"
    good.write_text("def estimate(metrics, design):\n    return 0.1, 0.0, 0.2\n", encoding="utf-8")
    fn = load_estimator(str(good))
    assert fn(None, "naive_user") == (0.1, 0.0, 0.2)
    assert load_estimator("ours") is own_estimator

    missing = tmp_path / "missing_est.py"
    with pytest.raises(SystemExit) as exc_missing:
        load_estimator(str(missing))
    assert str(missing) in str(exc_missing.value)

    no_fn = tmp_path / "no_fn.py"
    no_fn.write_text("VALUE = 1\n", encoding="utf-8")
    with pytest.raises(SystemExit) as exc_no_fn:
        load_estimator(str(no_fn))
    assert "estimate" in str(exc_no_fn.value)


def test_example_estimator_finds_mock_lift(cfg, tmp_path):
    make_sample(cfg, tmp_path, range(5))
    est = load_estimator("benchmark/example_estimator.py")
    res = score(est, tmp_path, "naive_user", "1.0", range(5))
    assert abs(res["bias"]) < 4.0 * res["bias_se"]


def test_example_interval_matches_hand_calculation(tmp_path):
    # treatment / control = 1.1 on day 0 and 1.2 on day 1. day -1 must be ignored
    path = tmp_path / "metrics.parquet"
    rows = []
    for day, treat_rev in ((-1, 500.0), (0, 110.0), (1, 120.0)):
        rows += [(day, 0, 0, 0, 100, 100.0), (day, 1, 0, 0, 100, treat_rev)]
    write_rows(path, rows)

    lift, low, high = load_estimator("benchmark/example_estimator.py")(path, "naive_user")
    # 2 days: sd / sqrt(2) = |d1 - d0| / 2, and t(0.975, df = 1) = 12.7062
    mean, half = np.log(1.1 * 1.2) / 2, 12.7062 * np.log(1.2 / 1.1) / 2
    np.testing.assert_allclose(
        [lift, low, high], np.exp([mean, mean - half, mean + half]) - 1, rtol=1e-4
    )


def test_main_scores_only_the_chosen_design_and_budget(tmp_path, capsys):
    # no "1.0" folder here, so ignoring --budget fails
    write_fixed_truth_runs(tmp_path, "naive_user", "0.4")
    write_fixed_truth_runs(tmp_path, "cluster", "0.4")
    est_file = tmp_path / "const_est.py"
    est_file.write_text("def estimate(m, d):\n    return 0.05, 0.01, 0.09\n", encoding="utf-8")
    args = ["--estimator", str(est_file), "--root", str(tmp_path), "--seeds", "3"]
    main([*args, "--budget", "0.4", "--design", "cluster"])
    out = capsys.readouterr().out
    assert "cluster" in out
    assert "naive_user" not in out


def test_main_writes_expected_json_schema_and_units(tmp_path):
    write_fixed_truth_runs(tmp_path)
    est_file = tmp_path / "const_est.py"
    est_file.write_text(
        "def estimate(metrics, design):\n    return 0.05, 0.01, 0.09\n",
        encoding="utf-8",
    )
    out_file = tmp_path / "out" / "benchmark.json"
    main(
        [
            "--estimator",
            str(est_file),
            "--root",
            str(tmp_path),
            "--seeds",
            "3",
            "--out",
            str(out_file),
            "--source",
            "Hand-made test runs",
        ]
    )

    data = json.loads(out_file.read_text(encoding="utf-8"))
    assert set(data.keys()) == {"version", "source", "seeds", "rows"}
    assert data["version"] == 1
    assert data["source"] == "Hand-made test runs"
    assert type(data["seeds"]) is int
    assert data["seeds"] == 3
    assert len(data["rows"]) == 1

    row = data["rows"][0]
    assert set(row.keys()) == {
        "estimator",
        "bias_pct",
        "rmse_pct",
        "ci_coverage",
        "wrong_decision_rate",
    }
    res = score(load_estimator(str(est_file)), tmp_path, "naive_user", "1.0", range(3))
    assert row["estimator"] == "const_est on naive_user"
    assert abs(row["bias_pct"] - res["bias"] * 100.0) < 1e-12
    assert abs(row["rmse_pct"] - res["rmse"] * 100.0) < 1e-12
    assert row["ci_coverage"] == res["coverage"]
    assert row["wrong_decision_rate"] == res["wrong_rate"]


def test_main_out_without_source_stops_and_writes_no_file(tmp_path):
    out_file = tmp_path / "benchmark.json"
    with pytest.raises(SystemExit) as exc:
        main(["--root", str(tmp_path), "--out", str(out_file)])
    assert "--source" in str(exc.value)
    assert not out_file.exists()
