"""Repair a finished shared-wallet A/B test from its bid log.

In a normal test both versions take money from the same wallets. Here each version gets a
market of its own: keep the auctions of one arm, give every wallet its fair share of the money,
and solve for the pacing multipliers again. The bids are known, only the pacing changes.
"""

import numpy as np
from scipy.optimize import minimize

from analytics.estimators import Estimate

GROUPS = 10
MIN_LOG_MU = -12.0
# the max is smoothed so the solver has a slope to follow, less and less at each step
SMOOTHING = (0.05, 0.01, 0.002, 0.0005, 0.0002)


def solve_pacing(auction, adv, bid, budget, start=None):
    """First-price pacing equilibrium. Return log(mu) per adv and the price of each auction.

    Rows are bids, sorted by auction. It minimizes sum(highest mu * bid) - sum(budget * log(mu))
    with mu <= 1. At the minimum an adv spends its budget, or keeps mu = 1 and has money left.
    """
    first = np.flatnonzero(np.r_[True, auction[1:] != auction[:-1]])
    n_auctions, n_advs = len(first), len(budget)
    row_auction = np.repeat(np.arange(n_auctions), np.diff(np.r_[first, len(auction)]))
    budget_per_auction = budget / n_auctions

    def loss(log_mu, smooth):
        paced = np.exp(log_mu)[adv] * bid
        top = np.maximum.reduceat(paced, first)
        weight = np.exp((paced - top[row_auction]) / smooth)
        total = np.add.reduceat(weight, first)
        value = (top + smooth * np.log(total)).mean() - budget_per_auction @ log_mu
        # weight / total is the chance to win, so the slope is spend - budget per adv
        spend = np.bincount(adv, paced * weight / total[row_auction], n_advs) / n_auctions
        return value, spend - budget_per_auction

    # a good start only needs the last step
    log_mu, steps = (np.zeros(n_advs), SMOOTHING) if start is None else (start, SMOOTHING[-1:])
    for step in steps:
        log_mu = minimize(
            loss,
            log_mu,
            args=(step * bid.max(),),
            jac=True,
            method="L-BFGS-B",
            bounds=[(MIN_LOG_MU, 0.0)] * n_advs,
            options={"maxiter": 300, "ftol": 1e-9, "gtol": 1e-6},
        ).x
    return log_mu, np.maximum.reduceat(np.exp(log_mu)[adv] * bid, first)


def replay(log, out, budgets, groups=GROUPS):
    """Estimate the true lift from the bid log of a naive test.

    log: bids before pacing, sorted by auction. log["auction"] is the row number in out.
    out: one row per auction, from the same run.
    budgets: money per adv per day.
    The interval leaves out 1 of the user groups at a time (jackknife). groups=0 skips it.
    """
    # users are split between the arms, so a whole user bucket leaves together
    group = out["user_bucket"] % max(groups, 1)
    log_day = out["day"][log["auction"]]
    log_arm = out["arm"][log["auction"]]
    # an adv with an empty wallet cannot bid
    has_money = budgets[log["adv_id"]] > 0

    # column 0 uses every group, column 1 + g leaves out group g
    revenue = np.zeros((2, 1 + groups))
    # wallets refill at midnight, so every day is solved alone
    for day in np.unique(out["day"][out["day"] >= 0]):
        today = out["day"] == day
        for arm in (0, 1):
            rows = (log_day == day) & (log_arm == arm) & has_money
            auction, adv, bid = (log[k][rows] for k in ("auction", "adv_id", "bid"))
            start = None
            for col in range(1 + groups):
                left_out = col - 1
                kept = today & (group != left_out)
                r = group[auction] != left_out
                if not r.any():
                    raise ValueError(f"no bids for arm {arm} on day {day}")
                # the arm gets the same share of the money as of the traffic
                share = (kept & (out["arm"] == arm)).sum() / kept.sum()
                log_mu, price = solve_pacing(
                    auction[r], adv[r], bid[r], np.maximum(budgets * share, 1e-12), start
                )
                if start is None:
                    start = log_mu
                # scale the arm back up to the full day
                revenue[arm, col] += price.sum() / share

    log_lift = np.log(revenue[1] / revenue[0])
    if not groups:
        return Estimate(log_lift=float(log_lift[0]), se=float("nan"), df=0)
    spread = np.sum((log_lift[1:] - log_lift[1:].mean()) ** 2)
    se = np.sqrt((groups - 1) / groups * spread)
    return Estimate(log_lift=float(log_lift[0]), se=float(se), df=groups - 1)
