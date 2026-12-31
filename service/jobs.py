"""Do 1 queued run. The API never calls this: the worker (C13) will."""

import logging

import numpy as np

from engine.simulator import run_experiment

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


def execute(store, run_id):
    store.start(run_id)
    try:
        results = daily_totals(run_experiment(store.get(run_id).config))
    except Exception as e:
        log.exception("run %s failed", run_id)
        store.fail(run_id, f"{type(e).__name__}: {e}")
        return
    store.finish(run_id, results)
