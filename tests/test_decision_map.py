import json

import numpy as np
import pytest

from algorithms.market import generate_market
from engine.runner import DEFAULT_CFG
from scripts import decision_map as dm


def small_cfg():
    return {
        **DEFAULT_CFG,
        "market": {**DEFAULT_CFG["market"], "num_users": 400, "num_advertisers": 24,
                   "latent_dim": 4, "num_segments": 6},
        "traffic": {"auctions_per_day": 1500, "pre_days": 2, "experiment_days": 3},
    }


def test_small_advertisers_gain_and_big_ones_lose():
    cfg = small_cfg()
    mixed = generate_market(cfg, np.random.default_rng(3))
    sorted_up = generate_market(dm.with_change(cfg, "small_up", 0.0), np.random.default_rng(3))
    # the same lifts and the same market, only handed out by size
    assert np.array_equal(np.sort(mixed.lift), np.sort(sorted_up.lift))
    assert np.array_equal(mixed.value, sorted_up.value)
    by_size = sorted_up.lift[np.argsort(sorted_up.value)]
    assert np.all(np.diff(by_size) <= 0)


def test_unknown_order_is_an_error():
    cfg = small_cfg()
    cfg["market"]["lift_order"] = "big_up"
    with pytest.raises(ValueError, match="lift_order"):
        generate_market(cfg, np.random.default_rng(3))


def test_even_change_gives_everyone_the_same_lift():
    cfg = dm.with_change(small_cfg(), "even", 0.5)
    assert np.allclose(generate_market(cfg, np.random.default_rng(3)).lift, 0.05)
    assert cfg["auction"]["budget_noise"] == 0.5


def test_seed_is_saved_and_reused(tmp_path, monkeypatch):
    cfg = small_cfg()
    rows = dm.run_seed(cfg, 0, tmp_path)
    assert len(rows) == len(dm.WALLETS) * len(dm.BUDGETS) * len(dm.CHANGES)
    assert {r["change"] for r in rows} == set(dm.CHANGES)
    assert all(np.isfinite(r[design]["gap"]) for r in rows for design in dm.TESTS)

    monkeypatch.setattr(dm, "run_case", lambda *a: pytest.fail("ran again"))
    assert dm.run_seed(cfg, 0, tmp_path) == json.loads(json.dumps(rows))


def row(truth, low, **kw):
    test = {"lift": truth + 0.01, "low": low, "high": 0.2}
    return {"wallets": "exact", "change": "even", "budget": "1.0", "seed": 0, "truth": truth,
            **dict.fromkeys(dm.TESTS, test), **kw}


def test_two_kinds_of_mistake_are_counted_apart():
    # wrong launch, right launch, missed launch, right no
    rows = [row(-0.02, 0.01), row(0.03, 0.01), row(0.03, -0.01), row(0.0, -0.01)]
    table = dm.summarize(rows)
    assert len(table) == len(dm.TESTS)
    t = table[0]
    assert (t["wrong_launch"], t["missed_launch"], t["should_ship"]) == (1, 1, 2)
    assert t["bias"] == pytest.approx(0.01)
    assert t["wrong_low"] < 0.5 < t["wrong_high"]


def test_map_is_drawn_for_the_changes_that_were_run(tmp_path):
    rows = [row(0.02, 0.01, budget=b) for b in dm.BUDGET_NAMES]
    dm.draw_map(tmp_path / "map.png", dm.summarize(rows), "exact", "Test")
    assert (tmp_path / "map.png").stat().st_size > 10_000
