import argparse
from pathlib import Path

import numpy as np

from analytics.estimators import estimate
from analytics.ground_truth import true_lift
from analytics.inference import SHIP_THRESHOLD, interval
from analytics.read import metrics_path

GLOBAL_DESIGNS = ("global_control", "global_treatment")


def _require_file(path):
    if not path.exists():
        raise FileNotFoundError(f"missing metrics file: {path}")
    return path


def _rate_se(rate, n):
    return float(np.sqrt(rate * (1.0 - rate) / n))


def _unpack(result, design, seed):
    try:
        lift, low, high = (float(v) for v in result)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{design} seed={seed}: expected 3 numbers (lift, low, high)") from exc
    if not np.isfinite([lift, low, high]).all():
        raise ValueError(f"{design} seed={seed}: values must be finite, got {(lift, low, high)}")
    if low > high:
        raise ValueError(f"{design} seed={seed}: ci_low ({low}) > ci_high ({high})")
    return lift, low, high


def own_estimator(metrics, design, days=None):
    est = estimate(metrics, design, days=days)
    low, high = interval(est)
    return est.lift, low, high


def score(estimator, root, design, budget, seeds):
    """Score an estimator against per-seed ground truth over the given seed ids."""
    seed_list = list(seeds)
    if not seed_list:
        raise ValueError("need at least 1 seed")

    truths = []
    lifts = []
    covered = []
    ships = []
    for seed in seed_list:
        est_path = _require_file(metrics_path(root, design, budget, seed))
        t_path = _require_file(metrics_path(root, "global_treatment", budget, seed))
        c_path = _require_file(metrics_path(root, "global_control", budget, seed))
        # same seed and budget: each seed is its own market
        truth = true_lift(t_path, c_path)
        lift, low, high = _unpack(estimator(est_path, design), design, seed)
        truths.append(truth)
        lifts.append(lift)
        covered.append(low <= truth <= high)
        ships.append(low > SHIP_THRESHOLD)

    truths = np.asarray(truths, dtype=np.float64)
    lifts = np.asarray(lifts, dtype=np.float64)
    errors = lifts - truths
    ships = np.asarray(ships)
    should_ship = truths > SHIP_THRESHOLD
    k = len(seed_list)
    bias_se = float(np.std(errors, ddof=1) / np.sqrt(k)) if k > 1 else float("nan")
    coverage = float(np.mean(covered))
    wrong_rate = float(np.mean(ships != should_ship))
    return {
        "design": design,
        "seeds": k,
        "mean_truth": float(np.mean(truths)),
        "mean_lift": float(np.mean(lifts)),
        "bias": float(np.mean(errors)),
        "bias_se": bias_se,
        "rmse": float(np.sqrt(np.mean(errors**2))),
        "coverage": coverage,
        "coverage_se": _rate_se(coverage, k),
        "wrong_rate": wrong_rate,
        "wrong_rate_se": _rate_se(wrong_rate, k),
        # the 2 ways to be wrong, they add up to wrong_rate
        "false_ship_rate": float(np.mean(ships & ~should_ship)),
        "missed_ship_rate": float(np.mean(~ships & should_ship)),
    }


def evaluate(root, design, budget, seeds):
    return score(own_estimator, root, design, budget, seeds)


def find_designs(root, budget):
    return sorted(
        d.name.removeprefix("design=")
        for d in Path(root).glob("design=*")
        if (d / f"budget={budget}").is_dir()
        and d.name.removeprefix("design=") not in GLOBAL_DESIGNS
    )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--root", default="data")
    p.add_argument("--budget", default="1.0")
    p.add_argument("--seeds", type=int, default=10)
    a = p.parse_args()
    designs = find_designs(a.root, a.budget)
    if not designs:
        raise SystemExit(f"no runs found in {a.root} for budget={a.budget}")
    for design in designs:
        r = evaluate(a.root, design, a.budget, range(a.seeds))
        print(
            f"{r['design']:15s} seeds={r['seeds']} truth={r['mean_truth']:+.4f} "
            f"lift={r['mean_lift']:+.4f} bias={r['bias']:+.4f} (se {r['bias_se']:.4f}) "
            f"rmse={r['rmse']:.4f} cov={r['coverage']:.3f} (se {r['coverage_se']:.3f}) "
            f"wrong={r['wrong_rate']:.3f} (se {r['wrong_rate_se']:.3f})"
        )


if __name__ == "__main__":
    main()
