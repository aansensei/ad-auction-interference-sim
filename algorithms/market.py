from dataclasses import dataclass

import numpy as np

BASE_CTR = 0.05


# shape: U (users, dim), V (advs, dim), rest = 1 number per user or adv
@dataclass
class Market:
    U: np.ndarray
    V: np.ndarray
    user_segment: np.ndarray
    adv_segment: np.ndarray
    value: np.ndarray
    lift: np.ndarray


def generate_market(cfg, rng):
    m = cfg["market"]
    n_users, n_advs = m["num_users"], m["num_advertisers"]

    # same rng: changing the call order changes the market even w/ same seed
    U = rng.normal(size=(n_users, m["latent_dim"])).astype(np.float32)
    V = rng.normal(size=(n_advs, m["latent_dim"])).astype(np.float32)
    user_segment = rng.integers(0, m["num_segments"], n_users).astype(np.int16)
    adv_segment = rng.integers(0, m["num_segments"], n_advs).astype(np.int16)

    # lognormal: always > 0, right-skewed, few advs w/ high value
    value = rng.lognormal(0, 0.3, n_advs).astype(np.float32)

    # lift fixed per adv, mean = (low + high) / 2 = +5%
    lift = rng.uniform(m["lift_low"], m["lift_high"], n_advs).astype(np.float32)

    # same lifts handed out by size: the smallest adv gets the best one, the biggest the worst
    order = m.get("lift_order", "random")
    if order not in ("random", "small_up"):
        raise ValueError(f"unknown lift_order: {order}")
    if order == "small_up":
        lift[np.argsort(value)] = np.sort(lift)[::-1]

    return Market(U, V, user_segment, adv_segment, value, lift)


def predict_ctr(market, user_ids, adv_ids, arm):
    # dot(u, v) = taste match. / sqrt(dim) keeps its sd ~ 1 for any dim
    u, v = market.U[user_ids], market.V[adv_ids]
    match = (u * v).sum(axis=-1) / np.sqrt(u.shape[-1])

    # sigmoid squashes any score into (0, 1). match = 0 gives BASE_CTR
    base_logit = np.log(BASE_CTR / (1 - BASE_CTR))
    ctr = 1 / (1 + np.exp(-(base_logit + 0.5 * match)))

    # arm = 0 keeps ctr, arm = 1 multiplies by (1 + lift of that adv)
    return ctr * (1 + arm * market.lift[adv_ids])
