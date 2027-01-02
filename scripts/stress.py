"""Does the split cost and the choice between designs survive a harsher market?

python -m scripts.stress --seeds 20 --workers 5

peaky: the busiest hour has 30 times the traffic of the quietest one, not 3 times.
big: the 10 advertisers with the most valuable clicks (5%) are worth 12 times more.
A stopped run continues where it was.
"""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np

from algorithms.market import generate_market
from engine import simulator, traffic
from engine.runner import BUDGETS, DEFAULT_CFG
from scripts import decision_map
from scripts.aa_test import make_aa_cfg
from scripts.decision_map import SHIP_THRESHOLD, TESTS, run_case
from scripts.money import money
from scripts.split_cost import split_gap

KINDS = ("peaky", "big")
RATIOS = ("0.4", "0.9", "1.0", "1.1", "2.0")
PEAK_OVER_QUIET = 30
BIG_SHARE, BIG_FACTOR = 0.05, 12

_NORMAL = (traffic.HOURLY_SHARE, simulator.ELAPSED, simulator.generate_market)
# the saved batches keep the mixed change apart, here it runs together with the other 2
CHANGES = {"mixed": {}, **decision_map.CHANGES}


def peaky_hours():
    """Share of daily traffic per hour, same peak and quiet hours as the normal curve."""
    wave = np.sin(2 * np.pi * (np.arange(24) - 14) / 24)
    shape = np.exp(np.log(PEAK_OVER_QUIET) / 2 * wave)
    return shape / shape.sum()


def big_market(cfg, rng):
    market = generate_market(cfg, rng)
    top = np.argsort(market.value)[-max(1, int(len(market.value) * BIG_SHARE)):]
    market.value[top] *= BIG_FACTOR
    return market


def apply(kind):
    """Set the simulator of this process to 1 kind of market. Any other name means normal."""
    traffic.HOURLY_SHARE, simulator.ELAPSED, simulator.generate_market = _NORMAL
    if kind == "peaky":
        traffic.HOURLY_SHARE = peaky_hours()
        # the pacer plans spending along the traffic curve, so it sees the same curve
        per_hour = simulator.SLOTS_PER_DAY // 24
        simulator.ELAPSED = np.cumsum(np.repeat(traffic.HOURLY_SHARE, per_hour)) / per_hour
    elif kind == "big":
        simulator.generate_market = big_market


def run_job(kind, what, budget, seed):
    apply(kind)
    decision_map.CHANGES = CHANGES
    if what == "split":
        return split_gap(make_aa_cfg(), budget, seed)
    return run_case(DEFAULT_CFG, "exact", budget, seed)


def jobs_for(seeds):
    """Ordered by seed, so the first markets are complete early."""
    return [
        (kind, what, budget, seed)
        for seed in range(seeds)
        for kind in KINDS
        for what, budgets in (("split", RATIOS), ("tests", BUDGETS))
        for budget in budgets
    ]


def normal_results(seeds, split_path, tests_path):
    """The same markets in the normal simulator, read from the finished batches."""
    gaps = json.loads(Path(split_path).read_text(encoding="utf-8"))["gaps"]
    per_day = DEFAULT_CFG["traffic"]["auctions_per_day"]
    done = {
        f"normal|split|{r}|{s}": gaps[f"{per_day}|{r}|{s}"]
        for r in RATIOS
        for s in range(seeds)
    }
    rows = json.loads(Path(tests_path).read_text(encoding="utf-8"))["rows"]
    for row in rows:
        if row["wallets"] == "exact" and row["seed"] < seeds:
            done.setdefault(f"normal|tests|{row['budget']}|{row['seed']}", []).append(row)
    return done


def mean_2se(values):
    """Mean of 1 number per market and 2 standard errors around it."""
    v = np.asarray(values, dtype=float)
    return [float(v.mean()), float(2 * v.std(ddof=1) / np.sqrt(len(v))) if len(v) > 1 else 0.0]


