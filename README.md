# Ad-Auction Interference Simulator

**Can an A/B test tell you to ship a change that actually loses money?** In an ad marketplace it can, because treatment and control spend the same advertiser budgets.

This project simulates an ad auction market, computes the true effect of a new ranking model, and measures how often four experiment designs (Naive user-level, Advertiser Cluster, Switchback, Budget-Split) lead to the wrong launch decision as budgets get tight.

> **Status: design stage.** The simulator is not written yet. The only runnable code is a small feasibility check, `scripts/toy_check.py`, and its tests.

## Early signal

From the toy check (first-price pacing equilibrium, 100 advertisers, 50,000 auctions, 3 seeds, no confidence intervals). Numbers are revenue lift of treatment over control.

| Budgets | True effect | Naive A/B says | Budget-Split says |
| :--- | :--- | :--- | :--- |
| Loose | +6.74% | +6.91% | +6.81% |
| Medium | **-3.57%** | **+5.36%** | -3.07% |
| Tight | 0.00% | +5.16% | +0.02% |

With medium budgets the naive test recommends shipping a model that lowers revenue.

```powershell
python scripts/toy_check.py
```

Install with `pip install -r requirements.txt`. The script takes a few minutes.

## Architecture

```mermaid
flowchart LR
    cfg["config.yaml"] --> sim["Simulator<br/>market, traffic, router,<br/>pacing, auction"]
    sim --> data[("Parquet<br/>metrics")]
    data --> ana["Analytics<br/>ground truth vs 4 designs"]
    ana --> out["Report and static demo"]
```

Full diagrams: [docs/system-architecture.md](docs/system-architecture.md).

## Planned deliverables

- A reproducible simulator driven by `config.yaml`.
- A technical report explaining why each design works or fails.
- A one-page static demo: pick a budget level and a design, compare the truth with what the experiment reports.

## Start here

- [ROADMAP.md](ROADMAP.md): setup, reading list, weekly tasks and branches (Vietnamese).
- [docs/project-plan.md](docs/project-plan.md): what, why and who does what (Vietnamese).
- [docs/system-architecture.md](docs/system-architecture.md): market model, experiment designs, data contracts (Vietnamese).
- [reference/README.md](reference/README.md): the papers this builds on.

## Layout

| Path | Purpose |
| :--- | :--- |
| `configs/` | Experiment scenarios |
| `engine/` | Simulator, traffic, treatment router, metrics writer, runner |
| `algorithms/` | Market generator, auction, pacing |
| `analytics/` | Ground truth, estimators, inference, plots |
| `scripts/` | Feasibility check and utilities |
| `tests/` | Unit and integration tests |
| `report/` | Technical report |
| `web/` | Static demo, deployed with GitHub Pages (planned) |
| `data/` | Simulation output (not tracked) |
