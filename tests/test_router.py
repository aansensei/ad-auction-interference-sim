import numpy as np
import pytest

from algorithms.market import generate_market
from engine.router import assign
from engine.traffic import generate_arrivals


def build(cfg, design):
    cfg["experiment"]["design"] = design
    rng = np.random.default_rng(1)
    market = generate_market(cfg, rng)
    arrivals = generate_arrivals(cfg, rng)
    return market, arrivals, rng


def test_global_designs_are_all_one_arm(cfg):
    market, arrivals, rng = build(cfg, "global_control")
    assert not assign(cfg, arrivals, market, rng).auction_arm.any()
    market, arrivals, rng = build(cfg, "global_treatment")
    assert assign(cfg, arrivals, market, rng).auction_arm.all()


def test_naive_user_keeps_one_arm_per_user(cfg):
    market, arrivals, rng = build(cfg, "naive_user")
    arm = assign(cfg, arrivals, market, rng).auction_arm
    user_id = arrivals[2]
    for u in np.unique(user_id)[:200]:
        assert len(np.unique(arm[user_id == u])) == 1


def test_naive_user_split_is_exactly_half_of_users(cfg):
    # SRM check counts users (the randomization unit), not auctions
    market, arrivals, rng = build(cfg, "naive_user")
    arm = assign(cfg, arrivals, market, rng).auction_arm
    user_id = arrivals[2]
    treated_users = np.unique(user_id[arm == 1])
    control_users = np.unique(user_id[arm == 0])
    assert len(treated_users) == len(control_users) == 1000
    assert not set(treated_users) & set(control_users)


def test_unknown_design_raises(cfg):
    market, arrivals, rng = build(cfg, "bogus")
    with pytest.raises(NotImplementedError):
        assign(cfg, arrivals, market, rng)


def test_cluster_gives_one_arm_per_segment(cfg):
    market, arrivals, rng = build(cfg, "cluster")
    a = assign(cfg, arrivals, market, rng)
    assert a.auction_arm is None
    for s in np.unique(market.adv_segment):
        assert len(np.unique(a.adv_arm[market.adv_segment == s])) == 1


def test_switchback_flips_whole_market_and_balances_each_day(cfg):
    market, arrivals, rng = build(cfg, "switchback")
    arm = assign(cfg, arrivals, market, rng).auction_arm
    slot = arrivals[1] // 14400
    for s in np.unique(slot):
        assert len(np.unique(arm[slot == s])) == 1
    slot_arm = np.array([arm[slot == s][0] for s in np.unique(slot)])
    # 5 days x 6 windows, 3 treated per day
    assert np.all(slot_arm.reshape(5, 6).sum(axis=1) == 3)


def test_switchback_rejects_uneven_window(cfg):
    cfg["experiment"]["switchback_window_sec"] = 5 * 3600
    market, arrivals, rng = build(cfg, "switchback")
    with pytest.raises(ValueError):
        assign(cfg, arrivals, market, rng)


def test_budget_split_user_stays_in_one_wallet_and_wallet_sets_arm(cfg):
    market, arrivals, rng = build(cfg, "budget_split")
    a = assign(cfg, arrivals, market, rng)
    user_id = arrivals[2]
    in_w0, in_w1 = set(user_id[a.wallet == 0]), set(user_id[a.wallet == 1])
    assert not in_w0 & in_w1
    assert len(in_w0) == len(in_w1) == 1000
    for w in (0, 1):
        assert len(np.unique(a.auction_arm[a.wallet == w])) == 1
    assert a.auction_arm[a.wallet == 0][0] != a.auction_arm[a.wallet == 1][0]


def test_budget_split_treated_bucket_is_random(cfg):
    market, arrivals, _ = build(cfg, "budget_split")
    seen = set()
    for seed in range(20):
        a = assign(cfg, arrivals, market, np.random.default_rng(seed))
        seen.add(int(a.auction_arm[a.wallet == 0][0]))
    assert seen == {0, 1}
