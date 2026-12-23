import argparse
import json
from functools import partial
from pathlib import Path

import numpy as np

from analytics.evaluate import own_estimator, score
from analytics.read import metrics_path, unit_totals

BUDGETS = (("loose", "2.0"), ("medium", "1.0"), ("tight", "0.4"))
LEAKS = ("low", "medium", "high")
DURATIONS = (7, 14, 28)
DESIGNS = (
    ("naive_user", "naive_user"),
    ("budget_split", "budget_split"),
    ("switchback", "switchback_4h"),
    ("cluster", "cluster"),
)
FULL_DAYS = 28
TOTAL_ROWS = len(BUDGETS) * len(LEAKS) * len(DURATIONS) * len(DESIGNS)


def to_row(budget, leak, days, design, result):
    # percent here, fractions in score(): the web page expects 5.36 for 5.36%
    return {
        "budget": budget,
        "leak": leak,
        "days": days,
        "design": design,
        "wrong_decision_rate": result["wrong_rate"],
        "wrong_decision_se": result["wrong_rate_se"],
        "bias_pct": result["bias"] * 100.0,
        "rmse_pct": result["rmse"] * 100.0,
    }


def check_days(path):
    day_ids, _, _ = unit_totals(path, "day", period="experiment")
    expected = np.arange(FULL_DAYS, dtype=np.int64)
    if not np.array_equal(day_ids, expected):
        raise ValueError(
            f"expected experiment days 0..{FULL_DAYS - 1}, got {len(day_ids)} days in {path}"
        )


def build_rows(root, seeds):
    seed_list = list(seeds)
    if not seed_list:
        raise ValueError("need at least 1 seed")

    checked = set()

    def verify_once(path):
        if path in checked:
            return
        if not path.exists():
            raise FileNotFoundError(f"missing metrics file: {path}")
        check_days(path)
        checked.add(path)

    rows = []
    for leak in LEAKS:
        leak_root = Path(root) / f"leak={leak}"
        for budget, budget_dir in BUDGETS:
            for design, folder in DESIGNS:
                if not (leak_root / f"design={folder}" / f"budget={budget_dir}").is_dir():
                    continue
                for seed in seed_list:
                    verify_once(metrics_path(leak_root, folder, budget_dir, seed))
                    verify_once(metrics_path(leak_root, "global_treatment", budget_dir, seed))
                    verify_once(metrics_path(leak_root, "global_control", budget_dir, seed))
                for days in DURATIONS:
                    # truth uses all 28 days: launching is for good, only the test gets shorter
                    est = partial(own_estimator, days=days)
                    r = score(est, leak_root, folder, budget_dir, seed_list)
                    row = to_row(budget, leak, days, design, r)
                    rows.append(row)
                    print(
                        f"leak={leak:6s} budget={budget:6s} design={design:12s} days={days:2d} "
                        f"bias={row['bias_pct']:+.2f}% rmse={row['rmse_pct']:.2f}% "
                        f"wrong={row['wrong_decision_rate']:.3f} "
                        f"(se {row['wrong_decision_se']:.3f})"
                    )
    return rows


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--root", required=True)
    p.add_argument("--seeds", type=int, default=10)
    p.add_argument("--source", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args(argv)

    if not a.source.strip():
        raise SystemExit("--source cannot be empty")
    if a.seeds < 1:
        raise SystemExit("need at least 1 seed")

    rows = build_rows(a.root, range(a.seeds))
    if not rows:
        raise SystemExit(
            f"no runs found in {a.root}; "
            "run python -m scripts.make_plan_sample to create practice data"
        )
    print(f"{len(rows)} of {TOTAL_ROWS} rows")

    out_path = Path(a.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"version": 1, "source": a.source, "seeds": a.seeds, "rows": rows}
    out_path.write_text(json.dumps(payload, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
