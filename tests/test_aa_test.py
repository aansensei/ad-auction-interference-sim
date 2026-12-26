import copy
import json
import math

import numpy as np
import pytest

import scripts.aa_test as aa
from algorithms.market import generate_market
from analytics.estimators import estimate, ratio_estimate
from analytics.inference import interval, ship
from analytics.report import wilson
from engine.router import assign
from engine.runner import BUDGETS, DEFAULT_CFG, make_config
from engine.simulator import run_experiment
from engine.traffic import generate_arrivals
from engine.writer import MetricsWriter


def small_cfg():
    return {
        "experiment": {"switchback_window_sec": 14400},
        "market": {
            "num_users": 2000,
            "num_advertisers": 50,
            "latent_dim": 8,
            "num_segments": 6,
            "leak": 0.1,
            "lift_low": 0.0,
            "lift_high": 0.0,
        },
        "traffic": {"auctions_per_day": 10_000, "pre_days": 2, "experiment_days": 3},
        "auction": {
            "mechanism": "first_price",
            "reserve_price": 0.0,
            "pacing": "pid",
            "budget_noise": 0.0,
        },
    }


def save_metrics(path, out):
    writer = MetricsWriter(path)
    writer.add(out)
    writer.close()


def test_shortcut_matches_full_runs():
    cfg = small_cfg()
    base = run_experiment(make_config(cfg, "global_control", "0.4", 7))
    unlimited = run_experiment(make_config(cfg, "global_control", "unlimited", 7))
    assert base["revenue"].sum() < unlimited["revenue"].sum()

    for design in ("naive_user", "switchback_4h", "cluster", "global_treatment"):
        other = run_experiment(make_config(cfg, design, "0.4", 7))
        assert np.array_equal(other["revenue"], base["revenue"]), design
        assert np.array_equal(other["adv_id"], base["adv_id"]), design


def test_draw_zero_matches_real_run(tmp_path):
    cfg = small_cfg()
    seed = 5
    budget = "0.4"
    gc_cfg = make_config(cfg, "global_control", budget, seed)
    out = run_experiment(gc_cfg)

    streams = np.random.SeedSequence(seed).spawn(5)
    market = generate_market(gc_cfg, np.random.default_rng(streams[0]))
    arrivals = generate_arrivals(gc_cfg, np.random.default_rng(streams[1]))
    shared = aa.score_shared(out, cfg, budget, seed, market, arrivals, n_draws=3)

    for design in aa.SHARED_DESIGNS:
        real_out = run_experiment(make_config(cfg, design, budget, seed))
        path = tmp_path / f"{design}.parquet"
        save_metrics(path, real_out)
        est = estimate(path, design)
        low, high = interval(est)
        draw0 = shared[design][0]

        assert math.isclose(draw0["log_lift"], est.log_lift, abs_tol=1e-12, rel_tol=0), design
        assert math.isclose(draw0["lift"], est.lift, abs_tol=1e-12, rel_tol=0), design
        assert math.isclose(draw0["se"], est.se, abs_tol=1e-12, rel_tol=0), design
        assert math.isclose(draw0["low"], low, abs_tol=1e-12, rel_tol=0), design
        assert math.isclose(draw0["high"], high, abs_tol=1e-12, rel_tol=0), design
        assert draw0["ship"] == ship(est), design
        # each draw needs its own labels
        assert len({r["log_lift"] for r in shared[design]}) == 3, design


def test_sum_by_unit_drops_empty_units():
    unit = np.array([0, 2, 0, 2])
    arm = np.array([0, 0, 1, 1])
    y, n = aa.sum_by_unit(unit, arm, np.array([1.0, 2.0, 3.0, 4.0]), 4)
    assert y.tolist() == [[1.0, 2.0], [3.0, 4.0]]
    assert n.tolist() == [[1, 1], [1, 1]]


def test_cluster_keeps_segment_seen_only_before(tmp_path):
    cfg = small_cfg()
    run_cfg = make_config(cfg, "cluster", "0.4", 5)
    out = run_experiment(run_cfg)
    # segment 0 wins nothing once the test starts
    gone = (out["adv_segment"] == 0) & (out["day"] >= 0)
    assert gone.any()
    out["adv_segment"] = np.where(gone, -1, out["adv_segment"])
    path = tmp_path / "cluster.parquet"
    save_metrics(path, out)
    est = estimate(path, "cluster")

    streams = np.random.SeedSequence(5).spawn(5)
    market = generate_market(run_cfg, np.random.default_rng(streams[0]))
    arrivals = generate_arrivals(run_cfg, np.random.default_rng(streams[1]))
    labels = assign(run_cfg, arrivals, market, np.random.default_rng(streams[2]))
    mine = aa.score_cluster(out, market, labels, 6)
    assert mine.df == est.df
    assert math.isclose(mine.log_lift, est.log_lift, abs_tol=1e-12, rel_tol=0)
    assert math.isclose(mine.se, est.se, abs_tol=1e-12, rel_tol=0)


