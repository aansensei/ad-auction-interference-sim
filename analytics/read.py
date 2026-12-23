from pathlib import Path

import duckdb
import numpy as np

UNITS = ("day", "user_bucket", "adv_segment")
METRICS = ("revenue", "clicks")
PERIOD_FILTERS = {"experiment": "day >= 0", "pre": "day < 0"}


def metrics_path(root, design, budget, seed):
    return (
        Path(root)
        / f"design={design}"
        / f"budget={budget}"
        / f"seed={seed}"
        / "metrics.parquet"
    )


def unit_totals(path, unit, metric="revenue", period="experiment", days=None):
    """Return sorted unit ids and (2, units) arrays of metric and auction sums by arm."""
    if unit not in UNITS:
        raise ValueError(f"unknown unit: {unit}")
    if metric not in METRICS:
        raise ValueError(f"unknown metric: {metric}")
    if period not in PERIOD_FILTERS:
        raise ValueError(f"unknown period: {period}")

    where = PERIOD_FILTERS[period]
    if days is not None:
        if period != "experiment":
            raise ValueError("days can only be used with period='experiment'")
        if isinstance(days, bool) or not isinstance(days, int) or days < 1:
            raise ValueError(f"days must be an integer >= 1, got {days!r}")
        where = f"{where} AND day < {days}"
    if unit == "adv_segment":
        # drop -1: no winner means no segment
        where = f"{where} AND adv_segment >= 0"

    # DuckDB sums BIGINT into HUGEINT, cast back so counts stay int64
    query = (
        f"SELECT CAST({unit} AS BIGINT) AS unit_id, arm, "
        f"CAST(SUM({metric}) AS DOUBLE) AS metric_sum, "
        f"CAST(SUM(auctions) AS BIGINT) AS auction_sum "
        f"FROM read_parquet(?) "
        f"WHERE {where} "
        f"GROUP BY {unit}, arm"
    )
    with duckdb.connect() as con:
        cols = con.execute(query, [str(path)]).fetchnumpy()

    raw_unit = np.asarray(cols["unit_id"], dtype=np.int64)
    arm = np.asarray(cols["arm"], dtype=np.int64)
    if len(arm) and not np.isin(arm, (0, 1)).all():
        raise ValueError(f"arm must be 0 or 1: {path}")

    # missing (arm, unit) cells stay 0 after indexing into zero arrays
    unit_ids, idx = np.unique(raw_unit, return_inverse=True)
    y = np.zeros((2, len(unit_ids)), dtype=np.float64)
    n = np.zeros((2, len(unit_ids)), dtype=np.int64)
    y[arm, idx] = np.asarray(cols["metric_sum"], dtype=np.float64)
    n[arm, idx] = np.asarray(cols["auction_sum"], dtype=np.int64)
    return unit_ids, y, n
