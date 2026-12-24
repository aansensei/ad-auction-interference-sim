import json

import numpy as np
import pytest

from analytics.estimators import Estimate, estimate
from analytics.ground_truth import true_lift
from analytics.read import metrics_path
from analytics.replay import replay, solve_pacing
from engine import simulator
from engine.simulator import run_experiment
from scripts import model_experiment, replay_experiment


def make_test(rows, budgets):
    """rows: (day, arm, bucket, {adv: bid}), one per auction."""
    day, arm, bucket = (np.array([r[i] for r in rows]) for i in range(3))
    bids = [(i, adv, bid) for i, r in enumerate(rows) for adv, bid in r[3].items()]
    auction, adv, bid = (np.array(col) for col in zip(*bids, strict=True))
    log = {"auction": auction, "adv_id": adv, "bid": bid.astype(float)}
    out = {"day": day, "arm": arm, "user_bucket": bucket}
    return log, out, np.array(budgets, dtype=float)


def test_enough_money_means_full_bids():
    auction, adv = np.array([0, 0, 1, 1]), np.array([0, 1, 0, 1])
    log_mu, price = solve_pacing(auction, adv, np.array([2.0, 1.0, 1.0, 3.0]), np.full(2, 100.0))
    np.testing.assert_allclose(log_mu, 0, atol=1e-6)
    np.testing.assert_allclose(price, [2, 3])


def test_short_wallet_lowers_the_bids_until_it_fits():
    # bids add up to 4, money is 2, so mu has to be 0.5
    log_mu, price = solve_pacing(
        np.array([0, 1]), np.array([0, 0]), np.array([1.0, 3.0]), np.array([2.0])
    )
    assert np.exp(log_mu[0]) == pytest.approx(0.5, rel=1e-3)
    np.testing.assert_allclose(price, [0.5, 1.5], rtol=1e-3)


def test_nobody_overspends_and_nobody_slows_down_for_free():
    rng = np.random.default_rng(0)
    n_auctions, n_advs = 4_000, 12
    bid = rng.lognormal(size=(n_auctions, n_advs))
    top_spend = np.bincount(bid.argmax(axis=1), bid.max(axis=1), n_advs)
    budget = top_spend * rng.uniform(0.3, 2.0, n_advs)

    auction = np.repeat(np.arange(n_auctions), n_advs)
    adv = np.tile(np.arange(n_advs), n_auctions)
    log_mu, price = solve_pacing(auction, adv, bid.ravel(), budget)

    winner = (np.exp(log_mu) * bid).argmax(axis=1)
    spend = np.bincount(winner, price, n_advs)
    slowed = log_mu < -0.01
    assert slowed.any() and (~slowed).any()
    assert (spend <= budget * 1.02).all()
    np.testing.assert_allclose(spend[slowed], budget[slowed], rtol=0.02)


def test_money_is_shared_like_traffic():
    # same bids in both arms, but arm 1 has 1 auction of 4. the money is short
    rows = [(0, arm, i, {0: 2.0}) for i, arm in enumerate([0, 0, 0, 1])]
    assert replay(*make_test(rows, [4.0]), groups=0).lift == pytest.approx(0, abs=1e-3)


def test_wallet_refills_every_day():
    # each arm has 2 per day. arm 0 can only use 1 on day 1 and cannot move money between days
    rows = [
        (0, 0, 0, {0: 10.0}),
        (0, 1, 1, {0: 6.0}),
        (1, 0, 0, {0: 1.0}),
        (1, 1, 1, {0: 5.0}),
    ]
    assert replay(*make_test(rows, [4.0]), groups=0).lift == pytest.approx(4 / 3 - 1, abs=1e-3)


def test_empty_wallets_and_days_before_the_test_do_not_count():
    rows = [
        (-1, 0, 0, {0: 50.0}),
        (0, 0, 0, {0: 1.0, 1: 1e9}),
        (0, 1, 1, {0: 2.0, 1: 1e9}),
    ]
    assert replay(*make_test(rows, [1_000.0, 0.0]), groups=0).lift == pytest.approx(1.0)


def test_interval_leaves_out_whole_user_groups():
    # money is never short, so replay is a ratio of means and can be checked by hand
    rng = np.random.default_rng(1)
    n = 400
    bucket = rng.integers(0, 100, n)
    arm = (rng.permutation(100) % 2)[bucket]
    bid = rng.lognormal(size=n) * (1 + 0.2 * arm)
    rows = [(0, a, b, {0: v}) for a, b, v in zip(arm, bucket, bid, strict=True)]
    est = replay(*make_test(rows, [1e6]))

    def log_ratio(keep):
        return np.log(bid[keep & (arm == 1)].mean() / bid[keep & (arm == 0)].mean())

    parts = np.array([log_ratio(bucket % 10 != g) for g in range(10)])
    assert est.log_lift == pytest.approx(log_ratio(np.ones(n, dtype=bool)))
    assert est.se == pytest.approx(np.sqrt(0.9 * ((parts - parts.mean()) ** 2).sum()))
    assert est.df == 9


def test_missing_arm_gives_a_clear_error():
    with pytest.raises(ValueError, match="no bids for arm 1 on day 0"):
        replay(*make_test([(0, 0, 0, {0: 1.0})], [1.0]), groups=0)


