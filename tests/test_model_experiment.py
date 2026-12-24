import copy
import json

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from algorithms.ctr_models import CTRModel, count_log, fit_mean, log_loss
from algorithms.market import Market, generate_market, predict_ctr
from analytics.inference import SHIP_THRESHOLD
from analytics.read import metrics_path
from engine.router import Assignment, assign
from engine.simulator import (
    MemoryWriter,
    calibrate_budgets,
    get_ctrs,
    run_experiment,
    simulate,
)
from engine.traffic import SEC_PER_DAY, generate_arrivals
from engine.writer import MetricsWriter
from scripts import model_experiment
from scripts.click_log import make_click_log
from scripts.ctr_report import REGS, choose_mf, split_log


class FixedModel:
    def __init__(self, values):
        self.values = np.asarray(values, dtype=np.float64)

    def predict(self, user_ids, adv_ids):
        return self.values[adv_ids]


class RaisingModel:
    def predict(self, user_ids, adv_ids):
        raise AssertionError("treatment model should not be called")


def tiny_market(n_users=1, adv_segment=(0, 0), value=(1.0, 1.0), lift=(0.0, 0.2)):
    adv_segment = np.asarray(adv_segment)
    return Market(
        U=np.zeros((n_users, 2)),
        V=np.zeros((len(adv_segment), 2)),
        user_segment=np.zeros(n_users, dtype=np.int16),
        adv_segment=adv_segment.astype(np.int16),
        value=np.asarray(value, dtype=np.float64),
        lift=np.asarray(lift, dtype=np.float64),
    )


def model_cfg(cfg, design="global_control", budget=0.4, pacing="pid"):
    out = copy.deepcopy(cfg)
    out["experiment"]["design"] = design
    out["traffic"] = {"auctions_per_day": 2_000, "pre_days": 1, "experiment_days": 2}
    out["auction"] = {"mechanism": "first_price", "reserve_price": 0.0, "pacing": pacing}
    if budget is not None:
        out["auction"]["budget_ratio"] = budget
    return out


def make_simple_model(n_users, n_advs, offset=0.0):
    rng = np.random.default_rng(7)
    U = np.zeros((n_users, 0), dtype=np.float32)
    V = np.zeros((n_advs, 0), dtype=np.float32)
    adv_logit = (rng.normal(-2.9, 0.3, n_advs) + offset).astype(np.float32)
    return CTRModel(U, V, adv_logit)


def test_get_ctrs_uses_arm_model_and_keeps_true_ctr_fixed():
    market = tiny_market(n_users=2, adv_segment=[0, 0], lift=[0.5, -0.4])
    control = FixedModel([0.02, 0.04])
    treatment = FixedModel([0.09, 0.01])
    users = np.array([0, 1, 0, 1])
    advs = np.array([0, 1, 0, 1])
    arm = np.array([0, 0, 1, 1])

    pred, true = get_ctrs(market, users, advs, arm, models=(control, treatment))
    expected_true = predict_ctr(market, users, advs, 0)
    np.testing.assert_allclose(pred, [0.02, 0.04, 0.09, 0.01])
    np.testing.assert_array_equal(true, expected_true)

    pred_c, true_c = get_ctrs(market, users, advs, 0, models=(control, RaisingModel()))
    np.testing.assert_allclose(pred_c, [0.02, 0.04, 0.02, 0.04])
    np.testing.assert_array_equal(true_c, expected_true)

    pred_t, true_t = get_ctrs(market, users, advs, 1, models=(RaisingModel(), treatment))
    np.testing.assert_allclose(pred_t, [0.09, 0.01, 0.09, 0.01])
    np.testing.assert_array_equal(true_t, expected_true)


@pytest.mark.parametrize("with_models", [False, True])
def test_run_experiment_matches_its_parts(cfg, with_models):
    sim_cfg = model_cfg(cfg, design="naive_user")
    models = fit = None
    if with_models:
        size = sim_cfg["market"]["num_users"], sim_cfg["market"]["num_advertisers"]
        models = make_simple_model(*size), make_simple_model(*size, offset=0.3)

        def fit(_cfg, _market):
            return models

    out = run_experiment(sim_cfg, fit_models=fit)

    seeds = np.random.SeedSequence(sim_cfg["experiment"]["master_seed"]).spawn(5)
    market_rng, traffic_rng, router_rng, auction_rng, budget_rng = map(
        np.random.default_rng, seeds
    )
    market = generate_market(sim_cfg, market_rng)
    arrivals = generate_arrivals(sim_cfg, traffic_rng)
    assignment = assign(sim_cfg, arrivals, market, router_rng)
    budgets = calibrate_budgets(sim_cfg, market, arrivals, budget_rng, models)
    writer = MemoryWriter()
    simulate(sim_cfg, market, arrivals, assignment, budgets, auction_rng, writer, models=models)
    parts = writer.columns()

    assert set(out) == set(parts)
    assert {"true_ctr", "pred_ctr"} <= set(out)
    for k in parts:
        np.testing.assert_array_equal(out[k], parts[k])


