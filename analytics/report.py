"""Turn a finished batch into the report: main table, 2 charts, and the numbers Play needs."""

import argparse
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.ticker import MaxNLocator, PercentFormatter
from scipy import stats

from analytics.evaluate import evaluate
from analytics.inference import SHIP_THRESHOLD
from analytics.plan import BUDGETS

TEMPLATE = Path("report/README.md")
START, END = "<!-- results start -->", "<!-- results end -->"
LABELS = {
    "naive_user": "Naive A/B",
    "budget_split": "Budget-Split",
    "switchback_1h": "Switchback, 1 hour",
    "switchback_4h": "Switchback, 4 hours",
    "switchback_12h": "Switchback, 12 hours",
    "cluster": "Advertiser Cluster",
}
FALSE_COLOR, MISSED_COLOR, INK = "#e8650f", "#2a78d6", "#1d1d1f"


def wilson(rate, n, level=0.95):
    # rate +- se gives a width of 0 when nothing went wrong, wilson does not
    z = stats.norm.ppf(0.5 + level / 2.0)
    mid = (rate + z**2 / (2 * n)) / (1 + z**2 / n)
    half = z / (1 + z**2 / n) * np.sqrt(rate * (1 - rate) / n + z**2 / (4 * n**2))
    return max(0.0, float(mid - half)), min(1.0, float(mid + half))


def collect(root, seeds):
    """{budget: {design: scores}}, only for designs that were run."""
    found = {}
    for budget, folder in BUDGETS:
        designs = [
            d for d in LABELS if (Path(root) / f"design={d}" / f"budget={folder}").is_dir()
        ]
        if designs:
            found[budget] = {d: evaluate(root, d, folder, seeds) for d in designs}
    return found


