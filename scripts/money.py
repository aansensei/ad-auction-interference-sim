"""Which test earns the platform the most, once the cost of running it is counted.

python -m scripts.money --numbers data/money_map/numbers.json --figure report/figures/money.png

Money is the average revenue change over a horizon, next to never changing anything. A test
earns its own gap while it runs, then the true lift for the days left if it says launch.
"""

import argparse
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.ticker import PercentFormatter

from analytics.inference import SHIP_THRESHOLD
from analytics.report import INK, LABELS
from engine.runner import DEFAULT_CFG
from scripts.decision_map import TESTS

HORIZONS = (28, 90, 180, 365)
TEST_DAYS = DEFAULT_CFG["traffic"]["experiment_days"]
N_BOOT = 4000
COLORS = dict(zip(TESTS, ("#2a78d6", "#1baf7a", "#eda100", "#e34948"), strict=True))


def money(rows, design, horizon):
    """One number per row for a test, or for shipping every change untested."""
    truth = np.array([r["truth"] for r in rows])
    if design == "ship_all":
        return truth
    gap = np.array([r[design]["gap"] for r in rows])
    launch = np.array([r[design]["low"] for r in rows]) > SHIP_THRESHOLD
    return (TEST_DAYS * gap + (horizon - TEST_DAYS) * truth * launch) / horizon


def seed_weights(rows):
    """How often each row counts in each resample of whole markets."""
    seeds, index = np.unique([r["seed"] for r in rows], return_inverse=True)
    share = np.ones(len(seeds)) / len(seeds)
    return np.random.default_rng(23).multinomial(len(seeds), share, size=N_BOOT)[:, index]


def mean_range(values, weights):
    draws = (weights @ values) / weights.sum(axis=1)
    return [float(x) for x in np.percentile(draws, [2.5, 97.5])]


def break_even(good, bad):
    """Share of bad changes above which testing earns more than shipping untested.

    good and bad are money minus ship_all on good and on bad changes. 1.0 means never.
    """
    good, bad = np.asarray(good, dtype=float), np.asarray(bad, dtype=float)
    with np.errstate(divide="ignore", invalid="ignore"):
        root = -good / (bad - good)
    return np.where(good >= 0, 0.0, np.where(bad <= 0, 1.0, root))


def score(rows):
    """Pooled money and break-even share of every test at every horizon."""
    truth = np.array([r["truth"] for r in rows])
    good, bad = truth > SHIP_THRESHOLD, truth < -SHIP_THRESHOLD
    weights = seed_weights(rows)
    w_good, w_bad = weights[:, good], weights[:, bad]
    out = []
    for horizon in HORIZONS:
        ship_all = money(rows, "ship_all", horizon)
        for design in (*TESTS, "ship_all"):
            value = money(rows, design, horizon)
            diff = value - ship_all
            line = {"horizon": horizon, "design": design, "money": float(value.mean()),
                    "money_range": mean_range(value, weights)}
            if design != "ship_all":
                g, b = float(diff[good].mean()), float(diff[bad].mean())
                draws = break_even(w_good @ diff[good] / w_good.sum(axis=1),
                                   w_bad @ diff[bad] / w_bad.sum(axis=1))
                line |= {"good_diff": g, "bad_diff": b,
                         "break_even": float(break_even(g, b)),
                         "break_even_range": [float(x) for x in np.percentile(draws, [2.5, 97.5])]}
            out.append(line)
    return {"rows": len(rows), "good": int(good.sum()), "bad": int(bad.sum()), "table": out,
            "held_out": held_out(rows), "by_case": by_case(rows)}


def by_case(rows):
    """Budget-Split money minus Naive A/B money, inside each budget, wallet setting and change.

    A pooled winner can come from 1 kind of case only.
    """
    out = []
    for key in ("budget", "wallets", "change"):
        for value in sorted({r[key] for r in rows if key in r}):
            group = [r for r in rows if r.get(key) == value]
            weights = seed_weights(group)
            for horizon in HORIZONS:
                diff = money(group, "budget_split", horizon) - money(group, "naive_user", horizon)
                out.append({"key": key, "value": value, "horizon": horizon,
                            "diff": float(diff.mean()), "range": mean_range(diff, weights)})
    return out


