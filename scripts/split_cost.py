"""What a budget split costs while nothing changes.

python -m scripts.split_cost --seeds 50 --workers 6 --out data/split_cost/numbers.json

Both arms are identical, so any gap between the split run and the 1 wallet run comes from
cutting each daily budget into 2 wallets. A stopped run continues where it was.
"""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from scipy import stats

from engine.runner import make_config
from engine.simulator import run_experiment
from scripts.aa_test import make_aa_cfg

# budget as a multiple of what the advertiser spends with no limit
RATIOS = ("0.4", "0.7", "0.9", "1.0", "1.1", "1.3", "2.0")
# auctions a day at ratio 1.0, next to the 100,000 of the main market
TRAFFIC = (25_000, 400_000)
TRAFFIC_SEEDS = 10


def market_of(cfg, per_day):
    """The whole market grows or shrinks: users move with auctions."""
    users = cfg["market"]["num_users"] * per_day // cfg["traffic"]["auctions_per_day"]
    return {
        **cfg,
        "market": {**cfg["market"], "num_users": users},
        "traffic": {**cfg["traffic"], "auctions_per_day": per_day},
    }


def split_gap(cfg, ratio, seed):
    """Revenue of the split run over revenue of the 1 wallet run, minus 1, test days only."""
    revenue = {}
    for design in ("global_control", "budget_split"):
        out = run_experiment(make_config(cfg, design, ratio, seed))
        revenue[design] = float(out["revenue"][out["day"] >= 0].sum())
    return revenue["budget_split"] / revenue["global_control"] - 1.0


def cases(cfg, seeds):
    """(auctions a day, ratio, seed) for the ratio sweep and the traffic sweep."""
    base = cfg["traffic"]["auctions_per_day"]
    sweep = [(base, ratio, seed) for ratio in RATIOS for seed in range(seeds)]
    return sweep + [(n, "1.0", seed) for n in TRAFFIC for seed in range(min(seeds, TRAFFIC_SEEDS))]


def run_case(cfg, per_day, ratio, seed):
    return split_gap(market_of(cfg, per_day), ratio, seed)


def summarize(done):
    """Mean gap and its 95% range for every (auctions a day, ratio)."""
    cells = {}
    for key, gap in done.items():
        per_day, ratio, _ = key.split("|")
        cells.setdefault((int(per_day), ratio), []).append(gap)
    out = []
    for (per_day, ratio), gaps in sorted(cells.items()):
        mean = float(np.mean(gaps))
        half = (
            float(stats.t.ppf(0.975, len(gaps) - 1) * np.std(gaps, ddof=1) / np.sqrt(len(gaps)))
            if len(gaps) > 1
            else None
        )
        out.append({"per_day": per_day, "ratio": ratio, "seeds": len(gaps), "gap": mean,
                    "half_width": half})
    return out


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--seeds", type=int, default=50)
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--out", default="data/split_cost/numbers.json")
    a = p.parse_args(argv)

    cfg = make_aa_cfg()
    out = Path(a.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    done = {}
    if out.exists():
        saved = json.loads(out.read_text(encoding="utf-8"))
        if saved["config"] == cfg:
            done = saved["gaps"]
    todo = [c for c in cases(cfg, a.seeds) if "|".join(map(str, c)) not in done]
    with ProcessPoolExecutor(a.workers) as pool:
        jobs = {pool.submit(run_case, cfg, *case): case for case in todo}
        for i, job in enumerate(as_completed(jobs), start=1):
            done["|".join(map(str, jobs[job]))] = job.result()
            table = summarize(done)
            out.write_text(
                json.dumps({"config": cfg, "gaps": done, "table": table}), encoding="utf-8"
            )
            print(f"{i}/{len(todo)} done", flush=True)
    for t in summarize(done):
        half = "" if t["half_width"] is None else f" +- {t['half_width']:.3%}"
        print(f"{t['per_day']:>7d} a day, budget {t['ratio']}: {t['gap']:+.3%}{half} "
              f"({t['seeds']} markets)")


if __name__ == "__main__":
    main()
