"""Wrong launch decisions by budget level and by who gains from the new version.

python -m scripts.decision_map --seeds 50 --workers 6 --root data/decision_map

even: every advertiser gets +5%. small_up: small advertisers gain and big ones lose.
Add --exact, --uneven and --figures once the main batches are there.
The mixed change (each advertiser from -10% to +20% at random) is already in the main batches.
"""

import argparse
import json
import tempfile
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Patch
from matplotlib.ticker import PercentFormatter

from analytics.estimators import estimate
from analytics.ground_truth import revenue_gap, true_lift
from analytics.inference import SHIP_THRESHOLD, interval
from analytics.read import metrics_path
from analytics.report import FALSE_COLOR, INK, LABELS, MISSED_COLOR, wilson
from engine.runner import BUDGETS, DEFAULT_CFG, make_config
from engine.simulator import run_experiment
from engine.writer import MetricsWriter

CHANGES = {"even": {"lift_low": 0.05, "lift_high": 0.05}, "small_up": {"lift_order": "small_up"}}
# folder name -> budget_noise, same two ways to set budgets as the main batches
WALLETS = {"exact": 0.0, "uneven": 0.5}
TESTS = ("naive_user", "budget_split", "cluster", "switchback_4h")
CHANGE_NAMES = {
    "even": "Every advertiser gains 5%",
    "mixed": "Some gain, some lose, at random",
    "small_up": "Small ones gain, big ones lose",
}
BUDGET_NAMES = {"2.0": "Loose", "1.0": "Medium", "0.4": "Tight"}


def with_change(cfg, change, noise):
    return {
        **cfg,
        "market": {**cfg["market"], **CHANGES.get(change, {})},
        "auction": {**cfg["auction"], "budget_noise": noise},
    }


def run_case(base, wallets, budget, seed):
    """All tests for 1 market, 1 budget level and 1 way to set the budgets."""
    # the parquet files are 8 MB each and only needed to compute these few numbers
    with tempfile.TemporaryDirectory() as folder:

        def run(change, design):
            cfg = make_config(with_change(base, change, WALLETS[wallets]), design, budget, seed)
            path = metrics_path(folder, design, budget, seed)
            writer = MetricsWriter(path)
            writer.add(run_experiment(cfg))
            writer.close()
            return path

        # nobody sees the new version here, so 1 run serves every change
        old = run(None, "global_control")
        rows = []
        for change in CHANGES:
            row = {"wallets": wallets, "budget": budget, "seed": seed, "change": change}
            row["truth"] = true_lift(run(change, "global_treatment"), old)
            for design in TESTS:
                path = run(change, design)
                row[design] = read_test(path, design, old)
            rows.append(row)
    return rows


def read_test(path, design, old):
    """What 1 test reports, and what the platform earned while it ran."""
    est = estimate(path, design)
    low, high = interval(est)
    return {"lift": est.lift, "low": low, "high": high, "gap": revenue_gap(path, old)}


def run_seed(base, seed, root):
    # 1 small file per seed, so a stopped batch can continue
    path = Path(root) / f"seed_{seed}.json"
    if path.exists():
        saved = json.loads(path.read_text(encoding="utf-8"))
        if saved["config"] == base and "gap" in saved["rows"][0][TESTS[0]]:
            return saved["rows"]
    rows = [r for w in WALLETS for b in BUDGETS for r in run_case(base, w, b, seed)]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"config": base, "rows": rows}), encoding="utf-8")
    return rows


def main_batch_rows(roots, seeds):
    """The mixed change, read from finished batches. roots: {wallets: folder}."""
    rows = []
    for wallets, root in roots.items():
        for budget in BUDGETS:
            for seed in range(seeds):
                row = {"wallets": wallets, "budget": budget, "seed": seed, "change": "mixed"}
                new, old = (metrics_path(root, f"global_{arm}", budget, seed)
                            for arm in ("treatment", "control"))
                row["truth"] = true_lift(new, old)
                for design in TESTS:
                    path = metrics_path(root, design, budget, seed)
                    row[design] = read_test(path, design, old)
                rows.append(row)
    return rows


def summarize(rows):
    """One line per wallets, change, budget and test."""
    cells = {}
    for r in rows:
        cells.setdefault((r["wallets"], r["change"], r["budget"]), []).append(r)
    out = []
    for (wallets, change, budget), group in cells.items():
        truth = np.array([r["truth"] for r in group])
        should = truth > SHIP_THRESHOLD
        for design in TESTS:
            lift = np.array([r[design]["lift"] for r in group])
            ship = np.array([r[design]["low"] for r in group]) > SHIP_THRESHOLD
            wrong = float((ship != should).mean())
            low, high = wilson(wrong, len(group))
            out.append(
                {
                    "wallets": wallets,
                    "change": change,
                    "budget": budget,
                    "design": design,
                    "seeds": len(group),
                    "truth": float(truth.mean()),
                    "should_ship": int(should.sum()),
                    "bias": float((lift - truth).mean()),
                    "wrong_launch": int((ship & ~should).sum()),
                    "missed_launch": int((~ship & should).sum()),
                    "wrong_low": low,
                    "wrong_high": high,
                }
            )
    return out


