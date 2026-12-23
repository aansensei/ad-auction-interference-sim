# Ad-Auction Interference Simulator

**Can an A/B test tell you to ship a change that actually loses money?** In an ad marketplace it can, because treatment and control spend the same advertiser budgets.

This project simulates an ad auction market, computes the true effect of a new ranking model, and measures how often four experiment designs (Naive user-level, Advertiser Cluster, Switchback, Budget-Split) lead to the wrong launch decision as budgets get tight.

> **Status: early stage.** The simulator runs auctions but has no budgets yet, so it cannot show the main effect. The numbers below come from a small feasibility check, `scripts/toy_check.py`, and the Same Wallet web app in `frontend/` shows the same numbers.

## The problem

An advertiser has $100 a day. In the test, the new version spends $55 of it and the old version $45. The new version looks 22% better, but the advertiser still spent $100.

Give the new version to everyone and there is nobody left to take from. The gain disappears, and in some markets revenue even falls.

This bias is known (Basse et al., 2016; Liu et al., 2021). What this project adds is an open simulator that compares four designs across budget levels and scores them by how often they lead to the wrong launch decision, a question Johari et al. (2024) study for other marketplaces.

## A story (illustrative, not a real case)

A team trains a better click model. In the A/B test, the new model earns 5% more, so they ship it. A month later, revenue is down.

Nothing was computed wrong. Both halves of the test were spending the same advertiser budgets, so the new model looked good by taking money from the old one. Once everyone used it, there was nobody left to take from.

This project asks which experiment design would have warned them.

## Early signal

From the toy check (first-price pacing equilibrium, Conitzer et al., 2022; 100 advertisers, 50,000 auctions, 3 seeds, no confidence intervals). Numbers are revenue lift of treatment over control.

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

## Designs compared

| Design | How it assigns treatment | Based on |
| :--- | :--- | :--- |
| Naive user-level | Users are split, wallets are shared | Common practice |
| Budget-Split | Users and every advertiser's budget are split | Liu et al. (2021) |
| Switchback | The whole market switches version over time | Bojinov et al. (2023) |
| Advertiser Cluster | Groups of advertisers that rarely compete get different versions | Submarket idea from Liao et al. (2025) |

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

## Cite this project

Nguyen, A., & Nguyen, T. (2026). *Ad-auction interference simulator* [Computer software]. GitHub. https://github.com/aansensei/ad-auction-interference-sim

GitHub also builds APA and BibTeX from [CITATION.cff](CITATION.cff) through "Cite this repository".

## References

APA 7th edition. The note under each source is our own summary of what this project took from it.

- Basse, G. W., Soufiani, H. A., & Lambert, D. (2016). Randomization and the pernicious effects of limited budgets on auction experiments. In *Proceedings of the 19th International Conference on Artificial Intelligence and Statistics* (Vol. 51, pp. 1412–1420). PMLR. https://proceedings.mlr.press/v51/basse16b.html ([free preprint](https://arxiv.org/abs/1605.09171))
  - Budgets can badly bias an auction test, and giving each group its own pot of money reduces that. It is an early form of the split wallet.
- Bojinov, I., Simchi-Levi, D., & Zhao, J. (2023). Design and analysis of switchback experiments. *Management Science*, *69*(7), 3759–3777. https://doi.org/10.1287/mnsc.2022.4583 ([free preprint](https://arxiv.org/abs/2009.00148))
  - A version can keep having an effect after it is switched off, so the length of each time block matters. That is why we compare blocks of 1, 4 and 12 hours.
- Conitzer, V., Kroer, C., Panigrahi, D., Schrijvers, O., Stier-Moses, N. E., Sodomka, E., & Wilkens, C. A. (2022). Pacing equilibrium in first price auction markets. *Management Science*, *68*(12), 8515–8535. https://doi.org/10.1287/mnsc.2022.4310 ([free preprint](https://arxiv.org/abs/1811.07166))
  - When every advertiser paces a budget in first-price auctions, the market settles on one outcome, and it can be computed. Our toy model computes it.
- Johari, R., Li, H., Murthy, A., & Weintraub, G. Y. (2024). *When does interference matter? Decision-making in platform experiments* (arXiv:2410.06580). arXiv. https://doi.org/10.48550/arXiv.2410.06580
  - A biased test does not always lead to a bad decision, and removing bias can make a test less sensitive. So we count wrong decisions, not only bias.
- Liao, L., Kroer, C., Leonenkov, S., Schrijvers, O., Shi, L., Stier-Moses, N., & Zhang, C. (2025). Interference among first-price pacing equilibria: A bias and variance analysis. In *The Thirteenth International Conference on Learning Representations*. https://openreview.net/forum?id=6bDJ3CIm5w ([free preprint](https://arxiv.org/abs/2402.07322))
  - Budgets cut into very small pieces make a test work worse. Testing inside nearly separate submarkets helps, but any leak between them brings some bias back.
- Liu, M., Mao, J., & Kang, K. (2021). Trustworthy and powerful online marketplace experimentation with budget-split design. In *Proceedings of the 27th ACM SIGKDD Conference on Knowledge Discovery & Data Mining* (pp. 3319–3329). Association for Computing Machinery. https://doi.org/10.1145/3447548.3467193 ([free preprint](https://arxiv.org/abs/2012.08724))
  - Splitting both the users and every budget creates two markets that share no money. In their own tests, the usual approach typically overstated the effect.

More related work: [reference/README.md](reference/README.md). How this project differs: [roadmap/references.md](roadmap/references.md) (Vietnamese).
