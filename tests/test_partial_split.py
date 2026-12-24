import json

import numpy as np
import pytest

from analytics.estimators import estimate
from analytics.ground_truth import true_lift
from analytics.inference import SHIP_THRESHOLD
from analytics.read import metrics_path
from engine import simulator
from scripts import model_experiment, partial_split


class FixedModel:
    def __init__(self, values):
        self.values = np.asarray(values, dtype=np.float64)

    def predict(self, user_ids, adv_ids):
        return self.values[adv_ids]


@pytest.fixture
def tiny_cfg(monkeypatch):
    cfg = {
        **partial_split.PARTIAL_CFG,
        "market": {
            **partial_split.PARTIAL_CFG["market"],
            "num_users": 80,
            "num_advertisers": 120,
            "latent_dim": 2,
            "num_segments": 10,
        },
        "traffic": {"auctions_per_day": 1_000, "pre_days": 2, "experiment_days": 2},
    }
    monkeypatch.setattr(partial_split, "PARTIAL_CFG", cfg)
    monkeypatch.setattr(model_experiment, "LOG_PER_DAY", 1_000)
    return cfg


def fixed_pair(cfg):
    n_advs = cfg["market"]["num_advertisers"]
    control = FixedModel(np.full(n_advs, 0.05))
    treatment = FixedModel(np.linspace(0.03, 0.09, n_advs))
    return control, treatment


def test_computed_budgets_match_simulator(tiny_cfg, monkeypatch):
    cfg = model_experiment.make_run_cfg(tiny_cfg, "budget_split", 2, 0.7)
    models = fixed_pair(cfg)
    recorded = []
    real_calibrate = simulator.calibrate_budgets

    def spy(*args, **kwargs):
        result = real_calibrate(*args, **kwargs)
        recorded.append(result)
        return result

    monkeypatch.setattr(simulator, "calibrate_budgets", spy)
    simulator.run_experiment(cfg, fit_models=lambda _c, _m: models)
    market, arrivals = partial_split.seed_inputs(cfg)
    got = partial_split.compute_budgets(cfg, market, arrivals, models)
    assert len(recorded) == 1
    np.testing.assert_array_equal(got, recorded[0])


def test_none_and_all_match_simulator_split_settings(tiny_cfg, tmp_path):
    models = fixed_pair(tiny_cfg)

    def fit_fn(_cfg, _market):
        return models

    none_out, _ = partial_split.run_one_split(
        tiny_cfg, "none", [], 1, 1.0, tmp_path, fit_fn
    )
    cfg_none = model_experiment.make_run_cfg(tiny_cfg, "budget_split", 1, 1.0)
    cfg_none["experiment"]["split_advs"] = []
    ref_none = simulator.run_experiment(cfg_none, fit_models=fit_fn)
    for k in ref_none:
        np.testing.assert_array_equal(none_out[k], ref_none[k])

    all_out, _ = partial_split.run_one_split(
        tiny_cfg, "all", None, 1, 1.0, tmp_path, fit_fn
    )
    cfg_all = model_experiment.make_run_cfg(tiny_cfg, "budget_split", 1, 1.0)
    assert "split_advs" not in cfg_all["experiment"]
    ref_all = simulator.run_experiment(cfg_all, fit_models=fit_fn)
    for k in ref_all:
        np.testing.assert_array_equal(all_out[k], ref_all[k])


def test_runs_out_ignores_test_days():
    budgets = np.array([10.0, 10.0, 0.0])
    base = {
        "day": np.array([-1, -1, 0, 0]),
        "adv_id": np.array([0, 1, 0, 1]),
        "revenue": np.array([9.5, 5.0, 0.0, 15.0]),
    }
    changed = {
        "day": np.array([-1, -1, 0, 0]),
        "adv_id": np.array([0, 1, 0, 1]),
        "revenue": np.array([9.5, 5.0, 20.0, 0.0]),
    }
    assert partial_split.pre_runs_out(base, budgets) == [0]
    assert partial_split.pre_runs_out(changed, budgets) == [0]