def draw_map(path, table, wallets, source):
    """One panel per change and budget level, wrong launches and missed launches apart."""
    cells = {(t["change"], t["budget"], t["design"]): t for t in table if t["wallets"] == wallets}
    changes = [c for c in CHANGE_NAMES if any(key[0] == c for key in cells)]
    height = 1.3 + 2.0 * len(changes)
    fig, axes = plt.subplots(
        len(changes), len(BUDGET_NAMES), figsize=(12.3, height), sharex=True, sharey=True,
        squeeze=False,
    )
    for line, change in zip(axes, changes, strict=True):
        for ax, (budget, name) in zip(line, BUDGET_NAMES.items(), strict=True):
            group = [cells[change, budget, design] for design in TESTS]
            truth = group[0]["truth"]
            ax.set_title(f"{name}, true effect {truth:+.1%}", loc="left", fontsize=10, color=INK)
            for y, t in enumerate(group):
                launch, missed = t["wrong_launch"] / t["seeds"], t["missed_launch"] / t["seeds"]
                ax.barh(y, launch, height=0.5, color=FALSE_COLOR)
                ax.barh(y, missed, left=launch, height=0.5, color=MISSED_COLOR)
                ax.plot([t["wrong_low"], t["wrong_high"]], [y + 0.38] * 2, color=INK, linewidth=1.2)
                end = max(launch + missed, t["wrong_high"]) + 0.02
                ax.text(end, y, f"{launch + missed:.0%}", va="center", fontsize=9, color=INK)
            ax.spines[["top", "right", "left"]].set_visible(False)
            ax.tick_params(axis="y", length=0)
            ax.grid(axis="x", color="#e4e4e8", linewidth=0.8)
            ax.set_axisbelow(True)
        line[0].annotate(
            CHANGE_NAMES[change], (0, 1), xytext=(0, 24), xycoords="axes fraction",
            textcoords="offset points", fontsize=11, fontweight="bold", color=INK,
        )
    axes[0, 0].set_yticks(range(len(TESTS)), [LABELS[d] for d in TESTS])
    axes[0, 0].set_ylim(len(TESTS) - 0.4, -0.6)
    axes[0, 0].set_xlim(0, 1.15)
    axes[0, 0].set_xticks([0, 0.5, 1])
    axes[0, 0].xaxis.set_major_formatter(PercentFormatter(1.0, decimals=0))
    for ax in axes[-1]:
        ax.set_xlabel("Share of simulated markets")
    keys = [
        Patch(color=FALSE_COLOR, label="Wrong launch"),
        Patch(color=MISSED_COLOR, label="Missed launch"),
        plt.Line2D([], [], color=INK, linewidth=1.2, label="95% interval"),
    ]
    fig.legend(handles=keys, loc="upper right", ncols=3, frameon=False, fontsize=9)
    fig.suptitle("When does each test make the wrong call?", x=0.01, ha="left", fontsize=13,
                 fontweight="bold", color=INK)
    fig.text(0.01, 0.01, source, fontsize=8, color="#6e6e73")
    fig.tight_layout(rect=(0, 0.02, 1, 0.98), h_pad=2.2)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=50)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--root", default="data/decision_map")
    p.add_argument("--exact", help="finished batch for the mixed change, exact budgets")
    p.add_argument("--uneven", help="finished batch for the mixed change, uneven budgets")
    p.add_argument("--figures", help="folder to draw 1 chart per way to set budgets")
    a = p.parse_args(argv)

    rows = []
    with ProcessPoolExecutor(a.workers) as pool:
        jobs = [pool.submit(run_seed, DEFAULT_CFG, seed, a.root) for seed in range(a.seeds)]
        for i, job in enumerate(as_completed(jobs), start=1):
            rows += job.result()
            print(f"{i}/{a.seeds} markets done", flush=True)
    roots = {k: v for k, v in (("exact", a.exact), ("uneven", a.uneven)) if v}
    rows += main_batch_rows(roots, a.seeds)
    rows.sort(key=lambda r: (r["wallets"], r["change"], float(r["budget"]), r["seed"]))

    table = summarize(rows)
    for t in table:
        print(f"{t['wallets']:7s} {t['change']:9s} {t['budget']:4s} {t['design']:14s} "
              f"truth={t['truth']:+.2%} bias={t['bias']:+.2%} "
              f"wrong_launch={t['wrong_launch']} missed={t['missed_launch']} of {t['seeds']} "
              f"({t['wrong_low']:.0%} to {t['wrong_high']:.0%})")
    out = Path(a.root) / "numbers.json"
    out.write_text(json.dumps({"seeds": a.seeds, "rows": rows, "table": table}), encoding="utf-8")
    if a.figures:
        Path(a.figures).mkdir(parents=True, exist_ok=True)
        for wallets in WALLETS:
            source = f"Full simulator, {wallets} budgets, {a.seeds} markets"
            draw_map(Path(a.figures) / f"map_{wallets}.png", table, wallets, source)


if __name__ == "__main__":
    main()
