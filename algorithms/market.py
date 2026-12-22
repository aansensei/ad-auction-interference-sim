from dataclasses import dataclass

import numpy as np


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

    return Market(U, V, user_segment, adv_segment, value, lift)
