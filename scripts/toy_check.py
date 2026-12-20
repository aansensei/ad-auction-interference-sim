"""Feasibility check: revenue and click lift under shared budgets.

Solves a first-price pacing equilibrium for global control, global treatment,
a naive split and a budget split, then prints relative lift in percent.
Auction-level randomization, 3 seeds, no confidence intervals.
"""

import numpy as np

N_USERS = 5000
LATENT_DIM = 16
BUDGET_RATIOS = {"loose": 2.0, "medium": 1.0, "tight": 0.4}


def make_market(seed, n_auctions, n_advertisers):
    rng = np.random.default_rng(seed)
    user_vecs = rng.normal(size=(N_USERS, LATENT_DIM))
    adv_vecs = rng.normal(size=(n_advertisers, LATENT_DIM))
    users = rng.integers(0, N_USERS, n_auctions)
    ctr = 0.05 * np.exp(0.5 * (user_vecs[users] @ adv_vecs.T) / np.sqrt(LATENT_DIM))
    value = rng.lognormal(0, 0.3, n_advertisers)
    lift = rng.uniform(-0.10, 0.20, n_advertisers)
    arm = rng.integers(0, 2, n_auctions)
    return ctr.astype(np.float32), value.astype(np.float32), lift.astype(np.float32), arm


def run_market(ctr, value, budget, iters):
    """Run all auctions at the pacing equilibrium. A budget of None means unlimited."""
    n_advertisers = len(value)
    mu = np.ones(n_advertisers, dtype=np.float32)
    base = ctr * value
    rows = np.arange(len(ctr))
    for i in range(iters):
        bids = base * mu
        winner = bids.argmax(1)
        price = bids[rows, winner]
        spend = np.bincount(winner, weights=price, minlength=n_advertisers)
        if budget is None:
            break
        step = 0.3 / (1 + i / 40)
        factor = np.clip((budget / np.maximum(spend, 1e-9)) ** step, 0.8, 1.25)
        mu = np.minimum(1.0, mu * factor).astype(np.float32)
    revenue = price.astype(np.float64)
    clicks = ctr[rows, winner].astype(np.float64)
    return revenue, clicks, spend


def scenario(seed, budget_ratio, hetero, n_auctions=50_000, n_advertisers=100, iters=200):
    """Return lift per metric as (true, naive estimate, budget split estimate)."""
    ctr, value, lift, arm = make_market(seed, n_auctions, n_advertisers)
    budget = budget_ratio * run_market(ctr, value, None, 1)[2]
    ctr_t = (ctr * (1 + (lift if hetero else 0.05))).astype(np.float32)

    control = run_market(ctr, value, budget, iters)
    treatment = run_market(ctr_t, value, budget, iters)
    mixed = np.where(arm[:, None] == 1, ctr_t, ctr)
    naive = run_market(mixed, value, budget, iters)
    split = []
    for side in (0, 1):
        chosen = arm == side
        side_ctr = (ctr_t if side else ctr)[chosen]
        split.append(run_market(side_ctr, value, budget * chosen.mean(), iters))

    result = {}
    for k, metric in enumerate(("revenue", "clicks")):
        true_lift = treatment[k].mean() / control[k].mean() - 1
        naive_lift = naive[k][arm == 1].mean() / naive[k][arm == 0].mean() - 1
        split_lift = split[1][k].mean() / split[0][k].mean() - 1
        result[metric] = (true_lift, naive_lift, split_lift)
    return result


def main():
    for hetero in (False, True):
        label = "hetero" if hetero else "uniform"
        for name, ratio in BUDGET_RATIOS.items():
            runs = [scenario(seed, ratio, hetero) for seed in (1, 2, 3)]
            parts = []
            for metric in ("revenue", "clicks"):
                true_lift, naive, split = 100 * np.mean([r[metric] for r in runs], axis=0)
                parts.append(
                    f"{metric} truth {true_lift:6.2f} naive {naive:6.2f} split {split:6.2f}"
                )
            print(f"{label:7s} {name:6s} " + " | ".join(parts), flush=True)


if __name__ == "__main__":
    main()
