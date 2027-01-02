# Same Wallet

An ad auction A/B test simulator that shows when shared advertiser budgets make experiments pick the wrong winner.

<picture>
  <source media="(max-width: 600px)" srcset=".github/images/main-finding-phone.svg">
  <img src=".github/images/main-finding.svg" width="100%" alt="Fifty cards, one per simulated market, that turn over. All 50 usual A/B tests said launch. All 50 launches were wrong: the test said +4.95% on average and the truth was −1.91%. With a split budget, 0 of 50 were wrong.">
</picture>

*One card is one simulated market at medium budgets, from the usual A/B test to the truth to the split-budget test.*

<picture>
  <source media="(max-width: 600px)" srcset=".github/images/shared-wallet-phone.svg">
  <img src=".github/images/shared-wallet.svg" width="100%" alt="One advertiser with $100 a day. The new version takes $55 of it and the old one keeps $45. The A/B test reports +22.2%, but the market gained $0.">
</picture>

When both versions spend from the same wallet, one can look better simply by taking money from the other. Shared budgets misleading A/B tests is a known problem, not our discovery (Basse et al., 2016; Liu et al., 2021).

## What we found

Change in revenue per auction, averaged over 50 simulated markets. Each market has 50,000 users, 200 advertisers and 100,000 auctions a day, tested for 14 days.

| Budgets | True effect | Naive A/B says | Budget-Split says | Naive wrong calls | Budget-Split wrong calls |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Loose | +5.91% | +6.03% | +5.86% | 0 of 50 | 0 of 50 |
| Medium | **-1.91%** | **+4.95%** | -1.40% | **50 of 50** | 0 of 50 |
| Tight | +0.02% | +4.76% | +0.02% | **50 of 50** | 0 of 50 |

- At medium budgets, the usual A/B test recommends a change that loses money in all 50 markets. At tight budgets, it reports a gain that is almost entirely absent.
- Switchback also makes 49 or 50 wrong calls out of 50 at these budget levels. A longer test does not fix the pattern here.
- Budget-Split makes no wrong call in this table. At medium budgets its estimates are still biased upward by 0.51 percentage points, and its 95% range holds the truth 70% of the time.
- With uneven budgets, the medium case instead has a true gain of 1.59%; launching is right in 42 of 50 markets. The budget-setting rule matters.

![Share of wrong launch decisions for six tests at three budget levels. At medium and tight budgets, Naive A/B and Switchback are wrong 98% to 100% of the time. Budget-Split and Advertiser Cluster are never wrong there.](report/figures/decisions.png)

