import copy

import numpy as np
import pytest

from algorithms.market import Market, generate_market
from engine.router import Assignment, assign
from engine.simulator import (
    MemoryWriter,
    calibrate_budgets,
    make_wallets,
    run_experiment,
    simulate,
)
from engine.traffic import generate_arrivals


@pytest.fixture
def budget_cfg(cfg):
    cfg = copy.deepcopy(cfg)
    cfg["traffic"] = {"auctions_per_day": 5_000, "pre_days": 2, "experiment_days": 2}
    cfg["auction"] = {"reserve_price": 0.0, "pacing": "pid", "budget_ratio": 0.4}
    return cfg


def run_parts(cfg, design, split_advs=None):
    """Like run_experiment, but also returns the budgets and the assignment."""
    cfg["experiment"].update(design=design, split_advs=split_advs)
    rngs = [np.random.default_rng(s) for s in np.random.SeedSequence(1).spawn(5)]
    market = generate_market(cfg, rngs[0])
    arrivals = generate_arrivals(cfg, rngs[1])
    assignment = assign(cfg, arrivals, market, rngs[2])
    budgets = calibrate_budgets(cfg, market, arrivals, rngs[4])
    writer = MemoryWriter()
    simulate(cfg, market, arrivals, assignment, budgets, rngs[3], writer)
    return writer.columns(), budgets, assignment


def spend_per_day(out, n_advs, mask=True):
    keep = (out["adv_id"] >= 0) & mask
    spend = np.zeros((out["day"].max() + 3, n_advs))
    np.add.at(spend, (out["day"][keep] + 2, out["adv_id"][keep]), out["revenue"][keep])
    return spend


def tiny_run(budgets, n_auctions, value, assignment=None):
    # 1 segment, zero embeddings: every CTR is 0.05, so bids are value x 0.05
    n_advs = len(value)
    market = Market(
        U=np.zeros((1, 2)),
        V=np.zeros((n_advs, 2)),
        user_segment=np.zeros(1, dtype=int),
        adv_segment=np.zeros(n_advs, dtype=int),
        value=np.array(value, dtype=float),
        lift=np.zeros(n_advs),
    )
    zeros = np.zeros(n_auctions, dtype=int)
    assignment = assignment or Assignment(zeros.astype(np.int8))
    cfg = {"experiment": {}, "market": {"leak": 0.0}, "auction": {"reserve_price": 0.0}}
    writer, log = MemoryWriter(), MemoryWriter()
    arrivals = (zeros, zeros, zeros)
    rng = np.random.default_rng(0)
    simulate(cfg, market, arrivals, assignment, np.array(budgets), rng, writer, log)
    return writer.columns(), log.columns()


def test_empty_wallet_leaves_the_auction_and_the_next_adv_wins():
    # adv 0 bids 1.0 and can pay twice, adv 1 bids 0.5 and can pay once, then nobody is left
    out, _ = tiny_run([2.5, 0.6], 5, [20.0, 10.0])
    np.testing.assert_array_equal(out["adv_id"], [0, 0, 1, -1, -1])
    np.testing.assert_allclose(out["revenue"], [1.0, 1.0, 0.5, 0, 0])


def test_bid_log_keeps_losers_and_empty_wallets():
    out, log = tiny_run([2.5, 0.6], 5, [20.0, 10.0])
    assert len(log["bid"]) == 5 * 2
    np.testing.assert_array_equal(log["auction"], np.repeat(np.arange(5), 2))
    np.testing.assert_array_equal(log["adv_id"], [0, 1] * 5)
    np.testing.assert_allclose(log["bid"], [1.0, 0.5] * 5)


def test_bid_log_is_before_pacing_and_does_not_change_the_run(budget_cfg):
    log = MemoryWriter()
    a, b = run_experiment(budget_cfg), run_experiment(budget_cfg, log)
    for k in a:
        np.testing.assert_array_equal(a[k], b[k])
    bids = log.columns()
    best = np.zeros(len(a["day"]))
    np.maximum.at(best, bids["auction"], bids["bid"])
    assert np.all(a["revenue"] <= best)
    assert a["revenue"].sum() < 0.9 * best.sum()

    # same bids w/ and w/o pacing: mu must not leak into the log
    budget_cfg["auction"]["pacing"] = "none"
    no_pacing = MemoryWriter()
    run_experiment(budget_cfg, no_pacing)
    np.testing.assert_array_equal(bids["bid"], no_pacing.columns()["bid"])


@pytest.mark.parametrize("pacing", ["none", "pid", "dual_mirror"])
@pytest.mark.parametrize("design", ["global_treatment", "naive_user", "cluster", "switchback"])
def test_no_adv_spends_more_than_its_daily_budget(budget_cfg, design, pacing):
    budget_cfg["auction"]["pacing"] = pacing
    out, budgets, _ = run_parts(budget_cfg, design)
    spend = spend_per_day(out, len(budgets))
    assert np.all(spend <= budgets + 1e-9)
    assert spend.sum() > 0.8 * budgets.sum() * len(spend)


