import numpy as np
from scipy import stats

# a lift under 0.5% is too small to act on. when every wallet runs dry the true lift is about 0
SHIP_THRESHOLD = 0.005


def interval(est, level=0.95):
    # t, not normal: df can be as low as 9 (cluster) or 13 (switchback)
    q = float(stats.t.ppf(0.5 + level / 2.0, est.df))
    low = float(np.exp(est.log_lift - q * est.se) - 1.0)
    high = float(np.exp(est.log_lift + q * est.se) - 1.0)
    return low, high


def ship(est):
    low, _ = interval(est)
    return bool(low > SHIP_THRESHOLD)


def day_bootstrap_se(y, n, rng, reps=1000):
    """Cross-check switchback SE by resampling whole days with replacement."""
    d = y.shape[1]
    # resample whole days so both arms of a day stay together
    idx = rng.integers(0, d, size=(reps, d))
    y_boot = y[:, idx].sum(axis=2)
    n_boot = n[:, idx].sum(axis=2)

    r_boot = y_boot / n_boot
    log_ratios = np.log(r_boot[1] / r_boot[0])
    # match the small-sample factor in ratio_estimate
    return float(np.std(log_ratios, ddof=1) * np.sqrt(d / (d - 1)))