def test_same_model_in_both_arms_matches_control_auction_by_auction(cfg):
    n_users = cfg["market"]["num_users"]
    n_advs = cfg["market"]["num_advertisers"]
    same = make_simple_model(n_users, n_advs)

    def fit_same(_cfg, _market):
        return same, same

    base = run_experiment(model_cfg(cfg, "global_control"), fit_models=fit_same)
    for design in ("global_treatment", "naive_user"):
        out = run_experiment(model_cfg(cfg, design), fit_models=fit_same)
        for k in set(base) - {"arm"}:
            np.testing.assert_array_equal(out[k], base[k])
    assert not np.allclose(base["true_ctr"], base["pred_ctr"])


def test_pre_period_never_uses_treatment_model(cfg):
    n_users = cfg["market"]["num_users"]
    n_advs = cfg["market"]["num_advertisers"]
    control = make_simple_model(n_users, n_advs)
    wild = FixedModel(np.full(n_advs, 0.99))

    # raising model proves treatment is not even called before day 0
    market = tiny_market(adv_segment=[0, 0], value=[1.0, 2.0])
    days = np.array([-2, -1])
    ts = np.array([0, SEC_PER_DAY])
    arrivals = (days, ts, np.array([0, 0]))
    pre_cfg = {"market": {"leak": 0.0}, "auction": {"reserve_price": 0.0}}
    w = MemoryWriter()
    simulate(
        pre_cfg,
        market,
        arrivals,
        Assignment(np.array([1, 1], dtype=np.int8)),
        None,
        np.random.default_rng(0),
        w,
        models=(control, RaisingModel()),
    )
    assert len(w.columns()["day"]) == 2

    base = run_experiment(
        model_cfg(cfg, "global_control"), fit_models=lambda _c, _m: (control, control)
    )
    other = run_experiment(
        model_cfg(cfg, "global_treatment"), fit_models=lambda _c, _m: (control, wild)
    )
    pre = base["day"] < 0
    for k in set(base) - {"arm"}:
        np.testing.assert_array_equal(other[k][pre], base[k][pre])


def test_calibration_uses_only_control_model(cfg):
    sim_cfg = model_cfg(cfg, "global_treatment")
    market = generate_market(sim_cfg, np.random.default_rng(0))
    arrivals = generate_arrivals(sim_cfg, np.random.default_rng(1))
    n_users = sim_cfg["market"]["num_users"]
    n_advs = sim_cfg["market"]["num_advertisers"]
    control = make_simple_model(n_users, n_advs)
    wild = FixedModel(np.full(n_advs, 0.99))

    b_raise = calibrate_budgets(
        sim_cfg, market, arrivals, np.random.default_rng(2), models=(control, RaisingModel())
    )
    b_wild = calibrate_budgets(
        sim_cfg, market, arrivals, np.random.default_rng(2), models=(control, wild)
    )
    np.testing.assert_array_equal(b_raise, b_wild)

    # also check with no pre-period, where calibration uses every day
    no_pre = copy.deepcopy(sim_cfg)
    no_pre["traffic"]["pre_days"] = 0
    arrivals_no_pre = generate_arrivals(no_pre, np.random.default_rng(1))
    b_no_pre = calibrate_budgets(
        no_pre, market, arrivals_no_pre, np.random.default_rng(2), models=(control, RaisingModel())
    )
    b_no_pre_wild = calibrate_budgets(
        no_pre, market, arrivals_no_pre, np.random.default_rng(2), models=(control, wild)
    )
    np.testing.assert_array_equal(b_no_pre, b_no_pre_wild)
    assert b_no_pre.sum() > 0