See the [full report](report/README.md#4-results) and [results log](roadmap/results.md) for uncertainty, the A/A check, and the runs behind each number.

## What you can do here

- **Play:** make launch decisions and see what the market really earned.
- **Check and Plan:** check your own test for signs of moved money, explore daily budgets and compare experiment designs.
- **Research:** read the methods, inspect the simulated results and score a custom estimator using the [benchmark](benchmark/README.md).

The web app is live at [same-wallet.pages.dev](https://same-wallet.pages.dev). To run it on your own computer, use the steps below.

## Designs compared

| Design | How it assigns treatment | Based on |
| :--- | :--- | :--- |
| Naive user-level | Users are split, wallets are shared | Common practice |
| Budget-Split | Users and every advertiser's budget are split | Liu et al. (2021) |
| Switchback | The whole market switches version over time | Bojinov et al. (2023) |
| Advertiser Cluster | Groups of advertisers that rarely compete get different versions | Submarket idea from Liao et al. (2025) |

## How it is built

![Two metro routes share one simulator. Site: made up market, simulator, analytics, website reading saved numbers. Service: setup API, Postgres queue, worker, same simulator, results with revenue lift per auction and range if available.](.github/images/architecture.svg)

The service runs on your own computer. It is not online, and this website does not call it. The website reads the saved results of the batch simulations.

Full diagrams: [roadmap/system-architecture.md](roadmap/system-architecture.md).

## Run it

From the repository root, with Python 3.11:

```powershell
python -m pip install -r requirements.txt
python scripts/toy_check.py
```

This runs the small model, not the full results above. See the [results log](roadmap/results.md) to reproduce the main runs and the [benchmark guide](benchmark/README.md) to try your own estimator.

To open the local website (Node.js required):

```powershell
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. To run the experiment service, see the [service architecture and setup](roadmap/system-architecture.md) and [API](service/api.py).

From the repository root, regenerate the README pictures or run the Python tests:

```powershell
python -m scripts.readme_pictures
python -m pytest -q
```

## What works today

| Part | State |
| :--- | :--- |
| Simulator | Market, traffic, first-price auction, budgets, pacing, treatment and split wallets |
| Analytics | Estimators, confidence intervals, sample ratio check, batch runner and report |
| Research | Main runs, uneven budgets, test length, A/A check, wrong-call map, click model and estimator benchmark |
| Website | Live at [same-wallet.pages.dev](https://same-wallet.pages.dev), with saved numbers and sources for each chart |
| Experiment service | Local FastAPI, Postgres queue and worker; not hosted |

## What this does not claim

- The market is simulated. The numbers say nothing about how large the error is at a real company.
- 50 of 50 means this kind of market, with these budgets. It is not the error rate of A/B tests in general.
- Advertisers keep the same budget and the same value per click during the test.
- Shared budgets misleading an A/B test is not our discovery. See [References](#references).
- The Check page gives a warning sign from four revenue numbers. It cannot prove that money was moved.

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
| `service/` | Experiment service: API, job queue and worker |
| `scripts/` | Feasibility check and utilities |
| `tests/` | Unit and integration tests |
| `report/` | Technical report: method, main table, charts, limits |
| `frontend/` | Static web app, on Cloudflare Pages |
| `data/` | Simulation output (not tracked) |

For more background: [project roadmap](roadmap/README.md), [glossary](roadmap/glossary.md), [research notes](roadmap/references.md) and [reading guides](reference/README.md).

## Authors

| | Studies | Built so far | Next |
| :--- | :--- | :--- | :--- |
| **An Nguyen**<br/>[GitHub](https://github.com/aansensei) · [Portfolio](https://aansensei.dev) | Data Science and Economics | Market and traffic, treatment router, estimators and inference, click model, benchmark, report, web app, map of wrong calls, deployment | Stretch goals in the roadmap |
| **Toan Nguyen**<br/>[GitHub](https://github.com/kitgcoat118) | Computer Science and Mathematics | Auction, simulator, budgets and pacing, batch runner, experiment service | Reproduce script, service limits and deploy |

## Cite this project

Nguyen, C. T. A., & Nguyen, K. T. (2026). *Same Wallet: An ad auction A/B test simulator* [Computer software]. GitHub. https://github.com/aansensei/ad-auction-interference-sim

GitHub also builds APA and BibTeX from [CITATION.cff](CITATION.cff) through "Cite this repository".

## License

[MIT](LICENSE). You may use, change and share the code and documents if you keep the copyright notice. The license does not cover work by other people, such as the paper in `reference/papers/`, the profile pictures and company names. The [disclaimer](DISCLAIMER.md) also applies.

## Disclaimer

A student project for learning and research. The data is simulated, nothing here is professional advice, and everything is provided as is, without warranty. Read the full [disclaimer](DISCLAIMER.md) before you rely on it.

## Built with

A stubborn faith that this would actually work. And these:

| Part | Tools |
| --- | --- |
| Idea, plan and architecture | Roadmap and reading guides in Markdown, a GitHub Projects board, Mermaid diagrams |
| Market simulator | <img src=".github/images/tech/python.svg" width="16" height="16" align="absmiddle" alt=""> Python&nbsp;3.11, <img src=".github/images/tech/numpy.svg" width="16" height="16" align="absmiddle" alt=""> NumPy, runs spread over several processes |
| Data | <img src=".github/images/tech/parquet.svg" width="16" height="16" align="absmiddle" alt=""> Parquet with <img src=".github/images/tech/pyarrow.svg" width="16" height="16" align="absmiddle" alt=""> PyArrow, <img src=".github/images/tech/duckdb.svg" width="16" height="16" align="absmiddle" alt=""> DuckDB, <img src=".github/images/tech/json.svg" width="16" height="16" align="absmiddle" alt=""> JSON |
| Statistics and figures | <img src=".github/images/tech/numpy.svg" width="16" height="16" align="absmiddle" alt=""> NumPy, <img src=".github/images/tech/scipy.svg" width="16" height="16" align="absmiddle" alt=""> SciPy, <img src=".github/images/tech/matplotlib.svg" width="16" height="16" align="absmiddle" alt=""> Matplotlib |
| Experiment service (runs locally) | <img src=".github/images/tech/fastapi.svg" width="16" height="16" align="absmiddle" alt=""> FastAPI, Uvicorn, <img src=".github/images/tech/pydantic.svg" width="16" height="16" align="absmiddle" alt=""> Pydantic, <img src=".github/images/tech/postgresql.svg" width="16" height="16" align="absmiddle" alt=""> PostgreSQL with psycopg |
| Web app | <img src=".github/images/tech/react.svg" width="16" height="16" align="absmiddle" alt=""> React, <img src=".github/images/tech/typescript.svg" width="16" height="16" align="absmiddle" alt=""> TypeScript, <img src=".github/images/tech/vite.svg" width="16" height="16" align="absmiddle" alt=""> Vite, <img src=".github/images/tech/react-router.svg" width="16" height="16" align="absmiddle" alt=""> React&nbsp;Router, <img src=".github/images/tech/motion.svg" width="16" height="16" align="absmiddle" alt=""> Motion, <img src=".github/images/tech/d3.svg" width="16" height="16" align="absmiddle" alt=""> D3&nbsp;scales, KaTeX, Inter |
| Tests and code checks | <img src=".github/images/tech/pytest.svg" width="16" height="16" align="absmiddle" alt=""> pytest, HTTPX, <img src=".github/images/tech/ruff.svg" width="16" height="16" align="absmiddle" alt=""> Ruff, <img src=".github/images/tech/vitest.svg" width="16" height="16" align="absmiddle" alt=""> Vitest, <img src=".github/images/tech/playwright.svg" width="16" height="16" align="absmiddle" alt=""> Playwright, axe |
| Automation and hosting | <img src=".github/images/tech/github-actions.svg" width="16" height="16" align="absmiddle" alt=""> GitHub&nbsp;Actions, <img src=".github/images/tech/cloudflare-pages.svg" width="16" height="16" align="absmiddle" alt=""> Cloudflare&nbsp;Pages, Wrangler |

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
