import numpy as np
import pytest

from scripts import money as m
from scripts import split_cost as sc
from scripts.aa_test import make_aa_cfg


def row(seed, truth, low, gap):
    test = {"lift": truth, "low": low, "high": 0.2, "gap": gap}
    return {"seed": seed, "truth": truth, **dict.fromkeys(m.TESTS, test)}


def test_a_test_earns_its_gap_then_the_true_lift_if_it_launches():
    rows = [row(0, 0.04, 0.02, 0.01), row(1, 0.04, -0.02, 0.01)]
    got = m.money(rows, "budget_split", 28)
    assert got == pytest.approx([(14 * 0.01 + 14 * 0.04) / 28, 14 * 0.01 / 28])
    assert m.money(rows, "ship_all", 28) == pytest.approx([0.04, 0.04])


def test_break_even_share():
    # loses 1 point on good changes, saves 3 on bad ones
    assert m.break_even(-0.01, 0.03) == pytest.approx(0.25)
    assert m.break_even(0.01, 0.03) == 0.0
    assert m.break_even(-0.01, -0.01) == 1.0


def test_score_counts_good_and_bad_changes():
    rows = [row(s, truth, truth - 0.005, 0.0) for s in range(4) for truth in (0.03, -0.03, 0.0)]
    result = m.score(rows)
    assert (result["good"], result["bad"]) == (4, 4)
    assert len(result["table"]) == len(m.HORIZONS) * (len(m.TESTS) + 1)
    t = result["table"][0]
    assert t["good_diff"] < 0 < t["bad_diff"]
    assert 0 < t["break_even"] < 1


def test_the_winner_is_picked_and_scored_on_different_markets():
    # the change is good on markets 0 and 1 and bad on 2 and 3, and tests never launch
    rows = [row(s, 0.04 if s < 2 else -0.04, -1.0, -0.001) for s in range(4)]
    first = m.held_out(rows)[0]
    assert (first["picked"], first["money"]) == ("ship_all", pytest.approx(-0.04))
    assert first["best_on_check"] in m.TESTS


def test_each_case_is_compared_on_its_own():
    # Budget-Split earns more in 1 budget and less in the other, and the pooled mean hides it
    rows = []
    for seed in range(4):
        for budget, gain in (("1.0", 0.02), ("2.0", -0.02)):
            r = row(seed, 0.0, -1.0, 0.0) | {"budget": budget}
            r["budget_split"] = r["budget_split"] | {"gap": gain}
            rows.append(r)
    cases = {(c["value"], c["horizon"]): c["diff"] for c in m.by_case(rows)}
    assert cases[("1.0", 28)] == pytest.approx(0.01)
    assert cases[("2.0", 28)] == pytest.approx(-0.01)


def test_chart_is_drawn(tmp_path):
    rows = [row(s, truth, truth - 0.005, 0.001) for s in range(3) for truth in (0.03, -0.03)]
    m.draw(tmp_path / "money.png", m.score(rows), "Test")
    assert (tmp_path / "money.png").stat().st_size > 10_000


def tiny_cfg():
    cfg = make_aa_cfg()
    return {
        **cfg,
        "market": {**cfg["market"], "num_users": 400, "num_advertisers": 24,
                   "latent_dim": 4, "num_segments": 6},
        "traffic": {"auctions_per_day": 1500, "pre_days": 2, "experiment_days": 3},
    }


def test_split_costs_nothing_when_no_budget_ever_runs_out():
    # 2 identical arms and money that never binds: every auction ends the same way
    assert sc.split_gap(tiny_cfg(), "1000", 0) == pytest.approx(0.0, abs=1e-12)


def test_market_grows_as_a_whole():
    cfg = sc.market_of(tiny_cfg(), 6000)
    assert (cfg["traffic"]["auctions_per_day"], cfg["market"]["num_users"]) == (6000, 1600)


def test_summary_groups_by_traffic_and_ratio():
    table = sc.summarize({"100|1.0|0": -0.01, "100|1.0|1": -0.03, "400|1.0|0": -0.005})
    assert [(t["per_day"], t["seeds"]) for t in table] == [(100, 2), (400, 1)]
    assert np.isclose(table[0]["gap"], -0.02)
    assert table[1]["half_width"] is None
