import argparse
import json
from pathlib import Path

from analytics.inference import SHIP_THRESHOLD

MAP_FILES = (
    ("past_spend", "mix_0.json"),
    ("half_equal", "mix_0.5.json"),
    ("equal", "mix_1.json"),
)
BUDGET_RATIOS = (0.4, 0.7, 1.0, 2.0)
PARTIAL_RATIOS = (0.4, 1.0, 2.0)
DESIGN_KEYS = (
    ("naive_user", "naive_user"),
    ("budget_split", "budget_split"),
    ("cluster", "cluster"),
    ("switchback", "switchback_4h"),
)
PARTIAL_RULES = (
    ("none", 0),
    ("top_10", 10),
    ("top_25", 25),
    ("top_50", 50),
    ("top_100", 100),
    ("all", 200),
)
PART_RULES = (("none", 0), ("top_25", 25), ("all", 200))


def round_pct(value):
    return round(float(value) * 100.0, 2)


def mean(values):
    return sum(values) / len(values)


def classify_call(low, truth, threshold=SHIP_THRESHOLD):
    shipped = low > threshold
    should_ship = truth > threshold
    if shipped == should_ship:
        return "right"
    if shipped:
        return "shipped_bad"
    return "missed_good"


def build_decision_row(wallets, ratio, results, threshold=SHIP_THRESHOLD):
    bk = str(float(ratio))
    ordered = sorted(results, key=lambda r: r["seed"])
    truths = [r["budgets"][bk]["truth"] for r in ordered]
    designs = {}
    for out_name, in_name in DESIGN_KEYS:
        lifts = []
        calls = []
        for r in ordered:
            budget_data = r["budgets"][bk]
            if in_name not in budget_data["designs"]:
                raise ValueError(f"missing design: {in_name}")
            entry = budget_data["designs"][in_name]
            lifts.append(entry["lift"])
            calls.append(classify_call(entry["low"], budget_data["truth"], threshold))
        designs[out_name] = {"lift_pct": round_pct(mean(lifts)), "calls": calls}
    return {
        "wallets": wallets,
        "budget_ratio": float(ratio),
        "truth_pct": round_pct(mean(truths)),
        "truth_low_pct": round_pct(min(truths)),
        "truth_high_pct": round_pct(max(truths)),
        "designs": designs,
    }


def build_partial_split(partial_data):
    ordered = sorted(partial_data["results"], key=lambda r: r["seed"])
    total_wallets = int(partial_data["config"]["market"]["num_advertisers"])
    points = []
    parts = []
    for ratio in PARTIAL_RATIOS:
        bk = str(float(ratio))
        truths = [r["budgets"][bk]["truth"] for r in ordered]
        none_errs = [
            abs(r["budgets"][bk]["rules"]["none"]["lift"] - t)
            for r, t in zip(ordered, truths, strict=True)
        ]
        for rule, split_wallets in PARTIAL_RULES:
            rows = [r["budgets"][bk]["rules"][rule] for r in ordered]
            errs = [abs(row["lift"] - t) for row, t in zip(rows, truths, strict=True)]
            points.append(
                {
                    "budget_ratio": float(ratio),
                    "split_wallets": split_wallets,
                    "money_pct": round_pct(mean([row["money_share"] for row in rows])),
                    "truth_pct": round_pct(mean(truths)),
                    "lift_pct": round_pct(mean([row["lift"] for row in rows])),
                    "error_points": round_pct(mean(errs)),
                    "worse_than_none": sum(
                        err > n_err for err, n_err in zip(errs, none_errs, strict=True)
                    ),
                }
            )
        # only 0, 25 and 200 share the 25 biggest wallets as the decomposition group
        for rule, split_wallets in PART_RULES:
            rows = [r["budgets"][bk]["rules"][rule] for r in ordered]
            parts.append(
                {
                    "budget_ratio": float(ratio),
                    "split_wallets": split_wallets,
                    "measured_big_25": round_pct(mean([row["part_group"] for row in rows])),
                    "measured_rest": round_pct(mean([row["part_rest"] for row in rows])),
                    "true_big_25": round_pct(mean([row["true_part_group"] for row in rows])),
                    "true_rest": round_pct(mean([row["true_part_rest"] for row in rows])),
                }
            )
    return {"total_wallets": total_wallets, "points": points, "parts": parts}


def export_early(map_dir, partial_path, out_path):
    map_dir = Path(map_dir)
    decision_map = []
    seed_count = None
    for wallets, filename in MAP_FILES:
        payload = json.loads((map_dir / filename).read_text(encoding="utf-8"))
        results = payload["results"]
        seed_count = len(results) if seed_count is None else seed_count
        if len(results) != seed_count:
            raise ValueError(f"seed count mismatch in {filename}")
        for ratio in BUDGET_RATIOS:
            decision_map.append(build_decision_row(wallets, ratio, results))

    partial_data = json.loads(Path(partial_path).read_text(encoding="utf-8"))
    if len(partial_data["results"]) != seed_count:
        raise ValueError("seed count mismatch in partial results")

    auctions = partial_data["config"]["traffic"]["auctions_per_day"]
    output = {
        "version": 1,
        "source": f"Early simulator results, {seed_count} markets, {auctions:,} auctions a day",
        "seeds": seed_count,
        "ship_threshold_pct": round_pct(SHIP_THRESHOLD),
        "decision_map": decision_map,
        "partial_split": build_partial_split(partial_data),
    }
    out_file = Path(out_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    out_file.write_text(json.dumps(output, indent=1), encoding="utf-8")
    return output


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--map", required=True)
    p.add_argument("--partial", required=True)
    p.add_argument("--out", required=True)
    args = p.parse_args(argv)
    export_early(args.map, args.partial, args.out)


if __name__ == "__main__":
    main()
