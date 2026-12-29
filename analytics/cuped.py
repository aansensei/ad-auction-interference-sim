"""CUPED: use the days before the test to remove noise from the measured lift.

Only for tests that label users (naive_user, budget_split): there each bucket has users of both
arms, before and during the test. It works as an estimator file for the benchmark:

python -m benchmark.run --estimator analytics/cuped.py --design budget_split --root data/official
"""

import numpy as np

from analytics.estimators import Estimate, ratio_estimate
from analytics.inference import interval
from analytics.read import unit_totals

USER_DESIGNS = ("naive_user", "budget_split")


def bucket_gaps(y, n):
    """How far each bucket moves the log lift away from the average, treated minus control."""
    totals = y.sum(axis=1)
    r = totals / n.sum(axis=1)
    z = (y - r[:, None] * n) / totals[:, None]
    return z[1] - z[0]


def cuped_estimate(y, n, y_pre, n_pre):
    y, n, y_pre, n_pre = (np.asarray(a, dtype=np.float64) for a in (y, n, y_pre, n_pre))
    if y.shape != y_pre.shape:
        raise ValueError(f"need the same buckets in both periods: {y.shape} and {y_pre.shape}")
    g = y.shape[1]
    if g < 3:
        raise ValueError(f"need at least 3 units, got {g}")
    # also checks the shapes and that every total is positive
    during, before = ratio_estimate(y, n), ratio_estimate(y_pre, n_pre)

    d, d_pre = bucket_gaps(y, n), bucket_gaps(y_pre, n_pre)
    spread = float(d_pre @ d_pre)
    # theta: how much of a gap seen before the test comes back during the test
    theta = float(d @ d_pre) / spread if spread > 0 else 0.0

    # nobody had the new version before the test, so that gap is luck and can be taken out
    left = d - theta * d_pre
    se = float(np.sqrt(g / (g - 2) * np.sum(left**2)))
    return Estimate(log_lift=during.log_lift - theta * before.log_lift, se=se, df=g - 2)


def estimate_cuped(path, design, metric="revenue", days=None):
    if design not in USER_DESIGNS:
        raise ValueError(f"CUPED here needs a test that labels users, got {design}")
    ids, y, n = unit_totals(path, "user_bucket", metric=metric, period="experiment", days=days)
    pre_ids, y_pre, n_pre = unit_totals(path, "user_bucket", metric=metric, period="pre")
    if not np.array_equal(ids, pre_ids):
        raise ValueError(f"buckets differ before and during the test: {path}")
    return cuped_estimate(y, n, y_pre, n_pre)


def estimate(metrics, design):
    """The 3 numbers the benchmark asks for."""
    est = estimate_cuped(metrics, design)
    return est.lift, *interval(est)