def test_cluster_picks_model_by_advertiser():
    # adv 0 is in control and wins under control, adv 1 is in treatment and wins under treatment
    market = tiny_market(adv_segment=[0, 0], value=[1.0, 1.0], lift=[0.0, 0.0])
    control = FixedModel([0.20, 0.05])
    treatment = FixedModel([0.05, 0.30])
    assignment = Assignment(None, adv_arm=np.array([0, 1], dtype=np.int8))
    cfg = {"market": {"leak": 0.0}, "auction": {"reserve_price": 0.0}}
    arrivals = (np.array([-1, 0]), np.array([0, SEC_PER_DAY]), np.array([0, 0]))

    w = MemoryWriter()
    simulate(
        cfg,
        market,
        arrivals,
        assignment,
        None,
        np.random.default_rng(0),
        w,
        models=(control, treatment),
    )
    out = w.columns()
    np.testing.assert_array_equal(out["adv_id"], [0, 1])
    np.testing.assert_array_equal(out["arm"], [0, 1])
    np.testing.assert_allclose(out["pred_ctr"], [0.20, 0.30])
    np.testing.assert_allclose(out["revenue"], [0.20, 0.30])


def test_fit_models_does_not_change_arrivals_or_click_luck(cfg):
    sim_cfg = model_cfg(cfg, design="global_treatment", budget=None, pacing="none")
    sim_cfg["market"]["num_advertisers"] = 1
    sim_cfg["market"]["num_segments"] = 1

    const_c = FixedModel([0.05])
    const_t = FixedModel([0.08])

    def noisy_fit(_cfg, _market):
        np.random.default_rng(999).random(1_000_000)
        return const_c, const_t

    ctrl_cfg = copy.deepcopy(sim_cfg)
    ctrl_cfg["experiment"]["design"] = "global_control"
    base = run_experiment(ctrl_cfg)
    quiet = run_experiment(sim_cfg, fit_models=lambda _c, _m: (const_c, const_t))
    noisy = run_experiment(sim_cfg, fit_models=noisy_fit)

    for k in quiet:
        np.testing.assert_array_equal(quiet[k], noisy[k])
    # 1 adv always wins, so arrivals, true_ctr and clicks match the run without models
    for k in ("day", "hour", "user_bucket", "adv_segment", "adv_id", "true_ctr", "clicks"):
        np.testing.assert_array_equal(quiet[k], base[k])

    # verify fit_models uses [master_seed, 14] and not the market stream
    small = copy.deepcopy(sim_cfg)
    small["market"].update(num_users=40, num_advertisers=8, latent_dim=2, num_segments=2)
    market_rng = np.random.default_rng(
        np.random.SeedSequence(small["experiment"]["master_seed"]).spawn(5)[0]
    )
    market = generate_market(small, market_rng)
    orig_per_day = model_experiment.LOG_PER_DAY
    model_experiment.LOG_PER_DAY = 500
    try:
        c1, t1 = model_experiment.fit_models(small, market)
    finally:
        model_experiment.LOG_PER_DAY = orig_per_day

    rng = np.random.default_rng([small["experiment"]["master_seed"], 14])
    log = make_click_log(small, market, rng, days=model_experiment.LOG_DAYS, per_day=500)
    train, val, _ = split_log(log)
    shows, clicks = count_log(train["user_id"], train["adv_id"], train["click"], 40, 8)
    expected_c = fit_mean(shows, clicks)
    _, _, expected_t = choose_mf(shows, clicks, val, 2, REGS, rng)
    np.testing.assert_array_equal(c1.adv_logit, expected_c.adv_logit)
    np.testing.assert_array_equal(t1.U, expected_t.U)
    np.testing.assert_array_equal(t1.V, expected_t.V)
    np.testing.assert_array_equal(t1.adv_logit, expected_t.adv_logit)