def test_parts_match_hand_values_and_add_up_to_lift(tiny_cfg, tmp_path):
    old_out = {
        "day": np.array([0, 0, 0, 0]),
        "arm": np.array([0, 0, 0, 0]),
        "adv_id": np.array([0, 1, 1, -1]),
        "revenue": np.array([2.0, 3.0, 5.0, 0.0]),
    }
    new_out = {
        "day": np.array([0, 0, 0, 0]),
        "arm": np.array([1, 1, 1, 1]),
        "adv_id": np.array([0, 0, 1, -1]),
        "revenue": np.array([4.0, 2.0, 6.0, 0.0]),
    }
    part_g, part_r = partial_split.lift_parts(old_out, new_out, [0], 2)
    assert part_g == pytest.approx(0.4)
    assert part_r == pytest.approx(-0.2)
    assert part_g + part_r == pytest.approx(0.2)

    combined = {k: np.concatenate([old_out[k], new_out[k]]) for k in old_out}
    comb_g, comb_r = partial_split.lift_parts(combined, combined, [0], 2)
    assert comb_g == pytest.approx(0.4)
    assert comb_r == pytest.approx(-0.2)

    models = fixed_pair(tiny_cfg)

    def fit_fn(_cfg, _market):
        return models

    cfg = model_experiment.make_run_cfg(tiny_cfg, "budget_split", 0, 1.0)
    market, arrivals = partial_split.seed_inputs(cfg)
    budgets = partial_split.compute_budgets(cfg, market, arrivals, models)
    gc_cfg = model_experiment.make_run_cfg(tiny_cfg, "global_control", 0, 1.0)
    gt_cfg = model_experiment.make_run_cfg(tiny_cfg, "global_treatment", 0, 1.0)
    gc_out = simulator.run_experiment(gc_cfg, fit_models=fit_fn)
    gt_out = simulator.run_experiment(gt_cfg, fit_models=fit_fn)
    gc_path = metrics_path(tmp_path, "global_control", 1.0, 0)
    gt_path = metrics_path(tmp_path, "global_treatment", 1.0, 0)
    model_experiment.save_metrics(gc_path, gc_out)
    model_experiment.save_metrics(gt_path, gt_out)
    truth = true_lift(gt_path, gc_path)

    top_25 = partial_split.choose_splits(budgets, gc_out, 0)["top_25"]
    tg, tr = partial_split.lift_parts(gc_out, gt_out, top_25, len(budgets))
    assert tg + tr == pytest.approx(truth)

    out, path = partial_split.run_one_split(
        tiny_cfg, "top_25", top_25, 0, 1.0, tmp_path, fit_fn
    )
    lift = estimate(path, "budget_split").lift
    mg, mr = partial_split.lift_parts(out, out, top_25, len(budgets))
    assert mg + mr == pytest.approx(lift)


def test_same_model_gives_zero_true_lift(tiny_cfg, tmp_path, monkeypatch):
    n_advs = tiny_cfg["market"]["num_advertisers"]
    same = FixedModel(np.full(n_advs, 0.05))
    stats = {"reg": 1, "control_loss": 0.2, "treatment_loss": 0.2}
    monkeypatch.setattr(partial_split, "fit_with_stats", lambda _c, _m: ((same, same), stats))

    result = partial_split.run_seed(0, (1.0,), tmp_path, tiny_cfg)
    assert result["budgets"]["1.0"]["truth"] == 0.0
    assert set(result["budgets"]["1.0"]["rules"]) == set(partial_split.RULES)