def test_holds_zero_needs_both_ends():
    y = np.array([[100.0, 101.0, 99.0, 100.0], [100.0, 99.0, 101.0, 100.0]])
    n = np.full((2, 4), 10)
    big = np.array([[1.0], [1.5]])
    assert aa.pack_draw(ratio_estimate(y, n))["holds_zero"]
    up = aa.pack_draw(ratio_estimate(y * big, n))
    down = aa.pack_draw(ratio_estimate(y * big[::-1], n))
    assert not up["holds_zero"] and up["ship"]
    assert not down["holds_zero"] and not down["ship"]


def test_budget_split_changes_auctions_and_runs_alone(tmp_path):
    cfg = small_cfg()
    seed = 3
    budget = "0.4"
    gc_out = run_experiment(make_config(cfg, "global_control", budget, seed))
    bs_out = run_experiment(make_config(cfg, "budget_split", budget, seed))
    assert not (
        np.array_equal(bs_out["revenue"], gc_out["revenue"])
        and np.array_equal(bs_out["adv_id"], gc_out["adv_id"])
    )

    real_path = tmp_path / "real_bs.parquet"
    save_metrics(real_path, bs_out)
    est = estimate(real_path, "budget_split")

    result, cached = aa.run_job(cfg, budget, seed, tmp_path / "cache", n_draws=2)
    assert not cached
    bs_draw = result["designs"]["budget_split"][0]
    assert math.isclose(bs_draw["log_lift"], est.log_lift, abs_tol=1e-12, rel_tol=0)
    assert math.isclose(bs_draw["se"], est.se, abs_tol=1e-12, rel_tol=0)
    assert not list((tmp_path / "cache").glob("*.parquet"))


def test_nonzero_lift_changes_auctions():
    cfg = small_cfg()
    cfg["market"]["lift_low"] = -0.10
    cfg["market"]["lift_high"] = 0.20
    gc_out = run_experiment(make_config(cfg, "global_control", "0.4", 7))
    naive_out = run_experiment(make_config(cfg, "naive_user", "0.4", 7))
    assert not (
        np.array_equal(naive_out["revenue"], gc_out["revenue"])
        and np.array_equal(naive_out["adv_id"], gc_out["adv_id"])
    )


def test_default_cfg_unchanged():
    before = copy.deepcopy(DEFAULT_CFG)
    aa_cfg = aa.make_aa_cfg()
    assert aa_cfg["market"]["lift_low"] == 0.0
    assert aa_cfg["market"]["lift_high"] == 0.0
    assert DEFAULT_CFG == before
    assert DEFAULT_CFG["market"]["lift_low"] == -0.10
    assert DEFAULT_CFG["market"]["lift_high"] == 0.20