def test_double_guess_doubles_revenue_without_raising_value(cfg):
    sim_cfg = model_cfg(cfg, budget=None, pacing="none")
    n_users = sim_cfg["market"]["num_users"]
    n_advs = sim_cfg["market"]["num_advertisers"]
    control = make_simple_model(n_users, n_advs)
    base_pred = control.predict(np.zeros(n_advs, int), np.arange(n_advs))
    assert np.all(base_pred < 0.5)
    doubled = FixedModel(2.0 * base_pred)

    market = generate_market(
        sim_cfg,
        np.random.default_rng(
            np.random.SeedSequence(sim_cfg["experiment"]["master_seed"]).spawn(5)[0]
        ),
    )

    def fit_double(_cfg, _market):
        return control, doubled

    c = run_experiment(model_cfg(sim_cfg, "global_control", None, "none"), fit_models=fit_double)
    t = run_experiment(model_cfg(sim_cfg, "global_treatment", None, "none"), fit_models=fit_double)
    exp = c["day"] >= 0
    np.testing.assert_array_equal(t["adv_id"][exp], c["adv_id"][exp])
    np.testing.assert_array_equal(t["true_ctr"][exp], c["true_ctr"][exp])
    np.testing.assert_array_equal(t["clicks"][exp], c["clicks"][exp])
    np.testing.assert_allclose(t["revenue"][exp], 2.0 * c["revenue"][exp])
    c_val = (market.value[c["adv_id"][exp]] * c["true_ctr"][exp]).sum()
    t_val = (market.value[t["adv_id"][exp]] * t["true_ctr"][exp]).sum()
    assert t_val == pytest.approx(c_val)


def test_metrics_parquet_keeps_existing_schema(cfg, tmp_path):
    sim_cfg = model_cfg(cfg)
    n_users = sim_cfg["market"]["num_users"]
    n_advs = sim_cfg["market"]["num_advertisers"]
    m = make_simple_model(n_users, n_advs)
    out = run_experiment(sim_cfg, fit_models=lambda _c, _m: (m, m))
    path = tmp_path / "metrics.parquet"
    writer = MetricsWriter(path)
    writer.add(out)
    writer.close()

    table = pq.read_table(path)
    expected = pa.schema(
        [
            ("day", pa.int16()),
            ("hour", pa.int8()),
            ("arm", pa.int8()),
            ("user_bucket", pa.int16()),
            ("adv_segment", pa.int16()),
            ("auctions", pa.int64()),
            ("revenue", pa.float64()),
            ("clicks", pa.int64()),
        ]
    )
    assert table.schema == expected


def test_no_winner_writes_zero_ctrs():
    market = tiny_market(adv_segment=[1])
    cfg = {"market": {"leak": 0.0}, "auction": {"reserve_price": 0.0}}
    w = MemoryWriter()
    simulate(
        cfg,
        market,
        (np.array([0]), np.array([0]), np.array([0])),
        Assignment(np.array([0], dtype=np.int8)),
        None,
        np.random.default_rng(0),
        w,
        models=(FixedModel([0.5]), FixedModel([0.8])),
    )
    out = w.columns()
    assert out["adv_id"][0] == -1
    assert out["true_ctr"][0] == 0.0
    assert out["pred_ctr"][0] == 0.0


@pytest.fixture
def tiny_run(monkeypatch):
    tiny_cfg = {
        **model_experiment.BASE_CFG,
        "market": {
            **model_experiment.BASE_CFG["market"],
            "num_users": 100,
            "num_advertisers": 40,
            "latent_dim": 2,
            "num_segments": 10,
        },
        "traffic": {"auctions_per_day": 2_000, "pre_days": 2, "experiment_days": 3},
    }
    monkeypatch.setattr(model_experiment, "BASE_CFG", tiny_cfg)
    monkeypatch.setattr(model_experiment, "LOG_PER_DAY", 2_000)
    return tiny_cfg


