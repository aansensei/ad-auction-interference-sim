# Can you trust an A/B test when both groups spend from the same wallet?

An Nguyen and Toan Nguyen

> **Status:** the method is written, the results are not in yet. They need advertiser budgets in the simulator, then 50 seeds. Until then the only numbers here are an early signal from a small model.

## 1. Question

An ad platform has a new model that predicts clicks. It runs an A/B test: half of the visitors get the new model, half keep the old one. Both halves are paid for by the same advertisers, out of the same daily budgets.

If the new model bids higher, its half can spend money that the old half would have spent later that day. The new half looks better, the old half looks worse, and the platform as a whole may have earned nothing extra.

This is a known problem (Basse et al., 2016; Liu et al., 2021). We ask a narrower question: **how often does each kind of test lead to the wrong launch decision, and at which budget level?** Johari et al. (2024) study the same kind of question for other marketplaces.

## 2. What we compare

We simulate the same market twice, once with everyone on the old model and once with everyone on the new one. The difference is the **true lift** in revenue per auction. A real platform never sees this number. Then we run each test on that same market and compare.

| Design | What is randomized | Unit for the error bars |
| :--- | :--- | :--- |
| Naive A/B | Visitors. Budgets are shared | 100 groups of visitors |
| Budget-Split (Liu et al., 2021) | Visitors, and every budget is split between the two arms | 100 groups of visitors |
| Switchback (Bojinov et al., 2023) | Blocks of 1, 4 or 12 hours. The whole market switches | Days |
| Advertiser Cluster | Groups of advertisers that rarely compete | Advertiser groups |

Each budget level is a multiple of what advertisers would spend with no limit: loose is 2.0, medium is 1.0, tight is 0.4.

## 3. How we measure

**Lift.** For Naive, Budget-Split and Switchback, with $Y_a$ the revenue and $N_a$ the auctions of arm $a$:

$$\hat\ell = \log\frac{Y_1 / N_1}{Y_0 / N_0}, \qquad \text{lift} = e^{\hat\ell} - 1$$

Advertiser Cluster also divides by each arm's revenue from the 7 days before the test, because the two groups of advertisers do not start out equal.

**Error bars.** Auctions of the same visitor are not independent, so we never count auctions as the sample size. The standard error comes from differences between whole units (last column above), and the 95% range uses a t distribution with degrees of freedom from the number of units.

**Decision.** Launch when the low end of the 95% range is above +0.5%. The right decision is to launch when the true lift is above +0.5%. A test can be wrong in two ways:

- **Wrong launch:** it says launch, and the true lift is too small or negative.
- **Missed launch:** it says wait, and the true lift was worth having.

Each seed is a different market, so the wrong decision rate is a share of simulated markets. Its interval is a Wilson interval.

## 4. Results

<!-- results start -->
No results yet. This part is written by the command in section 7.
<!-- results end -->

### Early signal from a small model

Average revenue lift over 3 seeds, no error bars. Entry R-001 in the [results log](../roadmap/results.md).

| Budget | True lift | Naive A/B says | Budget-Split says |
| :--- | ---: | ---: | ---: |
| Loose | +6.74% | +6.91% | +6.81% |
| Medium | **-3.57%** | **+5.36%** | -3.07% |
| Tight | 0.00% | +5.16% | +0.02% |

With medium budgets, Naive A/B points to a gain while revenue falls. The full simulator has to show this again before we call it a result. Liu et al. (2021) did not see the sign flip in their own tests, so we treat it as a hypothesis.

## 5. Why budgets matter: the pacing equilibrium

An advertiser $i$ values a click at $v_i$ and has a daily budget $B_i$. With predicted click probability $p_{ij}$ in auction $j$, it bids

$$b_{ij} = \mu_i \, v_i \, p_{ij}, \qquad 0 < \mu_i \le 1$$

