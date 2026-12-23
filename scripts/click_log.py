import numpy as np

from algorithms.market import predict_ctr

CHUNK_SIZE = 20_000


def eligible_ads(cfg, market, user_id, rng):
    # own segment always joins, the others join w/ prob leak
    same_seg = market.user_segment[user_id, None] == market.adv_segment[None, :]
    eligible = same_seg | (rng.random(same_seg.shape) < cfg["market"]["leak"])
    eligible[~eligible.any(axis=1)] = True
    return eligible


def make_click_log(cfg, market, rng, days, per_day, explore=0.1):
    n_users, n_advs = market.U.shape[0], market.V.shape[0]
    avg_ctr = predict_ctr(market, np.arange(n_users)[:, None], np.arange(n_advs), 0).mean(axis=0)
    base_bid = market.value * avg_ctr

    total = days * per_day
    day = np.repeat(np.arange(days, dtype=np.int16), per_day)
    user_id = np.empty(total, dtype=np.int32)
    adv_id = np.empty(total, dtype=np.int32)
    click = np.empty(total, dtype=bool)
    is_explore = np.empty(total, dtype=bool)

    for start in range(0, total, CHUNK_SIZE):
        end = min(start + CHUNK_SIZE, total)
        m = end - start
        u = rng.integers(0, n_users, m, dtype=np.int32)
        eligible = eligible_ads(cfg, market, u, rng)

        # pace in [0.5, 1] mimics budgets so one adv does not win every auction
        exp = rng.random(m) < explore
        rand_adv = np.where(eligible, rng.random((m, n_advs)), -1.0).argmax(axis=1)
        pace = rng.uniform(0.5, 1.0, (m, n_advs))
        win_adv = np.where(eligible, base_bid * pace, -1.0).argmax(axis=1)
        chosen = np.where(exp, rand_adv, win_adv).astype(np.int32)

        user_id[start:end] = u
        adv_id[start:end] = chosen
        is_explore[start:end] = exp
        click[start:end] = rng.random(m) < predict_ctr(market, u, chosen, 0)

    return {
        "day": day,
        "user_id": user_id,
        "adv_id": adv_id,
        "click": click,
        "explore": is_explore,
    }