def paired(done, kind):
    """Differences taken inside each market, so market to market luck drops out."""
    seeds = sorted({int(k.split("|")[-1]) for k in done if k.startswith(f"{kind}|")})
    out = {}
    gaps = [
        done[f"{kind}|split|1.1|{s}"] - done[f"{kind}|split|0.9|{s}"]
        for s in seeds
        if f"{kind}|split|1.1|{s}" in done and f"{kind}|split|0.9|{s}" in done
    ]
    if gaps:
        out["gap_1.1_minus_0.9"] = mean_2se(gaps)
    for days in (28, 365):
        diffs = []
        for s in seeds:
            rows = [
                r
                for k, v in done.items()
                if k.startswith(f"{kind}|tests|") and k.endswith(f"|{s}")
                for r in v
            ]
            if rows:
                split, naive = (money(rows, d, days) for d in ("budget_split", "naive_user"))
                diffs.append((split - naive).mean())
        if diffs:
            out[f"split_minus_naive_{days}"] = mean_2se(diffs)
    return out


def summarize(done):
    """Split cost per budget level and decisions per design, for every kind of market."""
    out = {"split": [], "tests": [], "paired": {}}
    for kind in ("normal", *KINDS):
        out["paired"][kind] = paired(done, kind)
        for ratio in RATIOS:
            gaps = [v for k, v in done.items() if k.startswith(f"{kind}|split|{ratio}|")]
            if gaps:
                out["split"].append(
                    {"kind": kind, "ratio": ratio, "seeds": len(gaps), "gap": float(np.mean(gaps))}
                )
        rows = [r for k, v in done.items() if k.startswith(f"{kind}|tests|") for r in v]
        if not rows:
            continue
        truth = np.array([r["truth"] for r in rows])
        good, bad = truth > SHIP_THRESHOLD, truth < -SHIP_THRESHOLD
        for design in TESTS:
            ship = np.array([r[design]["low"] for r in rows]) > SHIP_THRESHOLD
            missed = [r["budget"] for r, s, g in zip(rows, ship, good, strict=True) if g and not s]
            half = [(r[design]["high"] - r[design]["low"]) / 2 for r in rows]
            out["tests"].append(
                {
                    "kind": kind,
                    "design": design,
                    "tests": len(rows),
                    "good": int(good.sum()),
                    "bad": int(bad.sum()),
                    "bad_shipped": int((ship & bad).sum()),
                    "good_missed": len(missed),
                    "missed_at": {b: missed.count(b) for b in BUDGETS},
                    "half_width": float(np.mean(half)),
                    "money_28": float(money(rows, design, 28).mean()),
                    "money_365": float(money(rows, design, 365).mean()),
                }
            )
    return out


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=20)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--out", default="data/stress/numbers.json")
    p.add_argument("--normal-split", default="data/split_cost/numbers.json")
    p.add_argument("--normal-tests", default="data/money_map/numbers.json")
    a = p.parse_args(argv)

    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    done = json.loads(out.read_text(encoding="utf-8"))["done"] if out.exists() else {}
    normal = normal_results(a.seeds, a.normal_split, a.normal_tests)
    todo = [j for j in jobs_for(a.seeds) if "|".join(map(str, j)) not in done]
    with ProcessPoolExecutor(a.workers) as pool:
        jobs = {pool.submit(run_job, *job): job for job in todo}
        for i, future in enumerate(as_completed(jobs), start=1):
            done["|".join(map(str, jobs[future]))] = future.result()
            table = summarize(normal | done)
            out.write_text(json.dumps({"done": done, "table": table}), encoding="utf-8")
            print(f"{i}/{len(todo)} done", flush=True)
    table = summarize(normal | done)
    for t in table["split"]:
        print(
            f"{t['kind']:7s} budget {t['ratio']}: split cost {t['gap']:+.3%} "
            f"({t['seeds']} markets)"
        )
    for t in table["tests"]:
        print(
            f"{t['kind']:7s} {t['design']:14s} bad shipped {t['bad_shipped']:3d} of {t['bad']}, "
            f"good missed {t['good_missed']:3d} of {t['good']}, "
            f"money 28d {t['money_28']:+.2%}, 365d {t['money_365']:+.2%}, "
            f"interval half width {t['half_width']:.2%}, missed by budget {t['missed_at']}"
        )
    for kind, values in table["paired"].items():
        for name, (mean, err) in values.items():
            print(f"{kind:7s} {name}: {mean:+.3%} +- {err:.3%}")


if __name__ == "__main__":
    main()
