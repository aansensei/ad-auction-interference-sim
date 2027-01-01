"""Do 1 run that a worker has claimed. The API never calls this."""

import logging
import tempfile
from pathlib import Path

import numpy as np

from analytics.estimators import SWITCHBACK_DESIGNS, estimate
from analytics.inference import interval
from engine.simulator import run_experiment
from engine.writer import MetricsWriter

log = logging.getLogger(__name__)


def daily_totals(columns):
    """1 row per day and arm. Days below 0 are before the experiment, arm 1 is the new version."""
    keys = np.stack([columns["day"], columns["arm"]])
    groups, idx = np.unique(keys, axis=1, return_inverse=True)
    idx = idx.ravel()
    auctions = np.bincount(idx)
    revenue = np.bincount(idx, weights=columns["revenue"])
    clicks = np.bincount(idx, weights=columns["clicks"])
    return [
        {
            "day": int(day),
            "arm": int(arm),
            "auctions": int(auctions[i]),
            "revenue": float(revenue[i]),
            "clicks": int(clicks[i]),
        }
        for i, (day, arm) in enumerate(groups.T)
    ]


def measure(path, design):
    """Lift in revenue per auction w/ its 95% interval, or the reason there is none.

    A run w/o a lift is still a good run: a tiny one can have too few units to compare.
    """
    if design in ("global_control", "global_treatment"):
        return {"estimate": None, "no_estimate_reason": "everyone is in the same arm"}
    if design == "switchback":
        # estimate() wants a folder name, but treats every window length the same: units are days
        design = SWITCHBACK_DESIGNS[0]
    try:
        est = estimate(path, design)
    except ValueError as e:
        return {"estimate": None, "no_estimate_reason": str(e)}
    low, high = interval(est)
    if not np.isfinite([est.lift, low, high]).all():
        return {"estimate": None, "no_estimate_reason": "too little data for an interval"}
    return {"estimate": {"lift": est.lift, "low": low, "high": high}, "no_estimate_reason": None}


def execute(store, run):
    """Returns False if the run was given to another worker in the meantime."""
    try:
        columns = run_experiment(run.config)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "metrics.parquet"
            writer = MetricsWriter(path)
            writer.add(columns)
            writer.close()
            results = measure(path, run.config["experiment"]["design"])
            metrics = path.read_bytes()
        results["rows"] = daily_totals(columns)
    except Exception as e:
        # no second try: the same seed gives the same error
        log.exception("run %s failed", run.id)
        return store.fail(run, f"{type(e).__name__}: {e}")
    return store.finish(run, results, metrics)
