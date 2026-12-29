import numpy as np
import pytest

from analytics.cuped import cuped_estimate, estimate, estimate_cuped
from analytics.estimators import ratio_estimate
from analytics.read import unit_totals
from engine.writer import MetricsWriter


def fake_test(rng, lift=0.03, carry=1.0, buckets=100):
    """Each bucket has a habit that is there before and during the test."""
    n = np.full((2, buckets), 1000.0)
    habit = rng.normal(0, 0.05, (2, buckets))
    y_pre = n * (1 + habit + rng.normal(0, 0.01, habit.shape))
    y = n * (1 + carry * habit + rng.normal(0, 0.01, habit.shape))
    y[1] *= 1 + lift
    return y, n, y_pre, n


def test_less_noise_and_still_centered():
    rng = np.random.default_rng(0)
    plain, better, covered = [], [], 0
    for _ in range(300):
        data = fake_test(rng)
        a, b = ratio_estimate(*data[:2]), cuped_estimate(*data)
        plain.append(a.log_lift)
        better.append(b.log_lift)
        covered += abs(b.log_lift - np.log(1.03)) < 1.984 * b.se
    assert np.std(better) < 0.4 * np.std(plain)
    assert abs(np.mean(better) - np.log(1.03)) < 3 * np.std(better) / np.sqrt(300)
    assert 0.90 <= covered / 300 <= 0.99


def test_se_matches_the_real_spread():
    rng = np.random.default_rng(1)
    runs = [cuped_estimate(*fake_test(rng)) for _ in range(300)]
    ratio = np.mean([r.se for r in runs]) / np.std([r.log_lift for r in runs])
    assert 0.88 < ratio < 1.12


def test_unrelated_history_changes_almost_nothing():
    data = fake_test(np.random.default_rng(2), carry=0.0)
    a, b = ratio_estimate(*data[:2]), cuped_estimate(*data)
    assert abs(a.log_lift - b.log_lift) < 0.5 * a.se
    assert b.se == pytest.approx(a.se, rel=0.1)
    assert b.df == a.df - 1


def test_flat_history_gives_the_plain_answer():
    y, n, _, _ = fake_test(np.random.default_rng(3))
    a, b = ratio_estimate(y, n), cuped_estimate(y, n, n * 2.0, n)
    assert b.log_lift == pytest.approx(a.log_lift)


def test_bad_input():
    y, n, y_pre, n_pre = fake_test(np.random.default_rng(4))
    with pytest.raises(ValueError, match="same buckets"):
        cuped_estimate(y, n, y_pre[:, 1:], n_pre[:, 1:])
    with pytest.raises(ValueError, match="at least 3"):
        cuped_estimate(y[:, :2], n[:, :2], y_pre[:, :2], n_pre[:, :2])
    with pytest.raises(ValueError, match="labels users"):
        estimate_cuped("nowhere.parquet", "cluster")


def test_reads_both_periods_from_a_metrics_file(tmp_path):
    rng = np.random.default_rng(5)
    rows = 40_000
    day, bucket = rng.integers(-3, 4, rows), rng.integers(0, 20, rows)
    arm = rng.integers(0, 2, rows)
    path = tmp_path / "metrics.parquet"
    writer = MetricsWriter(path)
    writer.add(
        {
            "day": day,
            "hour": rng.integers(0, 24, rows),
            "arm": arm,
            "user_bucket": bucket,
            "adv_segment": np.zeros(rows, dtype=np.int16),
            "revenue": (1 + bucket / 20) * np.where((day >= 0) & (arm == 1), 1.1, 1.0),
            "clicks": np.zeros(rows, dtype=bool),
        }
    )
    writer.close()
    lift, low, high = estimate(path, "naive_user")
    assert low < lift < high
    assert lift == pytest.approx(0.1, abs=0.03)
    want = cuped_estimate(
        *unit_totals(path, "user_bucket")[1:], *unit_totals(path, "user_bucket", period="pre")[1:]
    )
    assert lift == pytest.approx(want.lift)
