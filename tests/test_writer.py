import numpy as np
import pyarrow.parquet as pq

from engine.writer import MetricsWriter


def rows(n, revenue):
    return {
        "day": np.zeros(n, dtype=np.int64),
        "hour": np.full(n, 3),
        "arm": np.ones(n, dtype=np.int8),
        "user_bucket": np.full(n, 7),
        "adv_segment": np.full(n, 2),
        "revenue": np.full(n, revenue),
        "clicks": np.ones(n, dtype=np.int32),
    }


def test_sums_rows_with_same_key_across_chunks(tmp_path):
    path = tmp_path / "x" / "metrics.parquet"
    w = MetricsWriter(path)
    w.add(rows(3, 0.5))
    w.add(rows(2, 1.0))
    w.close()
    t = pq.read_table(path)
    assert t.num_rows == 1
    row = t.to_pylist()[0]
    assert row["auctions"] == 5
    assert row["revenue"] == 3.5
    assert row["clicks"] == 5


def test_schema_matches_architecture_doc(tmp_path):
    path = tmp_path / "metrics.parquet"
    w = MetricsWriter(path)
    w.add(rows(1, 1.0))
    w.close()
    types = {f.name: str(f.type) for f in pq.read_table(path).schema}
    assert types == {
        "day": "int16",
        "hour": "int8",
        "arm": "int8",
        "user_bucket": "int16",
        "adv_segment": "int16",
        "auctions": "int64",
        "revenue": "double",
        "clicks": "int64",
    }
