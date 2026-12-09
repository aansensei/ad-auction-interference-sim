# Ad-Auction & Network Interference Simulator

A high-throughput ad auction simulator that quantifies the bias that budget-driven network interference (SUTVA violations) introduces into A/B tests, and compares four industry experiment designs: Naive user-level, Advertiser Cluster, Switchback, and Budget-Split.

## Research question

When a new ranking algorithm raises true CTR, how do the bias and variance of the four designs change as the market moves from budget-abundant to budget-constrained?

Because the simulator is ours, we can run 100% Global Treatment and 100% Global Control to obtain the ground truth effect, which is never observable in production.

## Layout

| Path | Purpose |
| :--- | :--- |
| `configs/` | Experiment scenarios (loose, medium, tight budget) |
| `engine/` | Simulation loop, traffic generation, treatment router, Parquet writer, CLI |
| `algorithms/` | Market generator (low-rank SVD), FPA/GSP, pacing, bid shading, calibration |
| `analytics/` | Ground truth, SRM check, estimators, CUPED, bootstrap, plots |
| `tests/` | Deterministic replay, auction math, SRM sanity |
| `report/` | Final technical report and figures |
| `docs/` | Project plan, system architecture and data contracts |
| `reference/` | Anchor papers |
| `data/` | Simulation output (Hive-partitioned Parquet, not tracked) |

## Contracts

The simulator and the analytics suite only talk through two contracts, defined in [docs/system-architecture.md](docs/system-architecture.md):

1. `config.yaml` as the input of a run.
2. `auction_logs.parquet` (11 columns, partitioned by `exp_id` and `seed`) as the output.

Module boundaries: `analytics/` reads only from `data/` and never imports from `engine/` or `algorithms/`. `algorithms/` exposes pure functions and classes and does no file I/O.

## Reproducibility

Every random source draws from a branch of one `master_seed`, so the same config yields identical output on any machine. The target is `make reproduce` regenerating every table in the report.

## References

See [reference/README.md](reference/README.md).
