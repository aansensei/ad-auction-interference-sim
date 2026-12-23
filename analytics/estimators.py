from dataclasses import dataclass

import numpy as np

from analytics.read import unit_totals

SWITCHBACK_DESIGNS = ("switchback_1h", "switchback_4h", "switchback_12h")


@dataclass
class Estimate:
    log_lift: float
    se: float
    df: int

    @property
    def lift(self):
        return float(np.exp(self.log_lift) - 1.0)


def ratio_estimate(y, n):
    y = np.asarray(y, dtype=np.float64)
    n = np.asarray(n, dtype=np.float64)
    if y.ndim != 2 or y.shape[0] != 2 or y.shape != n.shape:
        raise ValueError(f"expected matching (2, G) shapes, got {y.shape} and {n.shape}")
    g = y.shape[1]
    if g < 2:
        raise ValueError(f"need at least 2 units, got {g}")

    y_sum = y.sum(axis=1)
    n_sum = n.sum(axis=1)
    if np.any(n_sum <= 0):
        raise ValueError("each arm needs positive auction counts")
    if np.any(y_sum <= 0):
        raise ValueError("each arm needs positive metric totals")

    r = y_sum / n_sum
    log_lift = float(np.log(r[1] / r[0]))
    # subtract arms inside the same unit: a busy unit moves both together
    z = (y - r[:, None] * n) / y_sum[:, None]
    d = z[1] - z[0]
    se = float(np.sqrt(g / (g - 1) * np.sum(d**2)))
    return Estimate(log_lift=log_lift, se=se, df=g - 1)


def cluster_estimate(experiment, pre, arm):
    experiment = np.asarray(experiment, dtype=np.float64)
    pre = np.asarray(pre, dtype=np.float64)
    arm = np.asarray(arm, dtype=np.int64)
    if experiment.ndim != 1 or experiment.shape != pre.shape or experiment.shape != arm.shape:
        raise ValueError("experiment, pre and arm must be 1D arrays of the same length")
    if len(arm) and not np.isin(arm, (0, 1)).all():
        raise ValueError("arm must contain only 0 and 1")

    e_sums, p_sums, ks = [], [], []
    var = 0.0
    for a in (0, 1):
        mask = arm == a
        k = int(mask.sum())
        if k < 2:
            raise ValueError(f"arm {a} needs at least 2 segments, got {k}")
        e_a, p_a = experiment[mask], pre[mask]
        e_sum, p_sum = float(e_a.sum()), float(p_a.sum())
        if e_sum <= 0 or p_sum <= 0:
            raise ValueError(f"arm {a} needs positive experiment and pre totals")
        z = e_a / e_sum - p_a / p_sum
        var += k / (k - 1) * float(np.sum(z**2))
        e_sums.append(e_sum)
        p_sums.append(p_sum)
        ks.append(k)

    log_lift = float(np.log(e_sums[1] / p_sums[1]) - np.log(e_sums[0] / p_sums[0]))
    # min(k0, k1) - 1, not k0 + k1 - 2: avoids narrow CI w/ ~10 segments per arm
    return Estimate(log_lift=log_lift, se=float(np.sqrt(var)), df=min(ks) - 1)


def _estimate_cluster(path, metric, days=None):
    exp_ids, exp_y, exp_n = unit_totals(
        path, "adv_segment", metric=metric, period="experiment", days=days
    )
    pre_ids, pre_y, pre_n = unit_totals(path, "adv_segment", metric=metric, period="pre")

    # union keeps segments seen in only one period, w/ 0 filled in the other
    seg_ids = np.union1d(exp_ids, pre_ids)
    e_by_arm = np.zeros((2, len(seg_ids)), dtype=np.float64)
    p_by_arm = np.zeros((2, len(seg_ids)), dtype=np.float64)
    n_by_arm = np.zeros((2, len(seg_ids)), dtype=np.int64)
    exp_idx = np.searchsorted(seg_ids, exp_ids)
    pre_idx = np.searchsorted(seg_ids, pre_ids)
    e_by_arm[:, exp_idx] = exp_y
    p_by_arm[:, pre_idx] = pre_y
    n_by_arm[:, exp_idx] += exp_n
    n_by_arm[:, pre_idx] += pre_n

    if np.any((n_by_arm[0] > 0) & (n_by_arm[1] > 0)):
        raise ValueError(f"segment appears in both arms: {path}")
    seg_arm = (n_by_arm[1] > 0).astype(np.int64)
    cols = np.arange(len(seg_ids))
    return cluster_estimate(e_by_arm[seg_arm, cols], p_by_arm[seg_arm, cols], seg_arm)


def estimate(path, design, metric="revenue", days=None):
    if design in ("naive_user", "budget_split"):
        # se by bucket, not by auction: auctions of one user are not independent
        _, y, n = unit_totals(path, "user_bucket", metric=metric, period="experiment", days=days)
        return ratio_estimate(y, n)
    if design in SWITCHBACK_DESIGNS:
        # se by day: budgets reset daily, so windows inside a day affect each other
        _, y, n = unit_totals(path, "day", metric=metric, period="experiment", days=days)
        return ratio_estimate(y, n)
    if design == "cluster":
        return _estimate_cluster(path, metric, days=days)
    raise ValueError(f"unknown design: {design}")
