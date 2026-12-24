import numpy as np
import pytest
from scipy import stats

from analytics.estimators import Estimate, cluster_estimate, ratio_estimate
from analytics.inference import SHIP_THRESHOLD, day_bootstrap_se, interval, ship
from engine.traffic import HOURLY_SHARE


def test_interval_and_ship_match_t_formula():
    est = Estimate(log_lift=0.05, se=0.02, df=13)
    q = stats.t.ppf(0.975, 13)
    low, high = interval(est)
    assert abs(low - (np.exp(0.05 - q * 0.02) - 1.0)) < 1e-12
    assert abs(high - (np.exp(0.05 + q * 0.02) - 1.0)) < 1e-12
    assert SHIP_THRESHOLD == 0.005
    assert ship(est) is True
    assert ship(Estimate(log_lift=0.02, se=0.02, df=13)) is False
    # se = 0 puts the low end on the lift itself
    assert ship(Estimate(log_lift=np.log(1.004), se=0.0, df=13)) is False
    assert ship(Estimate(log_lift=np.log(1.006), se=0.0, df=13)) is True


def test_user_coverage_bucket_vs_auction():
    rng = np.random.default_rng(101)
    n_users = 2000
    buckets = np.arange(n_users) % 100
    reps = 2000
    bucket_covered = 0
    auction_covered = 0
    q_auction = stats.norm.ppf(0.975)

    for _ in range(reps):
        arm = (rng.permutation(n_users) < n_users // 2).astype(np.int64)
        user_val = rng.lognormal(0.0, 0.8, size=n_users)
        n_u = rng.poisson(20, size=n_users)
        total_n = int(n_u.sum())
        owner = np.repeat(np.arange(n_users), n_u)
        rev = user_val[owner] * rng.exponential(1.0, size=total_n)
        y_u = np.bincount(owner, weights=rev, minlength=n_users)

        y = np.zeros((2, 100), dtype=np.float64)
        n = np.zeros((2, 100), dtype=np.float64)
        for a in (0, 1):
            m = arm == a
            y[a] = np.bincount(buckets[m], weights=y_u[m], minlength=100)
            n[a] = np.bincount(buckets[m], weights=n_u[m], minlength=100)

        est = ratio_estimate(y, n)
        low, high = interval(est)
        bucket_covered += low <= 0.0 <= high

        # wrong SE treating every auction as independent
        var_log = 0.0
        for a in (0, 1):
            a_mask = arm[owner] == a
            y_a = rev[a_mask]
            r_a = y_a.mean()
            var_log += np.sum((y_a - r_a) ** 2) / (y_a.sum() ** 2)
        se_auction = np.sqrt(var_log)
        a_low = np.exp(est.log_lift - q_auction * se_auction) - 1.0
        a_high = np.exp(est.log_lift + q_auction * se_auction) - 1.0
        auction_covered += a_low <= 0.0 <= a_high

    bucket_cov = bucket_covered / reps
    auction_cov = auction_covered / reps
    assert 0.935 <= bucket_cov <= 0.965
    assert auction_cov < 0.70


def _simulate_switchback(rng, window_hours, n_days=14):
    per_day = 24 // window_hours
    win_share = HOURLY_SHARE.reshape(per_day, window_hours).sum(axis=1)
    one_day = (np.arange(per_day) < per_day // 2).astype(np.int64)
    slot_arm = rng.permuted(np.tile(one_day, (n_days, 1)), axis=1)
    day_eff = rng.lognormal(0.0, 0.2, size=(n_days, 1))
    win_eff = rng.lognormal(0.0, 0.1, size=(n_days, per_day))
    n_win = rng.poisson(2000.0 * win_share, size=(n_days, per_day))
    # gamma(n, 1) matches the sum of n iid Exp(1) auction revenues
    y_win = day_eff * win_eff * rng.gamma(np.maximum(n_win, 1), 1.0) * (n_win > 0)

    y = np.vstack([(y_win * (slot_arm == 0)).sum(axis=1), (y_win * (slot_arm == 1)).sum(axis=1)])
    n = np.vstack([(n_win * (slot_arm == 0)).sum(axis=1), (n_win * (slot_arm == 1)).sum(axis=1)])
    return y, n


@pytest.mark.parametrize("window_hours", [1, 4, 12])
def test_switchback_coverage(window_hours):
    rng = np.random.default_rng(200 + window_hours)
    reps = 2000
    covered = 0
    for _ in range(reps):
        y, n = _simulate_switchback(rng, window_hours)
        low, high = interval(ratio_estimate(y, n))
        covered += low <= 0.0 <= high
    cov = covered / reps
    assert 0.92 <= cov <= 0.97


def test_cluster_coverage():
    rng = np.random.default_rng(303)
    reps = 2000
    covered = 0
    for _ in range(reps):
        size = rng.lognormal(0.0, 0.6, size=20)
        pre = size * rng.lognormal(0.0, 0.05, size=20)
        exp = size * rng.lognormal(0.0, 0.08, size=20)
        arm = (rng.permutation(20) < 10).astype(np.int64)
        low, high = interval(cluster_estimate(exp, pre, arm))
        covered += low <= 0.0 <= high
    cov = covered / reps
    assert 0.93 <= cov <= 0.965


def test_day_bootstrap_se_matches_formula():
    rng = np.random.default_rng(404)
    formula_ses = []
    boot_ses = []
    for _ in range(200):
        y, n = _simulate_switchback(rng, window_hours=4)
        formula_ses.append(ratio_estimate(y, n).se)
        boot_ses.append(day_bootstrap_se(y, n, rng, reps=1000))
    ratio = np.mean(boot_ses) / np.mean(formula_ses)
    assert abs(ratio - 1.0) < 0.10
