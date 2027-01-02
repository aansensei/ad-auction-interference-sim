"""Export and check the saved findings without running the simulator."""

import json
from pathlib import Path

from scripts import money, split_cost, stress

ROOT = Path(__file__).resolve().parents[1]
NAMES = {
    "naive_user": "Naive A/B",
    "budget_split": "Budget-Split",
    "cluster": "Advertiser Cluster",
    "switchback_4h": "Switchback, 4 hours",
}
MARKETS = {"normal": "Normal", "peaky": "Sharp peaks", "big": "Large advertisers"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def percent(value, digits=2):
    return float(f"{value * 100:.{digits}f}")


def tables(section):
    """Read consecutive Markdown table rows, omitting alignment rows."""
    result, table = [], []
    for line in section.splitlines():
        if line.startswith("|"):
            row = [s.strip() for s in line.strip("|").split("|")]
            if not all(set(s) <= {":", "-", " "} for s in row):
                table.append(row)
        elif table:
            result.append(table)
            table = []
    if table:
        result.append(table)
    return result


def check(actual, expected, label):
    if actual != expected:
        raise ValueError(f"{label}: saved runs give {actual}, report gives {expected}")


def report_tables(report):
    sections = [
        "### What does a split wallet cost?",
        "### When is testing worth its cost?",
        "### Does it hold in a harsher market?",
    ]
    return [tables(report.split(title, 1)[1].split("\n### ", 1)[0].split("\n## ", 1)[0])
            for title in sections]


def number_cells(row):
    return [float(cell.rstrip("%")) for cell in row[1:]]


def export(data, report):
    split_tables, money_tables, stress_tables = report_tables(report)
    split = read(data / "split_cost/numbers.json")
    raw_path = data / "money_map/numbers.json"
    batch = read(raw_path)
    rows = batch["rows"]
    harsh = read(data / "stress/numbers.json")
    summary = split_cost.summarize(split["gaps"])
    base = split["config"]["traffic"]["auctions_per_day"]
    budget = [{"level": float(x["ratio"]), "lostPct": percent(-x["gap"]), "markets": x["seeds"]}
              for x in summary if x["per_day"] == base]
    sizes = [{"auctions": x["per_day"], "lostPct": percent(-x["gap"]), "markets": x["seeds"]}
             for x in summary if x["ratio"] == "1.0"]
    check([x["level"] for x in budget], number_cells(split_tables[0][0]), "Budget levels")
    check([x["lostPct"] for x in budget], number_cells(split_tables[0][1]), "Split cost")
    check([x["auctions"] for x in sizes],
          [int(x.replace(",", "")) for x in split_tables[1][0][1:]], "Market sizes")
    check([x["lostPct"] for x in sizes], number_cells(split_tables[1][1]), "Split cost by size")
    check([x["markets"] for x in budget], [50] * len(budget), "Budget sweep markets")
    check([x["markets"] for x in sizes], [10, 50, 10], "Size sweep markets")
    truth = money.money(rows, "ship_all", money.HORIZONS[0])
    good, bad = truth > money.SHIP_THRESHOLD, truth < -money.SHIP_THRESHOLD
    check([len(rows), int(good.sum()), int(bad.sum())], [900, 342, 252], "Money sample")
    check(len({r["seed"] for r in rows}), 50, "Money markets")
    values = {}
    thresholds = {}
    for design in (*NAMES, "ship_all"):
        values[design] = []
        if design != "ship_all":
            thresholds[design] = []
        for horizon in money.HORIZONS:
            value = money.money(rows, design, horizon)
            values[design].append(percent(value.mean()))
            if design != "ship_all":
                diff = value - truth
                thresholds[design].append(int(percent(money.break_even(
                    diff[good].mean(), diff[bad].mean()), 0)))
        label = NAMES.get(design, "Launch everything untested")
        check(values[design], number_cells(next(r for r in money_tables[0] if r[0] == label)),
              f"{label} money")
        if design != "ship_all":
            check(thresholds[design],
                  number_cells(next(r for r in money_tables[1] if r[0] == label)),
                  f"{label} break even")
    cases = [
        ("budget", "2.0"), ("budget", "1.0"), ("budget", "0.4"),
        ("wallets", "exact"), ("wallets", "uneven"), ("change", "mixed"),
        ("change", "even"), ("change", "small_up"),
    ]
    for (key, value), row in zip(cases, money_tables[2][1:], strict=True):
        group = [r for r in rows if r[key] == value]
        diffs = [percent((money.money(group, "budget_split", days)
                          - money.money(group, "naive_user", days)).mean(), 3)
                 for days in (money.HORIZONS[0], money.HORIZONS[-1])]
        check(diffs, number_cells(row), row[0])
    done = stress.normal_results(20, data / "split_cost/numbers.json", raw_path) | harsh["done"]
    result = stress.summarize(done)
    markets = []
    for kind, label in MARKETS.items():
        splits = [x for x in result["split"] if x["kind"] == kind]
        check([percent(-x["gap"]) for x in splits],
              number_cells(next(r for r in stress_tables[0] if r[0] == label)), label + " cost")
        check([x["seeds"] for x in splits], [20] * len(splits), label + " seeds")
        tests = [x for x in result["tests"] if x["kind"] == kind]
        ordered = sorted(
            (r for k, records in done.items() if k.startswith(f"{kind}|tests|")
             for r in records),
            key=lambda r: (r["seed"], float(r["budget"]), r["change"]),
        )
        good_rows = [r for r in ordered if r["truth"] > stress.SHIP_THRESHOLD]
        bad_rows = [r for r in ordered if r["truth"] < -stress.SHIP_THRESHOLD]
        decisions = {}
        col = stress_tables[1][0].index(label)
        for x in tests:
            name = NAMES[x["design"]]
            cell = next(r for r in stress_tables[1] if r[0] == name)[col]
            check([x["bad_shipped"], x["good_missed"]], [int(n) for n in cell.split("/")],
                  label + " " + name)
            check([x["good"], x["bad"]],
                  [int(n) for n in stress_tables[1][-1][col].split(" and ")], label + " good/bad")
            check(x["tests"], 180, label + " tests")
            design = x["design"]
            bad_marks = [r[design]["low"] > stress.SHIP_THRESHOLD for r in bad_rows]
            good_marks = [r[design]["low"] <= stress.SHIP_THRESHOLD for r in good_rows]
            check([sum(bad_marks), sum(good_marks)], [x["bad_shipped"], x["good_missed"]],
                  label + " " + name + " individual decisions")
            decisions[x["design"]] = {
                "badShipped": x["bad_shipped"], "goodMissed": x["good_missed"],
                "badMarks": bad_marks, "goodMarks": good_marks,
            }
        markets.append({"id": kind, "label": label, "markets": splits[0]["seeds"],
                        "tests": tests[0]["tests"], "good": tests[0]["good"],
                        "bad": tests[0]["bad"],
                        "decisions": decisions})
    return {
        "split": {"baseAuctions": base, "budget": budget, "sizes": sizes},
        "money": {"tests": len(rows), "good": int(good.sum()), "bad": int(bad.sum()),
                  "markets": len({r["seed"] for r in rows}), "horizons": list(money.HORIZONS),
                  "breakEven": thresholds, "revenuePct": values},
        "stress": markets,
        "decisionThresholdPct": percent(stress.SHIP_THRESHOLD),
        "designs": [{"id": key, "label": value} for key, value in NAMES.items()],
    }


def main():
    findings = export(ROOT / "data", (ROOT / "report/README.md").read_text(encoding="utf-8"))
    path = ROOT / "frontend/public/data/findings.json"
    path.write_text(json.dumps(findings, indent=2) + "\n", encoding="utf-8")
    print(f"Verified all three findings tables and case comparisons; "
          f"wrote {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