The multiplier $\mu_i$ shades every bid down so the money lasts. In a first-price auction the highest bid wins and pays its own bid. A set of multipliers is a **first-price pacing equilibrium** (Conitzer et al., 2022) when two things hold:

1. Nobody spends more than their budget.
2. Nobody holds back for no reason: an advertiser who has money left bids in full, $\mu_i = 1$.

This gives three cases to expect:

- **Loose budgets.** Almost every $\mu_i$ is 1. One arm's spending does not limit the other, so Naive A/B should be close to the truth.
- **Tight budgets.** Everyone spends the whole budget under either model. Revenue is $\sum_i B_i$ both times, so the true lift is 0 no matter how good the new model is.
- **Medium budgets.** Some run out and some do not. A new model changes who wins and who runs out, and revenue can move either way.

Naive A/B breaks because $\mu_i$ depends on spending in both arms together. If the new model raises $p_{ij}$ in its arm, that arm bids more, $\mu_i$ falls for every advertiser who is short of money, and the old arm loses auctions it would have won on its own. Budget-Split gives each arm its own $B_i$, so each arm finds its own equilibrium.

## 6. Limits

- The market is simulated. The numbers say nothing about how large the error is at a real company.
- The results hold for the budget levels, competition and auction rules we ran, not for every ad platform.
- Advertisers do not react to the test. They keep the same budget and the same value per click.
- Budget-Split halves every budget. A very small budget may behave differently once it is cut, which Liao et al. (2025) discuss.
- Switchback has few days and Advertiser Cluster has few groups, so both have wide ranges and can miss a real gain.
- Shared budgets misleading an A/B test is not our discovery.

## 7. Reproduce

After a full batch, this writes the table, both charts and `results.json` for the web app:

```powershell
python -m analytics.report --root data --seeds 50 --source "Simulator, leak 0.01" --out report
```

## References

- Basse, G. W., Soufiani, H. A., & Lambert, D. (2016). Randomization and the pernicious effects of limited budgets on auction experiments. In *Proceedings of the 19th International Conference on Artificial Intelligence and Statistics* (Vol. 51, pp. 1412–1420). PMLR. https://proceedings.mlr.press/v51/basse16b.html ([free preprint](https://arxiv.org/abs/1605.09171))
- Bojinov, I., Simchi-Levi, D., & Zhao, J. (2023). Design and analysis of switchback experiments. *Management Science*, *69*(7), 3759–3777. https://doi.org/10.1287/mnsc.2022.4583 ([free preprint](https://arxiv.org/abs/2009.00148))
- Conitzer, V., Kroer, C., Panigrahi, D., Schrijvers, O., Stier-Moses, N. E., Sodomka, E., & Wilkens, C. A. (2022). Pacing equilibrium in first price auction markets. *Management Science*, *68*(12), 8515–8535. https://doi.org/10.1287/mnsc.2022.4310 ([free preprint](https://arxiv.org/abs/1811.07166))
- Johari, R., Li, H., Murthy, A., & Weintraub, G. Y. (2024). *When does interference matter? Decision-making in platform experiments* (arXiv:2410.06580). arXiv. https://doi.org/10.48550/arXiv.2410.06580
- Liao, L., Kroer, C., Leonenkov, S., Schrijvers, O., Shi, L., Stier-Moses, N., & Zhang, C. (2025). Interference among first-price pacing equilibria: A bias and variance analysis. In *The Thirteenth International Conference on Learning Representations*. https://openreview.net/forum?id=6bDJ3CIm5w ([free preprint](https://arxiv.org/abs/2402.07322))
- Liu, M., Mao, J., & Kang, K. (2021). Trustworthy and powerful online marketplace experimentation with budget-split design. In *Proceedings of the 27th ACM SIGKDD Conference on Knowledge Discovery & Data Mining* (pp. 3319–3329). Association for Computing Machinery. https://doi.org/10.1145/3447548.3467193 ([free preprint](https://arxiv.org/abs/2012.08724))
