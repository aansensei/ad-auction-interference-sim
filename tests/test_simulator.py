import copy

import numpy as np
import pytest

from algorithms.market import Market
from analytics.ground_truth import true_lift
from engine import simulator
from engine.router import Assignment
from engine.simulator import MemoryWriter, run_experiment, simulate
from engine.traffic import generate_arrivals
from engine.writer import MetricsWriter

DESIGNS = [
    "global_control",
    "global_treatment",
    "naive_user",
    "cluster",
    "switchback",
    "budget_split",
]


@pytest.fixture
def sim_cfg(cfg):
    cfg = copy.deepcopy(cfg)
    cfg["traffic"] = {"auctions_per_day": 3_000, "pre_days": 1, "experiment_days": 2}
    cfg["auction"] = {"mechanism": "first_price", "reserve_price": 0.0, "pacing": "none"}
    return cfg


def with_design(cfg, design):
    return {**cfg, "experiment": {**cfg["experiment"], "design": design}}


def tiny_market(user_segment, adv_segment, value, lift):
    # zero embeddings: every CTR is exactly BASE_CTR = 0.05 before the lift
    return Market(
        U=np.zeros((len(user_segment), 2)),
        V=np.zeros((len(adv_segment), 2)),
        user_segment=np.array(user_segment),
        adv_segment=np.array(adv_segment),
        value=np.array(value, dtype=float),
        lift=np.array(lift, dtype=float),
    )


def run_tiny(market, users, days, assignment, leak=0.0, reserve=0.0):
    cfg = {"market": {"leak": leak}, "auction": {"reserve_price": reserve}}
    arrivals = (np.array(days), np.zeros(len(users), dtype=np.int32), np.array(users))
    writer = MemoryWriter()
    simulate(cfg, market, arrivals, assignment, None, np.random.default_rng(0), writer)
    return writer.columns()


def test_only_advs_in_the_user_segment_bid_without_leak():
    # adv 0 has the highest value but is in another segment
    market = tiny_market([1], [0, 1, 1], [9.0, 2.0, 4.0], [0, 0, 0])
    out = run_tiny(market, [0], [0], Assignment(np.array([0])))
    assert out["adv_segment"][0] == 1
    assert out["revenue"][0] == pytest.approx(4.0 * 0.05)


def test_leak_lets_other_segments_bid():
    market = tiny_market([1], [0, 1, 1], [9.0, 2.0, 4.0], [0, 0, 0])
    out = run_tiny(market, [0], [0], Assignment(np.array([0])), leak=1.0)
    assert out["adv_segment"][0] == 0
    assert out["revenue"][0] == pytest.approx(9.0 * 0.05)


def test_no_eligible_adv_means_no_winner_and_no_free_ad():
    market = tiny_market([1], [0, 0], [9.0, 2.0], [0, 0])
    out = run_tiny(market, [0], [0], Assignment(np.array([1])))
    assert out["adv_segment"][0] == -1
    assert out["revenue"][0] == 0
    assert out["clicks"][0] == 0
    assert out["arm"][0] == 1


def test_all_bids_below_reserve_means_no_winner():
    market = tiny_market([0], [0], [2.0], [0])
    out = run_tiny(market, [0], [0], Assignment(np.array([0])), reserve=0.11)
    assert out["adv_segment"][0] == -1
    assert out["revenue"][0] == 0


def test_treatment_changes_bids_only_from_day_0():
    market = tiny_market([0], [0], [1.0], [0.2])
    out = run_tiny(market, [0, 0, 0], [-1, 0, 0], Assignment(np.array([1, 1, 0])))
    np.testing.assert_allclose(out["revenue"], [0.05, 0.06, 0.05])


def test_cluster_treats_the_adv_and_records_the_arm_of_the_winner():
    # adv 1 is treated: its lift takes the win from adv 0, but only from day 0
    market = tiny_market([0], [0, 0], [1.1, 1.0], [0.0, 0.2])
    assignment = Assignment(None, adv_arm=np.array([0, 1]))
    out = run_tiny(market, [0, 0], [-1, 0], assignment)
    np.testing.assert_array_equal(out["arm"], [0, 1])
    np.testing.assert_allclose(out["revenue"], [0.055, 0.06])


