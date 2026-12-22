import numpy as np

from engine.traffic import HOURLY_SHARE, SEC_PER_DAY, SEC_PER_HOUR, generate_arrivals


def test_same_seed_same_arrivals(cfg):
    a = generate_arrivals(cfg, np.random.default_rng(1))
    b = generate_arrivals(cfg, np.random.default_rng(1))
    for x, y in zip(a, b, strict=True):
        assert np.array_equal(x, y)


def test_sorted_and_in_range(cfg):
    day, ts, user_id = generate_arrivals(cfg, np.random.default_rng(1))
    assert np.all(np.diff(ts) >= 0)
    assert day.min() == -2 and day.max() == 2
    assert user_id.min() >= 0 and user_id.max() < 2000


def test_hourly_shape_matches_intensity(cfg):
    cfg["traffic"]["auctions_per_day"] = 200_000
    _, ts, _ = generate_arrivals(cfg, np.random.default_rng(1))
    per_hour = np.bincount((ts % SEC_PER_DAY) // SEC_PER_HOUR, minlength=24)
    assert np.allclose(per_hour / per_hour.sum(), HOURLY_SHARE, rtol=0.05)


def test_daily_total_near_config(cfg):
    day, _, _ = generate_arrivals(cfg, np.random.default_rng(1))
    per_day = np.bincount(day + 2)
    # Poisson sd ~ sqrt(20000) = 141, so 3% (600) is >4 sd
    assert np.all(np.abs(per_day - 20_000) < 600)