def test_run_seed_numbers_match_a_separate_calculation(tiny_run, tmp_path):
    seed, budgets = 3, (0.4, 2.0)
    result = model_experiment.run_seed(seed, budgets, tmp_path / "run")

    # the models must learn from the same market the auctions run on
    base = copy.deepcopy(tiny_run)
    base["experiment"]["master_seed"] = seed
    market = generate_market(base, np.random.default_rng(np.random.SeedSequence(seed).spawn(5)[0]))
    models = model_experiment.fit_models(base, market)
    log = make_click_log(base, market, np.random.default_rng([seed, 14]), days=7, per_day=2_000)
    test = split_log(log)[2]
    losses = [log_loss(m.predict(test["user_id"], test["adv_id"]), test["click"]) for m in models]
    assert [result["model"][k] for k in ("control_loss", "treatment_loss")] == losses
    assert losses[0] != losses[1]

    for budget in budgets:
        revenue, value = {}, {}
        got = result["budgets"][budget]
        for name in model_experiment.DESIGNS:
            run_cfg = copy.deepcopy(base)
            run_cfg["experiment"]["design"] = name.removesuffix("_4h")
            run_cfg["auction"]["budget_ratio"] = budget
            out = run_experiment(run_cfg, fit_models=lambda _c, _m: models)
            path = tmp_path / f"{name}_{budget}.parquet"
            model_experiment.save_metrics(path, out)
            # ParquetFile: read_table would add columns from the folder names
            saved = pq.ParquetFile(metrics_path(tmp_path / "run", name, budget, seed)).read()
            assert saved.equals(pq.ParquetFile(path).read())
            if name in model_experiment.GLOBAL_DESIGNS:
                exp, won = out["day"] >= 0, (out["day"] >= 0) & (out["adv_id"] >= 0)
                revenue[name] = out["revenue"][exp].mean()
                value[name] = (market.value[out["adv_id"][won]] * out["true_ctr"][won]).sum()
                for key, col in (("true_win", "true_ctr"), ("pred_win", "pred_ctr")):
                    assert got["globals"][name][key] == pytest.approx(out[col][won].mean())

        truth = revenue["global_treatment"] / revenue["global_control"] - 1
        assert got["truth"] == pytest.approx(truth)
        change = value["global_treatment"] / value["global_control"] - 1
        assert got["value_change"] == pytest.approx(change)
        for d in got["designs"].values():
            assert d["ship"] == (d["low"] > SHIP_THRESHOLD)
            assert d["right"] == (d["ship"] == (truth > SHIP_THRESHOLD))


def test_summary_counts_wrong_decisions(capsys):
    def result(seed, right):
        world = {"true_win": 0.05, "pred_win": 0.05}
        design = {"lift": 0.01 * seed, "low": 0.0, "high": 0.02, "ship": False, "right": right}
        return {
            "seed": seed,
            "model": {"reg": 8, "control_loss": 0.3, "treatment_loss": 0.2},
            "budgets": {
                1.0: {
                    "truth": 0.02 * seed,
                    "value_change": 0.05,
                    "globals": {name: world for name in model_experiment.GLOBAL_DESIGNS},
                    "designs": {name: design for name in model_experiment.TEST_DESIGNS},
                }
            },
        }

    model_experiment.print_results([result(1, True), result(2, False), result(3, True)], [1.0])
    summary = capsys.readouterr().out.split("summary\n")[1]
    assert "mean_true_lift=+4.00%" in summary
    assert summary.count("mean_lift=+2.00% wrong=1/3") == len(model_experiment.TEST_DESIGNS)


def test_main_runs_tiny_config_and_prints_decisions(tiny_run, tmp_path, capsys):
    model_experiment.main(
        ["--seeds", "0", "--budgets", "1.0", "--root", str(tmp_path), "--workers", "1"]
    )
    out = capsys.readouterr().out

    for design in model_experiment.DESIGNS:
        assert metrics_path(tmp_path, design, 1.0, 0).exists()
    assert "log_loss:" in out
    assert "global_control" in out
    assert "global_treatment" in out
    assert "advertiser_value=" in out
    assert "revenue_true_lift=" in out
    for design in model_experiment.TEST_DESIGNS:
        line = next(ln for ln in out.splitlines() if ln.strip().startswith(design))
        assert "ship" in line or "hold" in line
        assert "right" in line or "wrong" in line
    assert "summary" in out


def test_main_options_reach_the_simulator_and_the_json_file(tiny_run, tmp_path):
    root, out = tmp_path / "runs", tmp_path / "numbers.json"
    args = ["--seeds", "0", "--budgets", "1.0", "--root", str(root), "--workers", "1"]
    model_experiment.main(
        [*args, "--budget-mix", "1", "--auctions-per-day", "1500", "--out", str(out)]
    )
    saved = json.loads(out.read_text(encoding="utf-8"))
    assert saved["config"]["auction"]["budget_mix"] == 1.0
    assert saved["config"]["traffic"]["auctions_per_day"] == 1500

    even_cfg = {
        **tiny_run,
        "auction": {**tiny_run["auction"], "budget_mix": 1.0},
        "traffic": {**tiny_run["traffic"], "auctions_per_day": 1500},
    }
    again = model_experiment.run_seed(0, [1.0], tmp_path / "again", even_cfg)
    default = model_experiment.run_seed(0, [1.0], tmp_path / "default")
    truth = saved["results"][0]["budgets"]["1.0"]["truth"]
    assert truth == pytest.approx(again["budgets"][1.0]["truth"])
    assert truth != pytest.approx(default["budgets"][1.0]["truth"])