def test_bids_use_pred_ctr_and_clicks_use_true_ctr(monkeypatch):
    # adv 0 looks best but is never clicked, adv 1 is always clicked but never wins
    def fake_ctrs(market, user_ids, adv_ids, arm):
        return np.where(adv_ids == 0, 0.5, 0.1), np.where(adv_ids == 0, 0.0, 1.0)

    monkeypatch.setattr(simulator, "get_ctrs", fake_ctrs)
    market = tiny_market([0], [0, 0], [1.0, 1.0], [0, 0])
    out = run_tiny(market, [0] * 50, [0] * 50, Assignment(np.zeros(50, dtype=np.int8)))
    np.testing.assert_allclose(out["revenue"], 0.5)
    assert out["clicks"].sum() == 0


@pytest.mark.parametrize("design", DESIGNS)
def test_every_design_gives_one_row_per_arrival(sim_cfg, design):
    out = run_experiment(with_design(sim_cfg, design))
    arrivals_rng = np.random.default_rng(np.random.SeedSequence(42).spawn(4)[1])
    n = len(generate_arrivals(sim_cfg, arrivals_rng)[0])
    assert {len(col) for col in out.values()} == {n}
    assert set(np.unique(out["arm"])) <= {0, 1}
    assert out["revenue"].sum() > 0


def test_same_seed_gives_same_results_and_other_seed_does_not(sim_cfg):
    a, b = run_experiment(sim_cfg), run_experiment(sim_cfg)
    for k in a:
        np.testing.assert_array_equal(a[k], b[k])

    other = {**sim_cfg, "experiment": {**sim_cfg["experiment"], "master_seed": 43}}
    assert run_experiment(other)["revenue"].sum() != a["revenue"].sum()


def test_chunk_size_does_not_change_results(sim_cfg, monkeypatch):
    a = run_experiment(sim_cfg)
    monkeypatch.setattr(simulator, "CHUNK_SIZE", 777)
    b = run_experiment(sim_cfg)
    for k in a:
        np.testing.assert_array_equal(a[k], b[k])


@pytest.mark.parametrize("design", DESIGNS)
def test_zero_lift_gives_the_same_market_for_every_design(sim_cfg, design):
    # w/o lift the arm is only a label, so nothing but the arm may differ
    sim_cfg["market"] = {**sim_cfg["market"], "lift_low": 0.0, "lift_high": 0.0}
    base = run_experiment(with_design(sim_cfg, "global_control"))
    out = run_experiment(with_design(sim_cfg, design))
    for k in set(base) - {"arm"}:
        np.testing.assert_array_equal(out[k], base[k])


def test_global_runs_work_with_the_ground_truth_code(sim_cfg, tmp_path):
    paths = {}
    runs = {}
    for design in ("global_treatment", "global_control"):
        runs[design] = run_experiment(with_design(sim_cfg, design))
        paths[design] = tmp_path / design / "metrics.parquet"
        writer = MetricsWriter(paths[design])
        writer.add(runs[design])
        writer.close()

    t, c = runs["global_treatment"], runs["global_control"]
    exp = c["day"] >= 0
    np.testing.assert_array_equal(t["revenue"][~exp], c["revenue"][~exp])
    lift = true_lift(paths["global_treatment"], paths["global_control"])
    assert lift == pytest.approx(t["revenue"][exp].sum() / c["revenue"][exp].sum() - 1)


def test_budgets_and_pacing_are_rejected_until_they_exist(sim_cfg):
    with pytest.raises(NotImplementedError):
        simulate(sim_cfg, None, None, None, np.ones(3), None, None)
    sim_cfg["auction"]["pacing"] = "pid"
    with pytest.raises(NotImplementedError):
        run_experiment(sim_cfg)
