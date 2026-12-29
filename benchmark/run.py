import argparse
import importlib.util
import json
from pathlib import Path

from analytics.evaluate import find_designs, own_estimator, score


def load_estimator(name):
    if name == "ours":
        return own_estimator
    path = Path(name)
    if not path.is_file():
        raise SystemExit(f"estimator file not found: {path}")
    spec = importlib.util.spec_from_file_location(path.stem, path)
    if spec is None or spec.loader is None:
        raise SystemExit(f"cannot load estimator file: {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    fn = getattr(module, "estimate", None)
    if not callable(fn):
        raise SystemExit(f"estimator file must define a callable estimate(): {path}")
    return fn


def to_row(name, result):
    # percent here, fractions in score(): the web page expects 5.36 for 5.36%
    return {
        "estimator": name,
        "bias_pct": result["bias"] * 100.0,
        "rmse_pct": result["rmse"] * 100.0,
        "ci_coverage": result["coverage"],
        "wrong_decision_rate": result["wrong_rate"],
    }


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--estimator", nargs="+", default=["ours"], help="ours, or files")
    p.add_argument("--root", default="data/benchmark_sample")
    p.add_argument("--budget", default="1.0")
    p.add_argument("--seeds", type=int, default=10)
    p.add_argument("--design", nargs="+", default=None)
    p.add_argument("--out", default=None)
    p.add_argument("--source", default=None)
    a = p.parse_args(argv)

    if a.out and not (a.source and a.source.strip()):
        raise SystemExit("--source is required when --out is given")
    if a.seeds < 1:
        raise SystemExit("need at least 1 seed")

    estimators = {
        "ours" if name == "ours" else Path(name).stem: load_estimator(name) for name in a.estimator
    }
    found = find_designs(a.root, a.budget)
    if not found:
        raise SystemExit(
            f"no runs found in {a.root} for budget={a.budget}; "
            "run python -m benchmark.make_sample to create practice data"
        )
    if a.design:
        missing = [d for d in a.design if d not in found]
        if missing:
            raise SystemExit(
                f"design {', '.join(missing)} not found in {a.root} for budget={a.budget} "
                f"(found: {', '.join(found)})"
            )
        designs = a.design
    else:
        designs = found

    rows = []
    for design in designs:
        for label, estimator in estimators.items():
            r = score(estimator, a.root, design, a.budget, range(a.seeds))
            print(
                f"{label:10s} {r['design']:15s} seeds={r['seeds']} truth={r['mean_truth']:+.4f} "
                f"lift={r['mean_lift']:+.4f} bias={r['bias']:+.4f} (se {r['bias_se']:.4f}) "
                f"rmse={r['rmse']:.4f} cov={r['coverage']:.3f} (se {r['coverage_se']:.3f}) "
                f"wrong={r['wrong_rate']:.3f} (se {r['wrong_rate_se']:.3f})"
            )
            rows.append(to_row(f"{label} on {design}", r))

    if a.out:
        out_path = Path(a.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {"version": 1, "source": a.source, "seeds": a.seeds, "rows": rows}
        out_path.write_text(json.dumps(payload, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