def test_summarize_design_by_hand():
    def row(log_lift, se, holds_zero, did_ship):
        return {
            "log_lift": log_lift,
            "lift": math.exp(log_lift) - 1.0,
            "se": se,
            "holds_zero": holds_zero,
            "ship": did_ship,
        }

    # market means differ even though each market has 2 draws
    rows = [
        [row(0.01, 0.02, True, False), row(0.01, 0.02, True, False)],
        [row(0.03, 0.06, False, True), row(0.03, 0.02, True, False)],
        [row(-0.01, 0.02, True, False), row(-0.01, 0.02, True, False)],
        [row(-0.05, 0.02, False, False), row(-0.05, 0.02, False, False)],
    ]
    s = aa.summarize_design(rows)

    lifts = np.array([[r["lift"] for r in m] for m in rows])
    logs = np.array([[r["log_lift"] for r in m] for m in rows])
    market_lifts = lifts.mean(axis=1)
    market_holds = np.array([1.0, 0.5, 1.0, 0.0])

    assert s["markets"] == 4
    assert s["tests"] == 8
    assert math.isclose(s["mean_lift"], market_lifts.mean(), abs_tol=1e-12)
    # SE divides by sqrt(4 markets), not sqrt(8 tests)
    expected_se = market_lifts.std(ddof=1) / math.sqrt(4)
    assert math.isclose(s["mean_lift_se"], expected_se, abs_tol=1e-12)
    assert s["mean_lift_se"] > lifts.std(ddof=1) / math.sqrt(8)
    assert math.isclose(s["spread"], logs.std(ddof=1), abs_tol=1e-12)
    # root mean square of 7 errors of 0.02 and 1 of 0.06
    rep_se = math.sqrt((7 * 0.02**2 + 0.06**2) / 8)
    assert math.isclose(s["reported_se"], rep_se, abs_tol=1e-12)
    assert math.isclose(s["ratio"], logs.std(ddof=1) / rep_se, abs_tol=1e-12)
    assert s["holds_zero_count"] == 5
    assert math.isclose(s["holds_zero"], 5 / 8, abs_tol=1e-12)
    assert math.isclose(s["holds_zero_se"], market_holds.std(ddof=1) / math.sqrt(4), abs_tol=1e-12)
    assert s["launches"] == 1
    assert math.isclose(s["largest"], np.max(np.abs(lifts)), abs_tol=1e-12)

    all_hold = [[row(0.0, 0.01, True, False), row(0.0, 0.01, True, False)] for _ in range(4)]
    s_same = aa.summarize_design(all_hold)
    assert (s_same["holds_zero_low"], s_same["holds_zero_high"]) == wilson(1.0, 4)

    one_draw = [[row(0.01, 0.02, True, False)], [row(-0.01, 0.02, False, False)]]
    s_one = aa.summarize_design(one_draw)
    assert (s_one["holds_zero_low"], s_one["holds_zero_high"]) == wilson(0.5, 2)


def test_summarize_keeps_budgets_apart():
    def job(budget, seed, lift):
        r = {"log_lift": lift, "lift": lift, "se": 0.01, "holds_zero": True, "ship": False}
        return {"budget": budget, "seed": seed, "designs": {d: [r] for d in aa.ALL_DESIGNS}}

    jobs = [job(b, s, x) for b, x in (("1.0", 0.01), ("0.4", 0.03)) for s in (0, 1)]
    s = aa.summarize(jobs, budgets=("1.0", "0.4"))
    for design in aa.ALL_DESIGNS:
        assert s["1.0"][design]["markets"] == s["0.4"][design]["markets"] == 2
        assert math.isclose(s["1.0"][design]["mean_lift"], 0.01)
        assert math.isclose(s["0.4"][design]["mean_lift"], 0.03)


def test_job_cache_reuse_and_invalidation(tmp_path, monkeypatch):
    cfg = small_cfg()
    first, cached1 = aa.run_job(cfg, "2.0", 1, tmp_path, n_draws=2)
    assert not cached1

    def fail_run(*_args, **_kwargs):
        raise AssertionError("should have used cache")

    monkeypatch.setattr(aa, "run_experiment", fail_run)
    second, cached2 = aa.run_job(cfg, "2.0", 1, tmp_path, n_draws=2)
    assert cached2
    assert second == first

    changed_cfg = copy.deepcopy(cfg)
    changed_cfg["market"]["leak"] = 0.05
    with pytest.raises(AssertionError, match="should have used cache"):
        aa.run_job(changed_cfg, "2.0", 1, tmp_path, n_draws=2)

    with pytest.raises(AssertionError, match="should have used cache"):
        aa.run_job(cfg, "2.0", 1, tmp_path, n_draws=3)


def test_main_runs_tiny_config(tmp_path, monkeypatch, capsys):
    tiny = small_cfg()
    tiny["market"]["num_users"] = 200
    tiny["market"]["num_advertisers"] = 20
    tiny["market"]["num_segments"] = 4
    tiny["traffic"]["auctions_per_day"] = 500
    tiny["traffic"]["pre_days"] = 2
    tiny["traffic"]["experiment_days"] = 2
    monkeypatch.setattr(aa, "make_aa_cfg", lambda: tiny)

    out_path = tmp_path / "numbers.json"
    aa.main(["--seeds", "2", "--workers", "1", "--root", str(tmp_path), "--out", str(out_path)])
    printed = capsys.readouterr().out
    for budget in BUDGETS:
        assert f"budget={budget}" in printed
    for design in aa.ALL_DESIGNS:
        assert design in printed

    saved = json.loads(out_path.read_text(encoding="utf-8"))
    assert saved["config"] == tiny
    assert saved["n_draws"] == aa.N_DRAWS
    for budget in BUDGETS:
        assert set(saved["summary"][budget]) == set(aa.ALL_DESIGNS)
        assert saved["summary"][budget]["naive_user"]["tests"] == 2 * aa.N_DRAWS
        assert saved["summary"][budget]["budget_split"]["tests"] == 2