def test_pacing_makes_money_last_longer(budget_cfg):
    late = {}
    for pacing in ("none", "pid"):
        budget_cfg["auction"]["pacing"] = pacing
        out = run_experiment(budget_cfg)
        evening = (out["day"] >= 0) & (out["hour"] >= 20)
        late[pacing] = out["revenue"][evening].sum()
    assert late["pid"] > 2 * late["none"]


def test_calibration_is_ratio_times_unlimited_spend_and_orders_the_levels(budget_cfg):
    used_up = []
    budgets = {}
    for ratio in (2.0, 1.0, 0.4):
        budget_cfg["auction"]["budget_ratio"] = ratio
        out, budgets[ratio], _ = run_parts(budget_cfg, "global_control")
        last_day = spend_per_day(out, len(budgets[ratio]))[-1]
        used_up.append(np.average(last_day > 0.95 * budgets[ratio], weights=budgets[ratio]))
    np.testing.assert_allclose(budgets[2.0], 5 * budgets[0.4])
    assert used_up[0] < used_up[1] < used_up[2]
    assert used_up[0] < 0.1 and used_up[2] > 0.8


def test_budgets_are_the_same_for_every_design(budget_cfg):
    _, a, _ = run_parts(budget_cfg, "global_control")
    _, b, _ = run_parts(budget_cfg, "budget_split")
    np.testing.assert_array_equal(a, b)


def test_budget_noise_moves_money_between_advs_but_keeps_the_total(budget_cfg):
    _, even, _ = run_parts(budget_cfg, "global_control")
    budget_cfg["auction"]["budget_noise"] = 0.0
    _, zero, _ = run_parts(budget_cfg, "global_control")
    np.testing.assert_array_equal(zero, even)

    budget_cfg["auction"]["budget_noise"] = 0.5
    _, uneven, _ = run_parts(budget_cfg, "global_control")
    assert uneven.sum() == pytest.approx(even.sum())
    has_money = even > 0
    np.testing.assert_array_equal(uneven > 0, has_money)
    # log of the change: spread is budget_noise, the common shift only keeps the total
    change = np.log(uneven[has_money] / even[has_money])
    assert np.std(change) == pytest.approx(0.5, rel=0.35)


def test_budget_mix_shares_part_of_the_money_equally(budget_cfg):
    budgets = {}
    for mix in (0.0, 0.25, 1.0):
        budget_cfg["auction"]["budget_mix"] = mix
        _, budgets[mix], _ = run_parts(budget_cfg, "global_control")
    old = budgets[0.0]
    np.testing.assert_allclose(budgets[1.0], old.mean())
    np.testing.assert_allclose(budgets[0.25], 0.75 * old + 0.25 * old.mean())
    assert budgets[0.25].sum() == pytest.approx(old.sum())


@pytest.mark.parametrize("mix", [-0.1, 1.5])
def test_budget_mix_outside_0_to_1_is_an_error(budget_cfg, mix):
    budget_cfg["auction"]["budget_mix"] = mix
    with pytest.raises(ValueError, match="budget_mix"):
        run_experiment(budget_cfg)


def test_budget_noise_is_the_same_for_every_design_and_level(budget_cfg):
    budget_cfg["auction"]["budget_noise"] = 0.5
    _, a, _ = run_parts(budget_cfg, "global_control")
    _, b, _ = run_parts(budget_cfg, "budget_split")
    np.testing.assert_array_equal(a, b)
    budget_cfg["auction"]["budget_ratio"] = 2.0
    _, loose, _ = run_parts(budget_cfg, "naive_user")
    np.testing.assert_allclose(loose, 5 * a)


def test_budget_split_keeps_each_of_the_two_wallets_within_its_part(budget_cfg):
    out, budgets, assignment = run_parts(budget_cfg, "budget_split")
    share = assignment.wallet.mean()
    for bucket, part in ((0, 1 - share), (1, share)):
        spend = spend_per_day(out, len(budgets), assignment.wallet == bucket)
        assert np.all(spend <= part * budgets + 1e-9)
        assert spend.sum() > 0.8 * part * budgets.sum() * len(spend)


def test_only_the_chosen_advs_are_split():
    assignment = Assignment(None, wallet=np.array([0, 1, 1, 1]))
    cfg = {"experiment": {"split_advs": [1]}}
    wallet_of, daily = make_wallets(cfg, assignment, np.array([10.0, 20.0, 30.0]))
    np.testing.assert_array_equal(wallet_of, [[0, 1, 2], [0, 4, 2]])
    np.testing.assert_allclose(daily, [10, 5, 30, 0, 15, 0])


def test_split_none_shares_every_wallet_like_the_naive_test(budget_cfg):
    out, budgets, assignment = run_parts(budget_cfg, "budget_split", split_advs=[])
    spend = spend_per_day(out, len(budgets))
    assert np.all(spend <= budgets + 1e-9)
    one_bucket = spend_per_day(out, len(budgets), assignment.wallet == 0)
    assert np.any(one_bucket > 0.55 * budgets)


def test_budget_noise_w_no_past_spend_gives_0_not_nan(budget_cfg):
    # a reserve nobody can pay: no adv spends anything before the experiment
    budget_cfg["auction"].update(reserve_price=1e6, budget_noise=0.5)
    _, budgets, _ = run_parts(budget_cfg, "global_control")
    np.testing.assert_array_equal(budgets, 0.0)
