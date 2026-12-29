# Same Wallet

**An ad auction A/B test simulator.** By [An Nguyen](https://github.com/aansensei) and [Toan Nguyen](https://github.com/kitgcoat118).

**Can an A/B test tell you to ship a change that actually loses money?** In an ad marketplace it can, because treatment and control spend the same advertiser budgets.

This project simulates an ad auction market, computes the true effect of a new ranking model, and measures how often four experiment designs (Naive user-level, Advertiser Cluster, Switchback, Budget-Split) lead to the wrong launch decision as budgets get tight.

> **Status:** the main run is done: 50 simulated markets, 4 designs, 3 budget levels. The web app is not online yet.

<picture>
  <source media="(max-width: 600px)" srcset=".github/images/main-finding-phone.svg">
  <img src=".github/images/main-finding.svg" width="100%" alt="Fifty cards, one per simulated market, that turn over. All 50 usual A/B tests said launch. All 50 launches were wrong: the test said +4.95% on average and the truth was −1.91%. With a split budget, 0 of 50 were wrong.">
</picture>

*One card is one simulated market at medium budgets. Each one turns from what the usual A/B test said, to the truth, to what a split budget says.*

## The problem

Picture a team that trains a better click model. In the A/B test it earns 5% more, so they ship it. A month later, revenue is down, and nothing was computed wrong.

Here is what happened. An advertiser has $100 a day. In the test, the new version spends $55 of it and the old version $45. The new version looks 22% better, but the advertiser still spent $100. Give the new version to everyone and there is nobody left to take from. The gain disappears, and in some markets revenue even falls.

<picture>
  <source media="(max-width: 600px)" srcset=".github/images/shared-wallet-phone.svg">
  <img src=".github/images/shared-wallet.svg" width="100%" alt="One advertiser with $100 a day. The new version takes $55 of it and the old one keeps $45. The A/B test reports +22.2%, but the market gained $0.">
</picture>

(The team is made up. The bias is known: Basse et al., 2016; Liu et al., 2021.) This project adds an open simulator that compares four experiment designs across budget levels and scores them by how often they lead to the wrong launch decision, a question Johari et al. (2024) study for other marketplaces.

## Results

Change in revenue when the new version replaces the old one, averaged over 50 simulated markets. Each market has 50,000 users, 200 advertisers and 100,000 auctions a day, tested for 14 days.

| Budgets | True effect | Naive A/B says | Budget-Split says | Naive wrong calls | Budget-Split wrong calls |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Loose | +5.91% | +6.03% | +5.86% | 0 of 50 | 0 of 50 |
| Medium | **-1.91%** | **+4.95%** | -1.40% | **50 of 50** | 0 of 50 |
| Tight | +0.02% | +4.76% | +0.02% | **50 of 50** | 0 of 50 |

- **With medium budgets, the naive test launches a change that loses money, in all 50 markets.**
- With tight budgets it reports a gain of almost 5% that does not exist. Almost all of the budget money is spent either way.
- A longer test does not fix it. With medium or tight budgets, the naive test is wrong in 10 of 10 markets after 7, 14 and 28 days (separate 28-day runs, entry R-014 in the results log).
- Switching the whole market back and forth over time does not fix it: 49 or 50 wrong calls of 50 at both levels.
- Giving each version its own half of every budget made no wrong call here. It still reads 0.5 points too high at medium budgets, so its 95% range holds the truth only 70% of the time there.

![Share of wrong launch decisions for six tests at three budget levels. At medium and tight budgets, Naive A/B and Switchback are wrong 98% to 100% of the time. Budget-Split and Advertiser Cluster are never wrong there.](report/figures/decisions.png)

**The loss depends on how budgets are set.** Here each budget equals what the advertiser spent under the old version, times a level. We also ran 50 markets with uneven budgets and the same total money. Medium budgets then give a true gain of 1.59% on average. Naive A/B reads +5.06%, and launching is the right call in 42 of 50 markets. Budget-Split never launches a bad change there, but it misses 9 good ones. At tight budgets, Naive A/B is wrong 50 of 50 times either way.

**The tests stay quiet when nothing changes.** With two identical versions, all six tests read close to 0. Only 1 of 15,150 tests said launch.

Full table with error bars: [report](report/README.md#4-results). Where each number comes from: entries R-011, R-015 and R-016 in the [results log](roadmap/results.md).

## What this does not claim

- The market is simulated. The numbers say nothing about how large the error is at a real company.
- 50 of 50 means this kind of market, with these budgets. It is not the error rate of A/B tests in general.
- Advertisers keep the same budget and the same value per click during the test.
- Shared budgets misleading an A/B test is not our discovery. See [References](#references).
- The Check page gives a warning sign from four revenue numbers. It cannot prove that money was moved.

## Who it is for

| You | What you can do here |
| :--- | :--- |
| Run ads or launch features | See what daily budget makes your month's money last, play "Ship or not?", or check whether a test you already ran may only have moved money |
| Design experiments | Compare the four designs in the [results](report/README.md#4-results) before you start a test |
| Build estimators | Score your own against a known truth with the [benchmark](benchmark/README.md) |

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
    cfg["Config"] --> sim["Simulator<br/>market, traffic, router,<br/>pacing, auction"]
    sim --> data[("Parquet<br/>metrics")]
    data --> ana["Analytics<br/>ground truth vs 4 designs"]
    ana --> out["Report and web app"]
```

Full diagrams: [roadmap/system-architecture.md](roadmap/system-architecture.md).

## What works today

| Part | State |
| :--- | :--- |
| Market, traffic, treatment assignment, first-price auction | Works |
| Advertiser budgets, pacing, and split wallets for Budget-Split | Works |
| Estimators for the four designs, confidence intervals, sample ratio check | Works, used in the main run |
| Click model (matrix factorization) as the new version, in place of a made up lift | Works, early numbers from 10 markets |
| [Benchmark](benchmark/README.md) that scores your own estimator against a known truth | Works, with scores from 50 markets |
| Web app: a launch game, a check for your own test, a daily budget page, a planner and the research | Runs locally. Each chart names the run behind it |
| Batch runner | Works, 1,200 runs for the main table |
| [Technical report](report/README.md): method, main table, charts, limits | Has the main results |
| Numbers by test length for the Plan page | Works, 10 markets |
| Main table with uneven budgets | Works, 50 markets |
| Test with two identical versions (A/A) | Works, 50 markets |
| Map of wrong calls by budget and kind of change | Early version, 10 markets. The full one is **next** |
| Experiment service (FastAPI, Postgres job queue, workers) | Planned |

## Run it

Python 3.11, the version CI runs.

```powershell
pip install -r requirements.txt
```

A quick look at the problem on a small model. It takes a few minutes.

```powershell
python scripts/toy_check.py
```

The main results: 1,200 runs, about 2 hours with 5 workers and 11 GB of disk. Runs that are already done are skipped, so you can stop and continue.

```powershell
python -m engine.runner --root data/official --seeds 50 --workers 5
python -m analytics.report --root data/official --seeds 50 --source "Full simulator" --out report
```

The moving pictures in this README, drawn from the data files of the web app:

```powershell
python -m scripts.readme_pictures
```

The benchmark, on practice data with a fixed 5% effect:

```powershell
python -m benchmark.make_sample --seeds 10
python -m benchmark.run --estimator benchmark/example_estimator.py
```

The web app. It needs Node.js.

```powershell
cd frontend
npm ci
npm run dev
```

The tests:

```powershell
python -m pytest -q
```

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
| `configs/` | Experiment scenarios (empty for now) |
| `engine/` | Simulator, traffic, treatment router, metrics writer |
| `algorithms/` | Market generator, auction, click models |
| `analytics/` | Ground truth, estimators, inference, export for the Plan page and the report |
| `benchmark/` | Script and guide to score an estimator against known truth |
| `service/` | Experiment service: API and worker (planned) |
| `scripts/` | Feasibility check and utilities |
| `tests/` | Unit and integration tests |
| `report/` | Technical report. Results wait for budgets |
| `frontend/` | Static web app, to be deployed on Cloudflare |
| `data/` | Simulation output (not tracked) |

## Disclaimer

A student project for learning and research. The data is simulated, nothing here is professional advice, and everything is provided as is, without warranty. Read the full [disclaimer](DISCLAIMER.md) before you rely on it.

## Authors

| | Studies | Built so far | Next |
| :--- | :--- | :--- | :--- |
| **An Nguyen**<br/>[GitHub](https://github.com/aansensei) · [Portfolio](https://aansensei.dev) | Data Science and Economics | Market and traffic, treatment router, estimators and inference, click model, benchmark, report, web app | Map of wrong calls, deploy |
| **Toan Nguyen**<br/>[GitHub](https://github.com/kitgcoat118) | Computer Science and Mathematics | Auction, simulator, budgets and pacing, batch runner | Experiment service |

## Cite this project

Nguyen, C. T. A., & Nguyen, K. T. (2026). *Same Wallet: An ad auction A/B test simulator* [Computer software]. GitHub. https://github.com/aansensei/ad-auction-interference-sim

GitHub also builds APA and BibTeX from [CITATION.cff](CITATION.cff) through "Cite this repository".

## License

[MIT](LICENSE). You may use, change and share the code and documents if you keep the copyright notice. The license does not cover work by other people, such as the paper in `reference/papers/`, the profile pictures and company names. The [disclaimer](DISCLAIMER.md) also applies.

## References

APA 7th edition. The note under each source is our own summary of what this project took from it.

- Badanidiyuru, A. (2026). *Model monotonicity in autobidding auctions: When do better predictions lead to better outcomes?* (arXiv:2605.31036). arXiv. https://doi.org/10.48550/arXiv.2605.31036
  - When advertisers have budgets, a better prediction model can lower revenue. How often that happens in simulated markets is left open, and we measure whether an A/B test would notice.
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
