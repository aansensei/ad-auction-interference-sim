import numpy as np

SEC_PER_HOUR = 3600
SEC_PER_DAY = 86400

# share of daily traffic per hour: peak 20:00, trough 08:00
_hours = np.arange(24)
_shape = 1 + 0.5 * np.sin(2 * np.pi * (_hours - 14) / 24)
HOURLY_SHARE = _shape / _shape.sum()


def generate_arrivals(cfg, rng):
    t = cfg["traffic"]
    n_days = t["pre_days"] + t["experiment_days"]

    # intensity is constant inside an hour => count per hour is Poisson
    # and the arrival times inside that hour are uniform
    counts = rng.poisson(t["auctions_per_day"] * HOURLY_SHARE, size=(n_days, 24))
    slot = np.repeat(np.arange(n_days * 24), counts.ravel())  # slot = day * 24 + hour
    ts = slot * SEC_PER_HOUR + rng.integers(0, SEC_PER_HOUR, len(slot))
    ts.sort()

    # day < 0 is pre-period, day >= 0 is the experiment
    day = (ts // SEC_PER_DAY - t["pre_days"]).astype(np.int16)

    # user ids drawn after sorting so a user is independent of the time
    user_id = rng.integers(0, cfg["market"]["num_users"], len(ts)).astype(np.int32)
    return day, ts.astype(np.int32), user_id