def make_table(results, seeds):
    lines = [
        "| Budget | Design | True lift | Bias | RMSE | 95% range holds the truth "
        "| Wrong launch | Missed launch | Wrong decision |",
        "| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for budget, designs in results.items():
        for design, r in designs.items():
            low, high = wilson(r["wrong_rate"], seeds)
            lines.append(
                f"| {budget.capitalize()} | {LABELS[design]} | {r['mean_truth']:+.2%} "
                f"| {r['bias']:+.2%} (se {r['bias_se']:.2%}) | {r['rmse']:.2%} "
                f"| {r['coverage']:.0%} | {r['false_ship_rate']:.0%} "
                f"| {r['missed_ship_rate']:.0%} "
                f"| **{r['wrong_rate']:.0%}** ({low:.0%} to {high:.0%}) |"
            )
    return "\n".join(lines)


def _panels(results, title):
    rows = max(len(d) for d in results.values())
    fig, axes = plt.subplots(
        1, len(results), figsize=(4.1 * len(results), 1.7 + 0.42 * rows), squeeze=False
    )
    for ax, (budget, designs) in zip(axes[0], results.items(), strict=True):
        ax.set_title(f"{budget.capitalize()} budgets", loc="left", fontsize=11, color=INK)
        ax.set_yticks(range(len(designs)), [LABELS[d] for d in designs])
        ax.set_ylim(len(designs) - 0.4, -0.6)
        ax.spines[["top", "right", "left"]].set_visible(False)
        ax.tick_params(axis="y", length=0)
        ax.grid(axis="x", color="#e4e4e8", linewidth=0.8)
        ax.set_axisbelow(True)
    fig.suptitle(title, x=0.01, ha="left", fontsize=13, fontweight="bold", color=INK)
    return fig, axes[0]


def _save(fig, path, source):
    fig.text(0.01, 0.01, source, fontsize=8, color="#6e6e73")
    fig.tight_layout(rect=(0, 0.04, 1, 0.98))
    fig.savefig(path, dpi=160)
    plt.close(fig)


def draw_decisions(path, results, seeds, source):
    fig, axes = _panels(results, "How often each test makes the wrong call")
    for ax, designs in zip(axes, results.values(), strict=True):
        for y, r in enumerate(designs.values()):
            false, wrong = r["false_ship_rate"], r["wrong_rate"]
            low, high = wilson(wrong, seeds)
            ax.barh(y, false, height=0.5, color=FALSE_COLOR, label="Wrong launch")
            ax.barh(
                y, wrong - false, left=false, height=0.5, color=MISSED_COLOR, label="Missed launch"
            )
            ax.plot([low, high], [y + 0.36] * 2, color=INK, linewidth=1.2, label="95% interval")
            ax.text(max(wrong, high) + 0.02, y, f"{wrong:.0%}", va="center", fontsize=9, color=INK)
        ax.set_xlim(0, 1.15)
        ax.set_xticks([0, 0.5, 1])
        ax.xaxis.set_major_formatter(PercentFormatter(1.0, decimals=0))
        ax.set_xlabel("Share of simulated markets")
    # every bar repeats its label, the dict keeps one of each
    handles, labels = axes[0].get_legend_handles_labels()
    legend = dict(zip(labels, handles, strict=True))
    fig.legend(
        legend.values(), legend.keys(), loc="upper right", ncols=3, frameon=False, fontsize=9
    )
    _save(fig, path, source)


def draw_bias(path, results, seeds, source):
    fig, axes = _panels(results, "How far each test lands from the truth")
    q = stats.t.ppf(0.975, seeds - 1)
    ends = [abs(r["bias"]) + q * r["bias_se"] for d in results.values() for r in d.values()]
    edge = 1.15 * max(ends)
    for ax, designs in zip(axes, results.values(), strict=True):
        ax.axvline(0, color=INK, linewidth=1)
        for y, r in enumerate(designs.values()):
            ax.errorbar(
                r["bias"], y, xerr=q * r["bias_se"], fmt="o", color=FALSE_COLOR,
                markersize=7, capsize=3,
            )
        # same scale in every panel
        ax.set_xlim(-edge, edge)
        ax.xaxis.set_major_locator(MaxNLocator(nbins=3))
        ax.xaxis.set_major_formatter(PercentFormatter(1.0))
        ax.set_xlabel("Measured lift minus true lift")
    _save(fig, path, f"{source}. Lines are 95% intervals for the average.")


def fill(template, block):
    if template.count(START) != 1 or template.count(END) != 1:
        raise ValueError(f"the report needs one {START} and one {END}")
    head, rest = template.split(START)
    return f"{head}{START}\n{block}\n{END}{rest.split(END)[1]}"


def play_numbers(results, source):
    # Play shows the average over seeds; the Overview compares per-market calls.
    rows = {}
    tests = ("naive_user", "switchback_4h", "budget_split")
    full = all(set(tests) <= results.get(budget, {}).keys() for budget, _ in BUDGETS)
    for budget, _ in BUDGETS:
        designs = results.get(budget, {})
        if not {"naive_user", "budget_split"} <= designs.keys():
            return None
        rows[budget] = {
            "truth": round(designs["naive_user"]["mean_truth"] * 100, 2),
            "naive_user": round(designs["naive_user"]["mean_lift"] * 100, 2),
            "budget_split": round(designs["budget_split"]["mean_lift"] * 100, 2),
        }
        if full:
            rows[budget]["switchback_4h"] = round(designs["switchback_4h"]["mean_lift"] * 100, 2)
            rows[budget]["wrong_calls"] = {
                test: round(designs[test]["wrong_rate"] * designs[test]["seeds"]) for test in tests
            }
    return {
        "version": 1,
        "source": source,
        **({"seeds": results["loose"]["naive_user"]["seeds"]} if full else {}),
        "ship_threshold_pct": SHIP_THRESHOLD * 100,
        "results": rows,
    }


def build(root, seeds, source, out, template=TEMPLATE):
    results = collect(root, range(seeds))
    if not results:
        raise SystemExit(f"no runs found in {root}")
    out = Path(out)
    # read first: out can be the folder that holds the template
    text = Path(template).read_text(encoding="utf-8")
    source = f"{source}, {seeds} seeds"
    block = (
        f"Source: {source}.\n\n{make_table(results, seeds)}\n\n"
        "![Wrong decision rate of each design at each budget level](figures/decisions.png)\n\n"
        "![Bias of each design at each budget level](figures/bias.png)"
    )
    filled = fill(text, block)
    (out / "figures").mkdir(parents=True, exist_ok=True)
    draw_decisions(out / "figures/decisions.png", results, seeds, source)
    draw_bias(out / "figures/bias.png", results, seeds, source)
    (out / "README.md").write_text(filled, encoding="utf-8", newline="\n")
    play = play_numbers(results, source)
    if play:
        (out / "results.json").write_text(json.dumps(play, indent=2) + "\n", encoding="utf-8")
    else:
        print("results.json skipped: Play needs Naive and Budget-Split at all 3 budgets")
    return results


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", required=True)
    p.add_argument("--seeds", type=int, default=50)
    p.add_argument("--source", required=True, help="where the numbers come from, shown on charts")
    p.add_argument("--out", required=True)
    a = p.parse_args(argv)
    if a.seeds < 2:
        raise SystemExit("need at least 2 seeds for error bars")
    if not a.source.strip():
        raise SystemExit("--source cannot be empty")
    build(a.root, a.seeds, a.source.strip(), a.out)
    print(Path(a.out) / "README.md")


if __name__ == "__main__":
    main()