def test_keep_top_keeps_the_highest_bids_of_each_auction():
    log = {
        "auction": np.array([4, 4, 4, 7, 9, 9]),
        "adv_id": np.array([0, 1, 2, 5, 3, 4]),
        "bid": np.array([1.0, 3.0, 2.0, 1.0, 5.0, 6.0]),
    }
    top = replay_experiment.keep_top(log, 2)
    assert top["auction"].tolist() == [4, 4, 7, 9, 9]
    assert top["adv_id"].tolist() == [1, 2, 5, 4, 3]


@pytest.fixture
def small_cfg(monkeypatch):
    monkeypatch.setattr(model_experiment, "LOG_PER_DAY", 1_000)
    cfg = replay_experiment.PARTIAL_CFG
    return {
        **cfg,
        "market": {
            **cfg["market"],
            "num_users": 400,
            "num_advertisers": 40,
            "latent_dim": 2,
            "num_segments": 4,
        },
        "traffic": {"auctions_per_day": 3_000, "pre_days": 2, "experiment_days": 3},
    }


def test_repairs_a_real_run_when_money_is_short(small_cfg, tmp_path):
    cases = replay_experiment.run_seed(0, [0.5], [0.4], tmp_path, small_cfg)
    (case,) = cases
    error = {m: abs(case[m]["lift"] - case["truth"]) for m in replay_experiment.METHODS}
    assert error["naive"] > 0.05
    assert error["replay"] < error["naive"] / 3
    assert case["replay"]["low"] < case["replay"]["lift"] < case["replay"]["high"]


def test_case_uses_the_money_and_the_runs_of_its_own_setting(small_cfg, tmp_path, monkeypatch):
    calibrated, replayed = [], []
    real_calibrate = simulator.calibrate_budgets

    def spy_calibrate(cfg, *args, **kwargs):
        calibrated.append((cfg["auction"]["budget_mix"], real_calibrate(cfg, *args, **kwargs)))
        return calibrated[-1][1]

    def spy_replay(log, out, budgets, groups=10):
        replayed.append(budgets)
        return Estimate(log_lift=0.1, se=0.01, df=9)

    monkeypatch.setattr(simulator, "calibrate_budgets", spy_calibrate)
    monkeypatch.setattr(replay_experiment, "replay", spy_replay)
    (case,) = replay_experiment.run_seed(0, [0.5], [1.0], tmp_path, small_cfg)

    # 4 runs of the simulator, all with the money that replay got
    assert [mix for mix, _ in calibrated] == [0.5] * 4
    for budgets in replayed:
        np.testing.assert_allclose(budgets, calibrated[0][1])
    paths = {
        d: metrics_path(tmp_path / "mix_0.5", d, 1.0, 0)
        for d in ("global_control", "global_treatment", "naive_user", "budget_split")
    }
    assert case["truth"] == true_lift(paths["global_treatment"], paths["global_control"])
    assert case["naive"]["lift"] == estimate(paths["naive_user"], "naive_user").lift
    assert case["budget_split"]["lift"] == estimate(paths["budget_split"], "budget_split").lift


@pytest.mark.parametrize(
    "log_lift, truth, did_ship, right",
    [(0.1, 0.05, True, True), (0.1, 0.003, True, False), (0.0, 0.003, False, True)],
)
def test_a_tiny_lift_is_not_worth_shipping(log_lift, truth, did_ship, right):
    row = replay_experiment.as_row(Estimate(log_lift=log_lift, se=0.01, df=9), truth)
    assert (row["ship"], row["right"]) == (did_ship, right)


def test_log_points_to_the_right_rows(small_cfg):
    cfg = model_experiment.make_run_cfg(small_cfg, "naive_user", 0, 0.4)
    writer = replay_experiment.BidLog()
    out = run_experiment(cfg, bid_writer=writer)
    log = writer.columns()
    assert out["day"][log["auction"]].min() == 0
    # the winner of an auction must be one of the advs that bid in it
    won = np.flatnonzero((out["day"] >= 0) & (out["adv_id"] >= 0))
    pairs = set(zip(log["auction"].tolist(), log["adv_id"].tolist(), strict=True))
    assert all((i, out["adv_id"][i]) in pairs for i in won.tolist())


def test_command_saves_every_case(small_cfg, tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(replay_experiment, "ProcessPoolExecutor", InlinePool)
    monkeypatch.setattr(replay_experiment, "as_completed", list)
    monkeypatch.setattr(replay_experiment, "PARTIAL_CFG", small_cfg)
    out = tmp_path / "numbers.json"
    replay_experiment.main(
        ["--seeds", "0", "--mixes", "0.5", "--budgets", "0.4", "2", "--root", str(tmp_path)]
        + ["--out", str(out)]
    )
    cases = json.loads(out.read_text(encoding="utf-8"))
    assert [(c["mix"], c["budget"]) for c in cases] == [(0.5, 0.4), (0.5, 2.0)]
    assert set(cases[0]) >= {"truth", "naive", "replay", "budget_split", "top_1", "top_3"}
    assert "replay" in capsys.readouterr().out


class InlinePool:
    # one process: patches made by the test stay visible
    def __init__(self, max_workers):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def submit(self, fn, *args):
        return InlineJob(fn(*args))


class InlineJob:
    def __init__(self, value):
        self.value = value

    def result(self):
        return self.value
