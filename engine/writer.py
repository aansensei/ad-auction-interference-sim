from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

KEY_TYPES = {
    "day": pa.int16(),
    "hour": pa.int8(),
    "arm": pa.int8(),
    "user_bucket": pa.int16(),
    "adv_segment": pa.int16(),
}
KEYS = list(KEY_TYPES)
INPUT_TYPES = {**KEY_TYPES, "revenue": pa.float64(), "clicks": pa.int64()}


class MetricsWriter:
    def __init__(self, path):
        self.path = Path(path)
        self.chunks = []

    # one row per auction, summed per key at close
    def add(self, columns):
        # cast now so chunks from different callers always concat
        cols = {k: pa.array(columns[k]).cast(t) for k, t in INPUT_TYPES.items()}
        self.chunks.append(pa.table(cols))

    def close(self):
        data = pa.concat_tables(self.chunks)

        # 1 thread => same float sum order every run (deterministic replay)
        agg = data.group_by(KEYS, use_threads=False).aggregate(
            [("revenue", "sum"), ("clicks", "sum"), ("revenue", "count")]
        )
        out = pa.table(
            {
                **{k: agg[k].cast(t) for k, t in KEY_TYPES.items()},
                "auctions": agg["revenue_count"],
                "revenue": agg["revenue_sum"],
                "clicks": agg["clicks_sum"],
            }
        ).sort_by([(k, "ascending") for k in KEYS])

        self.path.parent.mkdir(parents=True, exist_ok=True)
        pq.write_table(out, self.path)