def test_split_sets_are_nested(tiny_cfg):
    cfg = model_experiment.make_run_cfg(tiny_cfg, "global_control", 3, 1.0)
    market, arrivals = partial_split.seed_inputs(cfg)
    models = fixed_pair(cfg)
    budgets = partial_split.compute_budgets(cfg, market, arrivals, models)
    gc_out = simulator.run_experiment(cfg, fit_models=lambda _c, _m: models)
    splits = partial_split.choose_splits(budgets, gc_out, 3)

    assert len(splits["top_25"]) == 25
    assert len(splits["top_50"]) == 50
    assert len(splits["random_25"]) == 25
    assert len(splits["random_100"]) == 100
    assert set(splits["top_25"]).issubset(splits["top_50"])
    assert set(splits["random_25"]).issubset(splits["random_100"])
    other_advs = np.setdiff1d(np.arange(len(budgets)), splits["top_25"])
    assert budgets[splits["top_25"]].min() >= budgets[other_advs].max()
    assert partial_split.choose_splits(budgets, gc_out, 4)["random_25"] != splits["random_25"]


def test_cache_reuses_same_config_and_rejects_different_config(tiny_cfg, tmp_path, monkeypatch):
    calls = []
    real_run_seed = partial_split.run_seed

    def spy_run_seed(seed, budgets, root, base_cfg=None):
        calls.append((seed, budgets, base_cfg["auction"]["budget_mix"]))
        return real_run_seed(seed, budgets, root, base_cfg)

    monkeypatch.setattr(partial_split, "run_seed", spy_run_seed)
    cache_cfg = partial_split.make_cache_cfg(tiny_cfg, (1.0,))
    first, cached_first = partial_split.run_or_load_seed(0, (1.0,), tmp_path, tiny_cfg, cache_cfg)
    second, cached_second = partial_split.run_or_load_seed(0, (1.0,), tmp_path, tiny_cfg, cache_cfg)
    assert not cached_first
    assert cached_second
    assert second == first
    assert len(calls) == 1

    other_cfg = {**tiny_cfg, "auction": {**tiny_cfg["auction"], "budget_mix": 0.2}}
    other_cache = partial_split.make_cache_cfg(other_cfg, (1.0,))
    third, cached_third = partial_split.run_or_load_seed(
        0, (1.0,), tmp_path, other_cfg, other_cache
    )
    assert not cached_third
    assert len(calls) == 2
    assert third["budgets"]["1.0"]["truth"] != first["budgets"]["1.0"]["truth"]


def test_main_prints_every_rule_and_writes_json(tiny_cfg, tmp_path, capsys):
    root = tmp_path / "runs"
    out_file = tmp_path / "numbers.json"
    args = [
        "--seeds",
        "0",
        "--budgets",
        "1.0",
        "--root",
        str(root),
        "--out",
        str(out_file),
        "--workers",
        "1",
    ]
    partial_split.main(args)
    stdout = capsys.readouterr().out
    assert "seed=0 done (1/1)" in stdout
    assert "overflow" in stdout
    assert "none above same_model max" in stdout
    for name in partial_split.RULES:
        assert any(line.startswith(name) for line in stdout.splitlines())

    saved = json.loads(out_file.read_text(encoding="utf-8"))
    assert saved["config"] == tiny_cfg
    assert len(saved["results"]) == 1
    assert set(saved["results"][0]["budgets"]["1.0"]["rules"]) == set(partial_split.RULES)
    for name in partial_split.RULES:
        assert metrics_path(root, f"split_{name}", 1.0, 0).exists()


def test_overflow_clips_each_advertiser_before_summing():
    out = {
        "day": np.array([0, 0, 0, 0]),
        "arm": np.array([0, 0, 1, 1]),
        "adv_id": np.array([0, 1, 0, 1]),
        "revenue": np.array([2.0, 2.0, 8.0, 2.0]),
    }
    budgets = np.array([10.0, 10.0])
    old_ov, new_ov = partial_split.compute_overflow(out, budgets, control_rev_per_day=1.0)
    assert old_ov == pytest.approx(0.0)
    assert new_ov == pytest.approx(6.0)

    old_scaled, new_scaled = partial_split.compute_overflow(out, budgets, control_rev_per_day=20.0)
    assert old_scaled == pytest.approx(0.0)
    assert new_scaled == pytest.approx(0.3)


