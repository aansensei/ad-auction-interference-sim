import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np

from algorithms.ctr_models import count_log, fit_mean, log_loss
from algorithms.market import generate_market
from analytics.estimators import estimate
from analytics.ground_truth import true_lift
from analytics.inference import SHIP_THRESHOLD, interval, ship
from analytics.read import metrics_path
from engine.simulator import run_experiment
from engine.writer import MetricsWriter
from scripts.click_log import make_click_log
from scripts.ctr_report import REGS, choose_mf, split_log
from scripts.run_globals import DEFAULT_CFG

GLOBAL_DESIGNS = ("global_control", "global_treatment")
TEST_DESIGNS = ("naive_user", "budget_split", "cluster", "switchback_4h")
DESIGNS = GLOBAL_DESIGNS + TEST_DESIGNS

BASE_CFG = {
    **DEFAULT_CFG,
    "market": {**DEFAULT_CFG["market"], "num_users": 2_000, "latent_dim": 4},
    "auction": {**DEFAULT_CFG["auction"], "pacing": "pid"},
}
LOG_DAYS = 7
LOG_PER_DAY = 100_000
MAX_WORKERS = 4


def fit_with_stats(cfg, market):
    # separate stream so arrivals, arms and clicks stay the same as without models
    rng = np.random.default_rng([cfg["experiment"]["master_seed"], 14])
    log = make_click_log(cfg, market, rng, days=LOG_DAYS, per_day=LOG_PER_DAY)
    train, val, test = split_log(log)

    n_users = cfg["market"]["num_users"]
    n_advs = cfg["market"]["num_advertisers"]
    shows, clicks = count_log(train["user_id"], train["adv_id"], train["click"], n_users, n_advs)
    control = fit_mean(shows, clicks)
    reg, _, treatment = choose_mf(shows, clicks, val, cfg["market"]["latent_dim"], REGS, rng)
    stats = {
        "reg": reg,
        "control_loss": log_loss(control.predict(test["user_id"], test["adv_id"]), test["click"]),
        "treatment_loss": log_loss(
            treatment.predict(test["user_id"], test["adv_id"]), test["click"]
        ),
    }
    return (control, treatment), stats


def fit_models(cfg, market):
    models, _ = fit_with_stats(cfg, market)
    return models


def make_run_cfg(base_cfg, folder_name, seed, budget):
    design = "switchback" if folder_name == "switchback_4h" else folder_name
    return {
        **base_cfg,
        "experiment": {**base_cfg["experiment"], "design": design, "master_seed": seed},
        "auction": {**base_cfg["auction"], "budget_ratio": budget},
    }


def save_metrics(path, columns):
    writer = MetricsWriter(path)
    writer.add(columns)
    writer.close()


def global_stats(out, market):
    exp = out["day"] >= 0
    won = exp & (out["adv_id"] >= 0)
    true_win = float(out["true_ctr"][won].mean()) if won.any() else 0.0
    pred_win = float(out["pred_ctr"][won].mean()) if won.any() else 0.0
    adv_value = (
        float((market.value[out["adv_id"][won]] * out["true_ctr"][won]).sum() / exp.sum())
        if exp.any()
        else 0.0
    )
    return {"true_win": true_win, "pred_win": pred_win, "adv_value": adv_value}


def run_seed(seed, budgets, root, base_cfg=None):
    base_cfg = base_cfg or BASE_CFG
    seed_cfg = make_run_cfg(base_cfg, "global_control", seed, budgets[0])
    market_rng = np.random.default_rng(np.random.SeedSequence(seed).spawn(5)[0])
    market = generate_market(seed_cfg, market_rng)
    models, model_stats = fit_with_stats(seed_cfg, market)

    def reuse_models(_cfg, _market):
        return models

    by_budget = {}
    for budget in budgets:
        paths = {}
        globals_info = {}
        for folder in DESIGNS:
            cfg = make_run_cfg(base_cfg, folder, seed, budget)
            out = run_experiment(cfg, fit_models=reuse_models)
            path = metrics_path(root, folder, budget, seed)
            save_metrics(path, out)
            paths[folder] = path
            if folder in GLOBAL_DESIGNS:
                globals_info[folder] = global_stats(out, market)

        truth = true_lift(paths["global_treatment"], paths["global_control"])
        c_val = globals_info["global_control"]["adv_value"]
        t_val = globals_info["global_treatment"]["adv_value"]
        value_change = t_val / c_val - 1.0 if c_val > 0 else float("nan")
        should_ship = truth > SHIP_THRESHOLD

        designs = {}
        for folder in TEST_DESIGNS:
            est = estimate(paths[folder], folder)
            low, high = interval(est)
            did_ship = ship(est)
            designs[folder] = {
                "lift": est.lift,
                "low": low,
                "high": high,
                "ship": did_ship,
                "right": did_ship == should_ship,
            }
        by_budget[budget] = {
            "truth": truth,
            "value_change": value_change,
            "globals": globals_info,
            "designs": designs,
        }
    return {"seed": seed, "model": model_stats, "budgets": by_budget}


