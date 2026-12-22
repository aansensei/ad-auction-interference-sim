import numpy as np

from algorithms.market import generate_market


def test_same_seed_same_market(cfg):
    a = generate_market(cfg, np.random.default_rng(1))
    b = generate_market(cfg, np.random.default_rng(1))
    for name in vars(a):
        assert np.array_equal(getattr(a, name), getattr(b, name))


def test_shapes_follow_config(cfg):
    m = generate_market(cfg, np.random.default_rng(1))
    assert m.U.shape == (2000, 8)
    assert m.V.shape == (50, 8)
    assert m.user_segment.shape == (2000,)
    assert m.adv_segment.shape == (50,)
    assert m.value.shape == m.lift.shape == (50,)
    assert m.user_segment.max() < 5 and m.adv_segment.max() < 5


def test_lift_mean_near_five_percent(cfg):
    # 5000 advs so sd of the mean is ~0.001, tolerance 0.01 is safe
    cfg["market"]["num_advertisers"] = 5000
    m = generate_market(cfg, np.random.default_rng(1))
    assert abs(m.lift.mean() - 0.05) < 0.01
    assert m.lift.min() >= -0.10 and m.lift.max() <= 0.20