def test_overflow_uses_average_test_day():
    # day -1 is before the test, its spend must not count
    out = {
        "day": np.array([-1, -1, 0, 0, 1, 1]),
        "arm": np.array([0, 1, 0, 1, 0, 1]),
        "adv_id": np.array([0, 0, 0, 0, 0, 0]),
        "revenue": np.array([50.0, 90.0, 2.0, 6.0, 4.0, 10.0]),
    }
    old, new = partial_split.compute_overflow(out, np.array([10.0]), control_rev_per_day=2.0)
    assert old == 0.0
    # 8 a day in half of the traffic is 16 for all of it, 6 above the wallet
    assert new == pytest.approx(3.0)


def test_saved_numbers_match_the_runs(tiny_cfg, tmp_path, monkeypatch):
    models = fixed_pair(tiny_cfg)
    stats = {"reg": 1, "control_loss": 0.2, "treatment_loss": 0.2}
    monkeypatch.setattr(partial_split, "fit_with_stats", lambda _c, _m: (models, stats))
    got = partial_split.run_seed(0, (0.5,), tmp_path, tiny_cfg)["budgets"]["0.5"]

    cfg = model_experiment.make_run_cfg(tiny_cfg, "global_control", 0, 0.5)
    budgets = partial_split.compute_budgets(cfg, *partial_split.seed_inputs(cfg), models)
    control = simulator.run_experiment(cfg, fit_models=lambda _c, _m: models)
    per_day = control["revenue"][control["day"] >= 0].sum() / 2

    def none_overflow(pair):
        out, _ = partial_split.run_one_split(
            tiny_cfg, "again", [], 0, 0.5, tmp_path, lambda _c, _m: pair
        )
        return partial_split.compute_overflow(out, budgets, per_day)

    none, same = got["rules"]["none"], got["same_model"]
    assert (none["overflow_old"], none["overflow_new"]) == none_overflow(models)
    assert (same["overflow_old"], same["overflow_new"]) == none_overflow((models[0], models[0]))
    assert none["overflow_new"] > 0

    top_10 = np.sort(budgets)[-10:].sum() / budgets.sum()
    assert got["rules"]["top_10"]["money_share"] == pytest.approx(top_10)
    for row in got["rules"].values():
        assert row["ship"] == (row["low"] > SHIP_THRESHOLD)
        assert row["right"] == (row["ship"] == (got["truth"] > SHIP_THRESHOLD))


def test_table_counts_worse_markets_and_flags(capsys):
    def market(seed, top_10_lift, overflow_new, same):
        row = {
            "n_split": 0,
            "money_share": 0.0,
            "lift": 0.12,
            "right": True,
            "part_group": 0.0,
            "part_rest": 0.0,
            "true_part_group": 0.0,
            "true_part_rest": 0.0,
            "overflow_old": 0.0,
            "overflow_new": overflow_new,
        }
        rules = {name: dict(row) for name in partial_split.RULES}
        rules["top_10"]["lift"] = top_10_lift
        same_model = {"overflow_old": 0.0, "overflow_new": same}
        result = {"truth": 0.10, "same_model": same_model, "rules": rules}
        return {"seed": seed, "budgets": {"1.0": result}}

    # none is off by 2 points: top_10 is further off in 2 of 3 markets, once from below
    markets = [
        market(0, 0.20, 0.09, 0.01),
        market(1, 0.05, 0.04, 0.05),
        market(2, 0.11, 0.08, 0.02),
    ]
    partial_split.print_budget_table(markets, 1.0)
    lines = capsys.readouterr().out.splitlines()
    top_10 = next(line for line in lines if line.startswith("top_10"))
    assert top_10.split()[-1] == "2/3"
    # the bar is the largest same_model value of all markets, so market 1 stays under it
    assert lines[-1].endswith("max (5.00%): 2/3")
