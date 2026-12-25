"""Export every market of the main run, so the web app can show one card per market."""

import argparse
import json
from pathlib import Path

from analytics.evaluate import own_estimator
from analytics.ground_truth import true_lift
from analytics.inference import SHIP_THRESHOLD
from analytics.plan import BUDGETS
from analytics.read import metrics_path

DESIGNS = ("naive_user", "budget_split")


def to_pct(value):
    return round(float(value) * 100.0, 2)


def budget_block(root, budget, seeds):
    truths = [
        true_lift(
            metrics_path(root, "global_treatment", budget, s),
            metrics_path(root, "global_control", budget, s),
        )
        for s in seeds
    ]
    block = {"truth_pct": [to_pct(t) for t in truths]}
    for design in DESIGNS:
        lifts, launch, wrong = [], [], []
        for seed, truth in zip(seeds, truths, strict=True):
            lift, low, _ = own_estimator(metrics_path(root, design, budget, seed), design)
            lifts.append(to_pct(lift))
            launch.append(bool(low > SHIP_THRESHOLD))
            wrong.append(launch[-1] != bool(truth > SHIP_THRESHOLD))
        block[design] = {"lift_pct": lifts, "launch": launch, "wrong": wrong}
    return block


def export(root, seeds, source, out):
    data = {
        "version": 1,
        "source": source,
        "seeds": seeds,
        "budgets": {name: budget_block(root, folder, range(seeds)) for name, folder in BUDGETS},
    }
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8")
    return data


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", required=True)
    p.add_argument("--seeds", type=int, default=50)
    p.add_argument("--source", required=True)
    p.add_argument("--out", default="frontend/public/data/markets.json")
    a = p.parse_args(argv)
    if a.seeds < 1:
        raise SystemExit("need at least 1 seed")
    if not a.source.strip():
        raise SystemExit("--source cannot be empty")
    data = export(a.root, a.seeds, a.source.strip(), a.out)
    for budget, block in data["budgets"].items():
        counts = {d: f"{sum(block[d]['wrong'])} wrong of {a.seeds}" for d in DESIGNS}
        print(budget, counts)


if __name__ == "__main__":
    main()
