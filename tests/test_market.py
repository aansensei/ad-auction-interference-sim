import numpy as np

from algorithms.market import generate_market, predict_ctr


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


def all_pairs(m, arm):
    # users (N, 1) x advs (A,) broadcasts to an (N, A) table
    return predict_ctr(m, np.arange(2000)[:, None], np.arange(50), arm)


def test_ctr_is_a_probability_near_five_percent(cfg):
    ctr = all_pairs(generate_market(cfg, np.random.default_rng(1)), arm=1)
    assert ctr.shape == (2000, 50)
    assert ctr.min() > 0 and ctr.max() < 1
    assert 0.045 < ctr.mean() < 0.065


def test_treatment_multiplies_ctr_by_one_plus_lift(cfg):
    m = generate_market(cfg, np.random.default_rng(1))
    ratio = all_pairs(m, arm=1) / all_pairs(m, arm=0)
    assert np.allclose(ratio, 1 + m.lift, rtol=1e-5)


def test_arm_can_differ_per_adv(cfg):
    # cluster design: arm is per adv, only treated advs change
    m = generate_market(cfg, np.random.default_rng(1))
    adv_arm = np.arange(50) % 2
    ctr, control = all_pairs(m, adv_arm), all_pairs(m, 0)
    assert np.array_equal(ctr[:, adv_arm == 0], control[:, adv_arm == 0])
    assert not np.allclose(ctr[:, adv_arm == 1], control[:, adv_arm == 1])


def test_treatment_changes_some_winners(cfg):
    # if lift never changed the winner there would be nothing to measure
    m = generate_market(cfg, np.random.default_rng(1))
    before = (all_pairs(m, 0) * m.value).argmax(axis=1)
    after = (all_pairs(m, 1) * m.value).argmax(axis=1)
    assert 0 < (before != after).mean() < 1
