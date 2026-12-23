import numpy as np
import pytest

from algorithms.market import generate_market
from analytics.srm import SRM_ALPHA, count_units, srm_pvalue
from engine.router import Assignment, assign
from engine.traffic import generate_arrivals


def run_design(cfg, design, seed):
    run_cfg = {**cfg, "experiment": {**cfg["experiment"], "design": design}}
    rng = np.random.default_rng(seed)
    market = generate_market(run_cfg, rng)
    arrivals = generate_arrivals(run_cfg, rng)
    assignment = assign(run_cfg, arrivals, market, rng)
    return assignment, arrivals, market


def test_switchback_window_count_avoids_auction_srm_alarms(cfg):
    window_sec = cfg["experiment"]["switchback_window_sec"]
    window_alarms = 0
    auction_alarms = 0

    for seed in range(200):
        assignment, arrivals, market = run_design(cfg, "switchback", seed)
        nt, nc = count_units("switchback", assignment, arrivals, market, window_sec=window_sec)
        if srm_pvalue(nt, nc) < SRM_ALPHA:
            window_alarms += 1

        arm = assignment.auction_arm
        if srm_pvalue(int((arm == 1).sum()), int((arm == 0).sum())) < SRM_ALPHA:
            auction_alarms += 1

    assert window_alarms == 0
    assert auction_alarms > 40


@pytest.mark.parametrize("design", ["naive_user", "budget_split", "cluster"])
def test_other_designs_have_no_srm_alarms(cfg, design):
    alarms = 0
    for seed in range(50):
        assignment, arrivals, market = run_design(cfg, design, seed)
        nt, nc = count_units(design, assignment, arrivals, market)
        if srm_pvalue(nt, nc) < SRM_ALPHA:
            alarms += 1
    assert alarms == 0


def test_broken_user_split_triggers_alarm():
    assert srm_pvalue(1200, 800) < SRM_ALPHA


def test_cluster_counts_present_segments_only():
    class MarketStub:
        adv_segment = np.array([0, 0, 2, 7], dtype=np.int16)

    assignment = Assignment(None, adv_arm=np.array([1, 1, 0, 1], dtype=np.int8))
    arrivals = (np.array([], dtype=np.int16), np.array([], dtype=np.int32), np.array([], np.int32))
    assert count_units("cluster", assignment, arrivals, MarketStub()) == (2, 1)


def test_count_units_rejects_bad_inputs(cfg):
    assignment, arrivals, market = run_design(cfg, "switchback", seed=0)
    with pytest.raises(ValueError, match="window_sec"):
        count_units("switchback", assignment, arrivals, market)
    with pytest.raises(ValueError, match="unknown design"):
        count_units("bogus", assignment, arrivals, market)
