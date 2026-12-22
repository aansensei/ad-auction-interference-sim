from dataclasses import dataclass

import numpy as np

from engine.traffic import SEC_PER_DAY


# arm: 0 = control, 1 = treatment
# auction_arm: per auction (N,), None for cluster since the winner decides the arm there
# adv_arm: per adv (A,), cluster only. wallet: per auction (N,), budget_split only
# router only labels: the simulator applies treatment when day >= 0
@dataclass
class Assignment:
    auction_arm: np.ndarray | None
    adv_arm: np.ndarray | None = None
    wallet: np.ndarray | None = None


def random_half(n, rng):
    # exactly n // 2 ones in random order, so no sampling noise in the split
    return (rng.permutation(n) < n // 2).astype(np.int8)


def switchback_arms(ts, window, rng):
    if SEC_PER_DAY % window or (SEC_PER_DAY // window) % 2:
        raise ValueError(f"window must split a day into an even number of slots: {window}")
    per_day = SEC_PER_DAY // window
    slot = ts // window
    n_days = slot.max() // per_day + 1

    # half of the windows treated in every day, shuffled per day,
    # so both arms see each day equally
    one_day = (np.arange(per_day) < per_day // 2).astype(np.int8)
    slot_arm = rng.permuted(np.tile(one_day, (n_days, 1)), axis=1).ravel()
    return slot_arm[slot]


def assign(cfg, arrivals, market, rng):
    design = cfg["experiment"]["design"]
    _, ts, user_id = arrivals
    n = len(user_id)
    n_users = len(market.U)

    if design == "global_control":
        return Assignment(np.zeros(n, dtype=np.int8))

    if design == "global_treatment":
        return Assignment(np.ones(n, dtype=np.int8))

    if design == "naive_user":
        # randomize users, not auctions: a user keeps one arm all experiment
        return Assignment(random_half(n_users, rng)[user_id])

    if design == "switchback":
        # the whole market flips together, so no cross-arm competition inside a window
        return Assignment(switchback_arms(ts, cfg["experiment"]["switchback_window_sec"], rng))

    if design == "cluster":
        # randomize adv segments: advs that compete mostly share an arm
        seg_arm = random_half(cfg["market"]["num_segments"], rng)
        return Assignment(None, adv_arm=seg_arm[market.adv_segment])

    if design == "budget_split":
        # 2 user buckets = 2 separate markets, each w/ its own wallets
        wallet = random_half(n_users, rng)[user_id]
        # coin flip for which bucket gets treatment
        treated = rng.integers(0, 2)
        return Assignment((wallet == treated).astype(np.int8), wallet=wallet)

    raise NotImplementedError(design)
