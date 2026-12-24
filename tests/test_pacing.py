import numpy as np
import pytest

from algorithms.market import generate_market, predict_ctr
from algorithms.pacing import MIN_MU, PACERS, MirrorPacer, Pacer
from engine import simulator
from engine.router import Assignment
from engine.simulator import MemoryWriter, calibrate_budgets, eligible_advs, simulate
from engine.traffic import generate_arrivals


def test_mu_goes_down_when_ahead_of_plan_and_up_when_behind():
    pacer = Pacer(np.array([10.0, 10.0]))
    pacer.mu = np.array([0.5, 0.5])
    # half of the day is over: adv 0 already spent 9 of 10, adv 1 only 1 of 10
    mu = pacer.update(np.array([9.0, 1.0]), 0.5)
    assert mu[0] < 0.5 < mu[1]


def test_mu_stays_between_min_and_1():
    pacer = Pacer(np.array([10.0, 10.0]))
    for _ in range(500):
        mu = pacer.update(np.array([1000.0, 0.0]), 0.5)
    np.testing.assert_allclose(mu, [MIN_MU, 1.0])


def test_mirror_mu_follows_the_last_step_only():
    pacer = MirrorPacer(np.array([10.0, 10.0]))
    pacer.lam = np.array([1.0, 1.0])
    # first half of the day: adv 0 spends 80%, adv 1 only 20%
    mu = pacer.update(np.array([8.0, 2.0]), 0.5)
    assert mu[0] < 0.5 < mu[1]
    # next 10% of the day: adv 1 spends exactly its share, so mu stays, w/o catching up
    after = pacer.update(np.array([8.0, 3.0]), 0.6)
    assert after[1] == pytest.approx(mu[1])


def test_mirror_mu_stays_between_min_and_1():
    pacer = MirrorPacer(np.array([1.0, 1.0]))
    for _ in range(200):
        pacer.new_day()
        mu = pacer.update(np.array([0.97, 0.0]), 0.01)
    np.testing.assert_allclose(mu, [MIN_MU, 1.0])


def test_mirror_keeps_the_price_of_an_empty_wallet():
    pacer = MirrorPacer(np.array([10.0]))
    pacer.lam = np.array([1.0])
    for elapsed in (0.6, 0.8, 1.0):
        mu = pacer.update(np.array([10.0]), elapsed)
    assert mu == 0.5


def test_new_day_keeps_mu():
    pacer = Pacer(np.array([10.0]))
    before = pacer.update(np.array([9.0]), 0.5)
    pacer.new_day()
    assert pacer.mu == before


def test_zero_budget_does_not_break_the_pacer():
    assert np.isfinite(Pacer(np.array([0.0])).update(np.array([0.0]), 0.5)).all()


def solve_equilibrium(bids, budget, steps=400):
    # fixed mu for all auctions, moved until spend meets the budget (as in toy_check.py)
    mu = np.ones(bids.shape[1])
    rows = np.arange(len(bids))
    for i in range(steps):
        paced = bids * mu
        winner = paced.argmax(axis=1)
        spend = np.bincount(winner, weights=paced[rows, winner], minlength=len(mu))
        ratio = budget / np.maximum(spend, 1e-9)
        mu = np.minimum(1.0, mu * np.clip(ratio ** (0.3 / (1 + i / 40)), 0.8, 1.25))
    return mu, spend


@pytest.mark.parametrize("pacing", list(PACERS))
def test_pacing_is_close_to_the_offline_equilibrium(cfg, monkeypatch, pacing):
    cfg["market"].update(lift_low=0.0, lift_high=0.0)
    cfg["traffic"] = {"auctions_per_day": 20_000, "pre_days": 2, "experiment_days": 3}
    cfg["auction"] = {"reserve_price": 0.0, "pacing": pacing, "budget_ratio": 0.4}
    rngs = [np.random.default_rng(s) for s in np.random.SeedSequence(3).spawn(5)]
    market = generate_market(cfg, rngs[0])
    arrivals = generate_arrivals(cfg, rngs[1])
    day, _, user_id = arrivals
    budgets = calibrate_budgets(cfg, market, arrivals, rngs[2])

    history = []

    class RecordingPacer(PACERS[pacing]):
        def update(self, spend, elapsed_fraction):
            mu = super().update(spend, elapsed_fraction)
            history.append(mu)
            return mu

    monkeypatch.setitem(simulator.PACERS, pacing, RecordingPacer)
    assignment = Assignment(np.zeros(len(day), dtype=np.int8))
    simulate(cfg, market, arrivals, assignment, budgets, rngs[3], MemoryWriter())
    online_mu = np.mean(history[2 * simulator.SLOTS_PER_DAY :], axis=0)  # skip warm-up days

    users = user_id[day >= 0]
    eligible = eligible_advs(market, users, cfg["market"]["leak"], rngs[4])
    ctr = predict_ctr(market, users[:, None], np.arange(len(market.value)), 0)
    total = budgets * 3
    mu, spend = solve_equilibrium(np.where(eligible, market.value * ctr, 0.0), total)

    # the offline answer itself must be an equilibrium: no overspend, no one held back for free
    assert np.all(spend <= total * 1.05 + 0.1)
    assert np.average(spend / np.maximum(total, 1e-9) > 0.95, weights=budgets) > 0.95

    # weighted by budget: tiny advs win a few auctions a day, their mu is mostly noise
    error = np.abs(np.log(online_mu / np.maximum(mu, MIN_MU)))
    assert np.average(error, weights=budgets) == pytest.approx(0, abs=0.03)