def print_results(results, budgets):
    for budget in budgets:
        print(f"budget={budget}")
        for r in results:
            m = r["model"]
            b = r["budgets"][budget]
            gc = b["globals"]["global_control"]
            gt = b["globals"]["global_treatment"]
            print(
                f"seed={r['seed']} reg={m['reg']} "
                f"log_loss: control={m['control_loss']:.4f} treatment={m['treatment_loss']:.4f}"
            )
            print(
                f"  global_control   true_ctr={gc['true_win']:.4%} pred_ctr={gc['pred_win']:.4%}"
            )
            print(
                f"  global_treatment true_ctr={gt['true_win']:.4%} pred_ctr={gt['pred_win']:.4%}"
            )
            print(
                f"  advertiser_value={b['value_change']:+.2%} revenue_true_lift={b['truth']:+.2%}"
            )
            for folder in TEST_DESIGNS:
                d = b["designs"][folder]
                decision = "ship" if d["ship"] else "hold"
                verdict = "right" if d["right"] else "wrong"
                print(
                    f"  {folder:14s} lift={d['lift']:+.2%} "
                    f"ci=[{d['low']:+.2%}, {d['high']:+.2%}] {decision} {verdict}"
                )

    print("summary")
    n_seeds = len(results)
    for budget in budgets:
        mean_truth = float(np.mean([r["budgets"][budget]["truth"] for r in results]))
        print(f"budget={budget} mean_true_lift={mean_truth:+.2%}")
        for folder in TEST_DESIGNS:
            lifts = [r["budgets"][budget]["designs"][folder]["lift"] for r in results]
            wrong = sum(not r["budgets"][budget]["designs"][folder]["right"] for r in results)
            print(
                f"  {folder:14s} mean_lift={float(np.mean(lifts)):+.2%} wrong={wrong}/{n_seeds}"
            )


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", nargs="+", type=int, default=[0, 1, 2])
    p.add_argument("--budgets", nargs="+", type=float, default=[0.4, 1.0, 2.0])
    p.add_argument("--root", default="data/model")
    p.add_argument("--workers", type=int, default=MAX_WORKERS)
    p.add_argument("--budget-mix", type=float, default=0.0)
    p.add_argument("--auctions-per-day", type=int)
    p.add_argument("--out", help="also save the numbers as JSON")
    args = p.parse_args(argv)
    if not 1 <= args.workers <= MAX_WORKERS:
        p.error(f"--workers must be between 1 and {MAX_WORKERS}")

    base_cfg = {**BASE_CFG, "auction": {**BASE_CFG["auction"], "budget_mix": args.budget_mix}}
    if args.auctions_per_day:
        traffic = {**BASE_CFG["traffic"], "auctions_per_day": args.auctions_per_day}
        base_cfg["traffic"] = traffic
    fn = partial(run_seed, budgets=tuple(args.budgets), root=args.root, base_cfg=base_cfg)
    if args.workers == 1 or len(args.seeds) == 1:
        results = [fn(seed) for seed in args.seeds]
    else:
        with ProcessPoolExecutor(max_workers=min(args.workers, len(args.seeds))) as pool:
            results = list(pool.map(fn, args.seeds))

    print_results(results, args.budgets)
    if args.out:
        saved = {"config": base_cfg, "results": results}
        Path(args.out).write_text(json.dumps(saved, indent=1, default=float), encoding="utf-8")


if __name__ == "__main__":
    main()
