# Ad-Auction Interference Simulator

**Can an A/B test tell you to ship a change that actually loses money?** In an ad marketplace it can, because treatment and control spend the same advertiser budgets.

This project simulates an ad auction market, computes the true effect of a new ranking model, and measures how often four experiment designs (Naive user-level, Advertiser Cluster, Switchback, Budget-Split) lead to the wrong launch decision as budgets get tight.

> **Status: early stage.** The simulator runs auctions but has no budgets yet, so it cannot show the main effect. The numbers below come from a small feasibility check, `scripts/toy_check.py`, and the Same Wallet web app in `frontend/` shows the same numbers.

## The problem

An advertiser has $100 a day. In the test, the new version spends $55 of it and the old version $45. The new version looks 22% better, but the advertiser still spent $100.

Give the new version to everyone and there is nobody left to take from. The gain disappears, and in some markets revenue even falls.

## A story (illustrative, not a real case)

A team trains a better click model. In the A/B test, the new model earns 5% more, so they ship it. A month later, revenue is down.

Nothing was computed wrong. Both halves of the test were spending the same advertiser budgets, so the new model looked good by taking money from the old one. Once everyone used it, there was nobody left to take from.

This project asks which experiment design would have warned them.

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

## Web app

Play a launch decision game, or check your own test for moved money. Needs Node.js.

```powershell
cd frontend
npm ci
npm run dev
```

## Architecture

```mermaid
flowchart LR
    cfg["config.yaml"] --> sim["Simulator<br/>market, traffic, router,<br/>pacing, auction"]
    sim --> data[("Parquet<br/>metrics")]
    data --> ana["Analytics<br/>ground truth vs 4 designs"]
    ana --> out["Report and static demo"]
```

Full diagrams: [roadmap/system-architecture.md](roadmap/system-architecture.md).

## Planned deliverables

- A reproducible simulator driven by `config.yaml`.
- A technical report explaining why each design works or fails.
- An experiment service (FastAPI, Postgres job queue, workers) that runs simulations on request.
- A static web app: play "Ship or not?", check whether your own A/B test can be trusted, or pick a test design before you run one.
- A benchmark that scores your own estimator against the known truth.

## Start here

- [roadmap/README.md](roadmap/README.md): setup, goals, weekly tasks and branches (Vietnamese). **Read this first.**
- [roadmap/glossary.md](roadmap/glossary.md): every term explained with one worked example (Vietnamese).
- [roadmap/references.md](roadmap/references.md): what each paper contributes and how inference is done (Vietnamese).
- [roadmap/project-plan.md](roadmap/project-plan.md): what, why and who does what (Vietnamese).
- [roadmap/system-architecture.md](roadmap/system-architecture.md): market model, experiment designs, data contracts (Vietnamese).
- [reference/README.md](reference/README.md): the papers this builds on.

## Layout

| Path | Purpose |
| :--- | :--- |
| `roadmap/` | Plan, architecture, glossary, task list for both people |
| `reference/` | Papers and per-role reading guides |
| `configs/` | Experiment scenarios |
| `engine/` | Simulator, traffic, treatment router, metrics writer, runner |
| `algorithms/` | Market generator, auction, pacing |
| `analytics/` | Ground truth, estimators, inference, plots |
| `benchmark/` | Script and guide to score an estimator against known truth |
| `service/` | Experiment service: API and worker (planned) |
| `scripts/` | Feasibility check and utilities |
| `tests/` | Unit and integration tests |
| `report/` | Technical report |
| `frontend/` | Static web app, to be deployed on Vercel |
| `data/` | Simulation output (not tracked) |