def held_out(rows):
    """Pick the best way on the first half of the markets, then score it on the other half.

    The winner of several ways tried on the same markets can win by luck.
    """
    seeds = sorted({r["seed"] for r in rows})
    first = set(seeds[: len(seeds) // 2])
    pick = [r for r in rows if r["seed"] in first]
    check = [r for r in rows if r["seed"] not in first]
    ways = (*TESTS, "ship_all")
    out = []
    for horizon in HORIZONS:
        best = max(ways, key=lambda w: money(pick, w, horizon).mean())
        scores = {w: float(money(check, w, horizon).mean()) for w in ways}
        out.append({"horizon": horizon, "picked": best, "money": scores[best],
                    "best_on_check": max(scores, key=scores.get),
                    "ship_all": scores["ship_all"]})
    return out


def draw(path, result, source):
    """1 panel per horizon: money over shipping untested as bad changes get more common."""
    share = np.linspace(0, 1, 101)
    fig, axes = plt.subplots(1, len(HORIZONS), figsize=(12.3, 4.2), sharey=True)
    for ax, horizon in zip(axes, HORIZONS, strict=True):
        for t in result["table"]:
            if t["horizon"] == horizon and t["design"] != "ship_all":
                line = (1 - share) * t["good_diff"] + share * t["bad_diff"]
                ax.plot(share, line, color=COLORS[t["design"]], linewidth=2,
                        label=LABELS[t["design"]])
        ax.axhline(0, color=INK, linewidth=1)
        ax.set_title(f"Counted over {horizon} days", loc="left", fontsize=10, color=INK)
        ax.set_xlabel("Share of changes that lose money")
        ax.xaxis.set_major_formatter(PercentFormatter(1.0, decimals=0))
        ax.yaxis.set_major_formatter(PercentFormatter(1.0, decimals=1))
        ax.spines[["top", "right"]].set_visible(False)
        ax.grid(color="#e4e4e8", linewidth=0.8)
        ax.set_axisbelow(True)
    axes[0].set_ylabel("Revenue, testing minus shipping untested")
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(handles, labels, loc="upper right", ncols=len(TESTS), frameon=False, fontsize=9)
    fig.suptitle("When does testing pay for itself?", x=0.01, ha="left", fontsize=13,
                 fontweight="bold", color=INK)
    fig.text(0.01, 0.01, source, fontsize=8, color="#6e6e73")
    fig.tight_layout(rect=(0, 0.03, 1, 0.93))
    fig.savefig(path, dpi=160)
    plt.close(fig)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--numbers", default="data/money_map/numbers.json")
    p.add_argument("--out", default="data/money_map/money.json")
    p.add_argument("--figure", help="png file for the chart")
    a = p.parse_args(argv)

    batch = json.loads(Path(a.numbers).read_text(encoding="utf-8"))
    result = score(batch["rows"])
    print(f"{result['rows']} tests of each kind, {result['good']} good changes, "
          f"{result['bad']} bad ones")
    for t in result["table"]:
        extra = ""
        if "break_even" in t:
            low, high = t["break_even_range"]
            extra = f" break-even {t['break_even']:.1%} ({low:.1%} to {high:.1%})"
        print(f"{t['horizon']:>4d} days {t['design']:14s} money {t['money']:+.3%}{extra}")
    for h in result["held_out"]:
        print(f"{h['horizon']:>4d} days, picked on the first half: {h['picked']} earns "
              f"{h['money']:+.3%} on the other half (best there: {h['best_on_check']})")
    for c in result["by_case"]:
        low, high = c["range"]
        print(f"{c['key']}={c['value']}, {c['horizon']:>3d} days: Budget-Split minus Naive "
              f"{c['diff']:+.3%} ({low:+.3%} to {high:+.3%})")
    Path(a.out).write_text(json.dumps(result), encoding="utf-8")
    if a.figure:
        source = f"Full simulator, {batch['seeds']} markets, both ways to set budgets"
        draw(a.figure, result, source)


if __name__ == "__main__":
    main()
