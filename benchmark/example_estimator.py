import duckdb
import numpy as np
from scipy import stats

QUERY = """
SELECT
    SUM(CASE WHEN arm = 1 THEN revenue END) / SUM(CASE WHEN arm = 1 THEN auctions END) AS t,
    SUM(CASE WHEN arm = 0 THEN revenue END) / SUM(CASE WHEN arm = 0 THEN auctions END) AS c
FROM read_parquet(?)
WHERE day >= 0
GROUP BY day
HAVING SUM(CASE WHEN arm = 1 THEN auctions END) > 0
   AND SUM(CASE WHEN arm = 0 THEN auctions END) > 0
ORDER BY day
"""


def estimate(metrics, design):
    with duckdb.connect() as con:
        cols = con.execute(QUERY, [str(metrics)]).fetchnumpy()
    t = np.asarray(cols["t"], dtype=np.float64)
    c = np.asarray(cols["c"], dtype=np.float64)
    if np.any((t <= 0) | (c <= 0)):
        raise ValueError("each paired day needs positive revenue in both arms")
    d = np.log(t / c)
    if len(d) < 2:
        raise ValueError(f"need at least 2 days with both arms, got {len(d)}")
    mean = float(np.mean(d))
    se = float(np.std(d, ddof=1) / np.sqrt(len(d)))
    half = float(stats.t.ppf(0.975, len(d) - 1)) * se
    return (
        float(np.exp(mean) - 1.0),
        float(np.exp(mean - half) - 1.0),
        float(np.exp(mean + half) - 1.0),
    )
