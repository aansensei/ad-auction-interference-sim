import numpy as np
from scipy import stats

SRM_ALPHA = 0.001


def srm_pvalue(n_treated, n_control):
    """Exact two-sided binomial test p-value against a 50/50 split."""
    return float(stats.binomtest(int(n_treated), int(n_treated + n_control), 0.5).pvalue)


def count_units(design, assignment, arrivals, market, window_sec=None):
    """Count distinct randomized units as (n_treated, n_control)."""
    _, ts, user_id = arrivals

    if design in ("naive_user", "budget_split"):
        arm = assignment.auction_arm
        units = user_id
    elif design == "switchback":
        if window_sec is None:
            raise ValueError("switchback needs window_sec")
        arm = assignment.auction_arm
        units = ts // window_sec
    elif design == "cluster":
        arm = assignment.adv_arm
        units = market.adv_segment
    else:
        raise ValueError(f"unknown design: {design}")

    # unique: 1 user or window has many auctions but was randomized once
    n_treated = len(np.unique(units[arm == 1]))
    n_control = len(np.unique(units[arm == 0]))
    return n_treated, n_control
