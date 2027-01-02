# Can you trust an A/B test when both groups spend from the same wallet?

Cao Thien An Nguyen and Khanh Toan Nguyen

> **In short:** when advertisers run short of money, a normal A/B test launched the wrong change in 50 of 50 simulated markets. Splitting every budget in two made no wrong call. How much money the change really makes depends on how budgets are set.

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

Each budget level is a multiple of what the advertiser would spend under the old model with no limit: loose is 2.0, medium is 1.0, tight is 0.4.

**The market.** 50,000 users, 200 advertisers in 20 categories, 100,000 first-price auctions a day, 7 days before the test and 14 test days. Bids are corrected every 15 minutes so the daily budget lasts. The new model changes each advertiser's predicted clicks by its own amount, between -10% and +20%. 50 seeds give 50 different markets.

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
Source: Full simulator, 50 seeds.

| Budget | Design | True lift | Bias | RMSE | 95% range holds the truth | Wrong launch | Missed launch | Wrong decision |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Loose | Naive A/B | +5.91% | +0.12% (se 0.04%) | 0.33% | 98% | 0% | 0% | **0%** (0% to 7%) |
| Loose | Budget-Split | +5.91% | -0.05% (se 0.05%) | 0.33% | 98% | 0% | 0% | **0%** (0% to 7%) |
| Loose | Switchback, 1 hour | +5.91% | +0.04% (se 0.01%) | 0.08% | 94% | 0% | 0% | **0%** (0% to 7%) |
| Loose | Switchback, 4 hours | +5.91% | +0.03% (se 0.01%) | 0.07% | 96% | 0% | 0% | **0%** (0% to 7%) |
| Loose | Switchback, 12 hours | +5.91% | +0.01% (se 0.01%) | 0.07% | 92% | 0% | 0% | **0%** (0% to 7%) |
| Loose | Advertiser Cluster | +5.91% | +4.22% (se 0.21%) | 4.47% | 50% | 0% | 2% | **2%** (0% to 10%) |
| Medium | Naive A/B | -1.91% | +6.86% (se 0.11%) | 6.90% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Medium | Budget-Split | -1.91% | +0.51% (se 0.03%) | 0.54% | 70% | 0% | 0% | **0%** (0% to 7%) |
| Medium | Switchback, 1 hour | -1.91% | +6.72% (se 0.10%) | 6.76% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Medium | Switchback, 4 hours | -1.91% | +6.16% (se 0.10%) | 6.20% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Medium | Switchback, 12 hours | -1.91% | +5.18% (se 0.11%) | 5.24% | 0% | 98% | 0% | **98%** (90% to 100%) |
| Medium | Advertiser Cluster | -1.91% | -0.61% (se 0.08%) | 0.82% | 94% | 0% | 0% | **0%** (0% to 7%) |
| Tight | Naive A/B | +0.02% | +4.74% (se 0.14%) | 4.83% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Tight | Budget-Split | +0.02% | -0.00% (se 0.01%) | 0.10% | 100% | 0% | 0% | **0%** (0% to 7%) |
| Tight | Switchback, 1 hour | +0.02% | +4.59% (se 0.12%) | 4.67% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Tight | Switchback, 4 hours | +0.02% | +4.30% (se 0.13%) | 4.39% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Tight | Switchback, 12 hours | +0.02% | +3.85% (se 0.15%) | 3.99% | 0% | 100% | 0% | **100%** (93% to 100%) |
| Tight | Advertiser Cluster | +0.02% | -0.02% (se 0.01%) | 0.05% | 94% | 0% | 0% | **0%** (0% to 7%) |

![Wrong decision rate of each design at each budget level](figures/decisions.png)

![Bias of each design at each budget level](figures/bias.png)
<!-- results end -->

### Check: two identical versions

We also ran an A/A test across 50 markets where both arms used the exact same version, so the true lift is 0. Naive A/B, the three Switchbacks and Advertiser Cluster reuse one simulation per market with 20 label draws each (1,000 tests per budget), while Budget-Split runs its own simulation once per market (50 tests per budget). Every design stays near 0, holds 0 in 93.4% to 100.0% of 95% ranges, and only 1 of 15,150 tests says launch (`switchback_4h` at tight budgets, seed 34). A launch needs the whole range above +0.5%, not just above 0, so it should be rare here.

| Budget | Design | Tests | Mean lift (se) | Spread / reported SE | Holds 0 (95% range) | Launches |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Loose (2.0) | Naive A/B | 1,000 | +0.010% (0.009) | 1.00 | 95.6% (94.5% to 96.7%) | 0 |
| Medium (1.0) | Naive A/B | 1,000 | +0.010% (0.009) | 1.00 | 95.5% (94.4% to 96.6%) | 0 |
| Medium (1.0) | Switchback, 4 hours | 1,000 | -0.001% (0.002) | 0.97 | 95.4% (94.2% to 96.6%) | 0 |
| Medium (1.0) | Advertiser Cluster | 1,000 | +0.004% (0.005) | 1.06 | 95.9% (94.6% to 97.2%) | 0 |
| Medium (1.0) | Budget-Split | 50 | -0.019% (0.023) | 0.53 | 100.0% (92.9% to 100.0%) | 0 |
| Tight (0.4) | Budget-Split | 50 | -0.010% (0.014) | 0.32 | 100.0% (92.9% to 100.0%) | 0 |

For Budget-Split at medium budgets, the error bars are not too narrow: the actual spread is 0.53 times the reported error, and the 95% range holds 0 in all 50 markets (Wilson 92.9% to 100.0%). So the 70% rate in the main table is not caused by narrow error bars; it reflects the +0.51 point bias in that design. Notice the reported error stays near 0.31% at all three budgets while the actual spread falls as money gets tight; a likely reason is that once wallets run dry, both halves earn close to the same fixed sum. We did not test that cause on its own.

### What the table says

- **Naive A/B** is close to the truth with loose budgets. At medium budgets the true lift is negative in every market (from -2.72% to -1.22%), and the test reports a gain in every one (from +2.81% to +7.52%). At tight budgets it reports +4.76% when nothing changes.
- **Switchback** has the same problem, a little smaller with longer blocks. The new version spends money early in the day that the old version would have had later. This explanation fits the pattern, but we have not tested it on its own.
- **Budget-Split** made no wrong decision in 150 tests. Its weak spot is medium budgets: it reads 0.51 points too high, in all 50 markets, so the 95% range holds the truth 70% of the time instead of 95%.
- **Advertiser Cluster** made one wrong decision in 150 tests, but its number is not reliable. At loose budgets it reads 4.22 points too high.

A wrong decision rate of 0% means 0 of 50. The true rate could still be as high as 7%.

### Does it depend on how budgets are set?

Yes, at medium budgets. In the main table each budget equals past spending times a level. We also ran 50 markets where each budget is moved off from that by a random amount (`budget_noise` 0.5), keeping total budget money the same.

| Budget | True lift | Naive A/B says | Budget-Split says | Naive wrong | Budget-Split wrong |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Loose | +4.90% | +5.84% | +4.85% | 0 of 50 | 0 of 50 |
| Medium | +1.59% | +5.06% | +1.58% | 8 of 50 | 9 of 50 |
| Tight | +0.02% | +4.82% | +0.02% | 50 of 50 | 0 of 50 |

At medium budgets the true lift is positive in 46 of 50 markets (from -0.65% to +4.33%), and above +0.5% in 42 of 50.

The naive test still overstates the gain at every budget level: by +0.95 points at loose (26% coverage), +3.47 points at medium (0% coverage), and +4.79 points at tight (0% coverage). Switchback (1, 4 and 12 hours) has the same bias: +0.50 to +0.83 points at loose (0% to 6% coverage), +2.61 to +3.33 points at medium (0% coverage, 8 of 50 wrong launches), and +3.84 to +4.61 points at tight (0% coverage, 50 of 50 wrong launches).

At medium budgets, Budget-Split actually has a slightly higher total wrong-decision rate than Naive A/B (18%, 9 of 50, vs 16%, 8 of 50), but the mistakes are completely different. Budget-Split is unbiased (bias -0.01%, 98% coverage) and makes 0 wrong launches; all 9 of its errors are missed launches, on true gains from +0.72% to +1.67%. Naive A/B makes 0 missed launches only because it always overstates the gain, which causes 8 wrong launches. Advertiser Cluster misses a good launch in 38 of 50 markets (76%) at medium budgets and 7 of 50 (14%) at loose budgets.

At tight budgets, Naive A/B and Switchback are wrong in 50 of 50 markets either way, while Budget-Split and Advertiser Cluster are wrong in 0 of 50. So the sign flip at medium budgets is real with matched budgets and mostly gone with uneven ones. Liu et al. (2021) did not see a sign flip in their own tests either.

### When does each test make the wrong call?

The main table uses one kind of change: some advertisers gain, some lose, at random. We ran two more on the same 50 markets. In one, every advertiser's click rate rises 5%. In the other, the same mixed changes are handed out by size, so the smallest advertisers gain and the biggest lose.

![Wrong calls with matched budgets](figures/map_matched.png)

![Wrong calls with uneven budgets](figures/map_uneven.png)

- **Tight budgets fool Naive A/B and Switchback, if the change looks good.** With an even or mixed change they launch in 50 of 50 markets, though the true lift is about 0.
- **Medium budgets depend on the change.** With matched budgets, Naive A/B is wrong in all 50 markets when the change is mixed and in none when it is even, because the even change really earns +1.3%. It still reports +5.1%, so the size is wrong even when the decision is right.
- **When the biggest advertisers lose, no test launches.** The true lift is below +0.5% in every one of these markets. With tight budgets Naive A/B now errs the other way and reports -3.2% when almost nothing changed.
- **Budget-Split never launches a bad version** in 900 tests. It misses 9 good ones, all with uneven, medium budgets and a mixed change.

Of 900 tests each, Naive A/B and Switchback (4 hours) both make 258 wrong launches. Advertiser Cluster makes none and misses 50 good ones. In the 342 markets with a good change, the naive number is never more than 0.6 points too low. So these runs cannot show when Naive A/B would miss a good launch.

### Does it hold for a learned click model?

So far the new version was a change we chose. Here it is a click model trained on past clicks (matrix factorization, a standard method), against a simple average. These markets are smaller: 2,000 users and 25,000 auctions a day. We ran 50 of them with four budget levels and three ways to set budgets, so 600 tests per design.

| Design | Wrong launches | Missed launches |
| :--- | ---: | ---: |
| Naive A/B | 86 | 4 |
| Budget-Split | 0 | 84 |
| Switchback, 4 hours | 155 | 0 |
| Advertiser Cluster | 0 | 384 |

The pattern is the same. Budget-Split is safe but careful: when the true lift is small or noisy, it often finds too little proof to launch.

**Splitting only some wallets can be worse than splitting none.** At medium budgets, giving two wallets to only the 10, 25 or 50 biggest advertisers raises the average error from 3.6 points to between 9.7 and 13.1, in all 50 markets. Splitting all 200 brings it down to 0.5. With no split, two large errors of opposite sign hide each other, and fixing one of them exposes the other. Middleton et al. (2016) call this bias unmasking.

**A finished naive test can be repaired in part from its bid log.** Replay gives each version its own market, using only the bids logged in its arm, and solves the pacing again. Over 300 tests the average error falls from 5.9 points to 0.9, with 0 wrong launches instead of 45. Two warnings: its 95% range is too narrow (it holds the truth in 191 of 300 tests), and it needs every bid, not only the top few.

### Can data from before the test help?

CUPED (Deng et al., 2013) subtracts the gap the two groups already had before the test. Nobody had the new version then, so that gap is luck. We scored it on the same 50 markets, with both ways to set budgets, using the 7 days before each test.

| Budget-Split | RMSE | RMSE with CUPED | 95% range holds the truth | With CUPED | Wrong | With CUPED |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Matched, loose | 0.33% | 0.12% | 98% | 96% | 0 of 50 | 0 of 50 |
| Matched, medium | 0.54% | 0.55% | 70% | 4% | 0 of 50 | 0 of 50 |
| Matched, tight | 0.10% | 0.26% | 100% | 56% | 0 of 50 | 0 of 50 |
| Uneven, loose | 0.33% | 0.13% | 96% | 94% | 0 of 50 | 0 of 50 |
| Uneven, medium | 0.30% | 0.20% | 98% | 72% | 9 of 50 | 2 of 50 |
| Uneven, tight | 0.10% | 0.26% | 100% | 66% | 0 of 50 | 0 of 50 |

- **It removes noise, not bias.** Naive A/B stays wrong in 50 of 50 markets at medium and tight matched budgets, and its bias barely moves (+6.86 to +6.78 points at medium).
- **With loose budgets it is worth using.** The error falls by about 60% and the range stays honest.
- **At medium budgets the range becomes too narrow.** With uneven budgets it finds more of the good launches, but the range holds the truth in 72% of markets, not 95%.
- **With tight budgets it makes Budget-Split worse.** Each half has a fixed amount of money, so a group of users that got more per auction before the test gets less during it. CUPED assumes the opposite.

### What does a split wallet cost?

Budget-Split gives each version half of every budget. To see what that costs by itself, we ran tests where both versions are the same, and compared the platform's revenue with a run where nothing is split. The market has 100,000 auctions a day, and each cell is the mean of 50 markets.

| Budget level | 0.4 | 0.7 | 0.9 | 1.0 | 1.1 | 1.3 | 2.0 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Revenue lost | 0.12% | 0.12% | 0.15% | 0.89% | 0.34% | 0.07% | 0.01% |

At level 1.0 we also ran smaller and larger markets, 10 of each:

| Auctions a day | 25,000 | 100,000 | 400,000 |
| :--- | ---: | ---: | ---: |
| Revenue lost | 1.72% | 0.89% | 0.46% |

- **The price peaks at medium budgets**, where a budget is about what the advertiser spends anyway.
- **A market four times larger pays about half as much.** Three sizes are too few to state a rule.
- One likely reason is that money left in one half cannot be used by the other. We have not tested this.

### When is testing worth its cost?

A test has a price and a use. We count both as money: the average change in revenue over a period, compared with never changing anything. For the 14 test days the platform earns what the test run earned. After that it earns the true lift if the test said launch, and nothing more if not. We compare this with launching every change untested.

There are 900 tests of each design: three kinds of change, matched and uneven budgets, three budget levels, 50 markets. 342 changes are good (true lift above +0.5%) and 252 are bad (below -0.5%). This part is exploratory. Counting experiments in money is not new (Azevedo et al., 2020; Chou et al., 2025; Sudijono et al., 2025).

| Average revenue change over | 28 days | 90 days | 180 days | 365 days |
| :--- | ---: | ---: | ---: | ---: |
| Naive A/B | +0.91% | +1.21% | +1.28% | +1.32% |
| Budget-Split | +0.78% | +1.24% | +1.34% | +1.39% |
| Advertiser Cluster | +0.82% | +1.17% | +1.25% | +1.29% |
| Switchback, 4 hours | +0.85% | +1.19% | +1.27% | +1.31% |
| Launch everything untested | +0.64% | +0.64% | +0.64% | +0.64% |

![When testing pays for itself](figures/money.png)

The more changes lose money, the more a test is worth. Counting only good and bad changes, testing earns more than launching untested once the share of bad changes is above:

| Counted over | 28 days | 90 days | 180 days | 365 days |
| :--- | ---: | ---: | ---: | ---: |
| Naive A/B | 29% | 10% | 5% | 3% |
| Budget-Split | 34% | 12% | 6% | 4% |
| Advertiser Cluster | 34% | 18% | 14% | 12% |
| Switchback, 4 hours | 31% | 11% | 6% | 3% |

These shares are pooled over all our cases. Inside one kind of case they can be very different.

**No design earns the most in every case.** Budget-Split minus Naive A/B, in percentage points of revenue:

| Cases | 28 days | 365 days |
| :--- | ---: | ---: |
| Loose budgets | -0.060 | -0.005 |
| Medium budgets | -0.240 | +0.248 |
| Tight budgets | -0.072 | -0.022 |
| Matched budgets | -0.109 | +0.182 |
| Uneven budgets | -0.139 | -0.034 |
| Mixed change | -0.060 | +0.254 |
| Every click rate up 5% | -0.138 | -0.020 |
| Smallest gain, biggest lose | -0.174 | -0.013 |

- **Over 28 days Budget-Split earns less in every row.** Its split costs money while it runs, and there is little time to win it back.
- **Over a year it earns more with medium budgets, matched budgets and the mixed change.** In the other rows Naive A/B earns a little more. It pays no split cost, and there its mistakes are rare or cheap.
- **So the pooled table depends on how common each case is.** Our mix is a choice we made, not a fact about real platforms.

Picking the design that earns most on markets 0 to 24, then scoring it on markets 25 to 49, gives the same winner at every length (Naive A/B at 28 days, Budget-Split from 90 days). This guards against luck between markets, not against a different mix of cases.

### Does it hold in a harsher market?

Real platforms can have sharper daily peaks and a few very large advertisers. We reran the split cost and the decisions on 20 markets of each kind, and set them beside the same 20 seeds of the normal market:

- **Sharp peaks:** the busiest hour has 30 times the traffic of the quietest one, not 3 times.
- **Large advertisers:** the 10 advertisers (5%) whose clicks are worth most are worth 12 times more. Budgets follow past spending, so these also get large budgets.

| Revenue lost by splitting, budget level | 0.4 | 0.9 | 1.0 | 1.1 | 2.0 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Normal | 0.12% | 0.15% | 0.88% | 0.34% | 0.01% |
| Sharp peaks | 0.12% | 0.16% | 0.90% | 0.37% | 0.01% |
| Large advertisers | 0.12% | 0.13% | 0.66% | 0.08% | 0.00% |

The decisions use matched budgets, the three kinds of change and budget levels 0.4, 1.0 and 2.0: 180 tests of each design in each kind of market. Each cell is bad changes shipped, then good changes missed.

| Design | Normal | Sharp peaks | Large advertisers |
| :--- | ---: | ---: | ---: |
| Naive A/B | 20 / 0 | 20 / 0 | 17 / 0 |
| Budget-Split | 0 / 0 | 0 / 0 | 0 / 22 |
| Advertiser Cluster | 0 / 1 | 0 / 2 | 0 / 29 |
| Switchback, 4 hours | 20 / 0 | 19 / 0 | 18 / 0 |
| Good and bad changes | 60 and 60 | 60 and 60 | 59 and 59 |

- **Sharper peaks change very little.**
- **With large advertisers Budget-Split stays safe but turns cautious.** It ships no bad change and misses 22 of 59 good ones, 20 of them at budget level 1.0. Its 95% interval is three times wider (half width 1.81 points against 0.60). The interval of Naive A/B widens as much (1.84): it misses no good change but ships 17 bad ones.
- **Its lead over a year then disappears.** Budget-Split minus Naive A/B over 365 days is +0.19 points in the normal market, +0.18 with sharp peaks and +0.02 with large advertisers (two standard errors: 0.04). Over 28 days it earns less in all three (-0.10, -0.11, -0.13).
- **The split cost still peaks at level 1.0, but level 1.1 no longer costs more than 0.9.** In the normal market 1.1 loses 0.19 points more than 0.9, with large advertisers 0.05 points less. So that shape depends on how advertiser sizes are spread.

## 5. Why budgets matter: the pacing equilibrium

An advertiser $i$ values a click at $v_i$ and has a daily budget $B_i$. With predicted click probability $p_{ij}$ in auction $j$, it bids

$$b_{ij} = \mu_i \, v_i \, p_{ij}, \qquad 0 < \mu_i \le 1$$

The multiplier $\mu_i$ shades every bid down so the money lasts. In a first-price auction the highest bid wins and pays its own bid. A set of multipliers is a **first-price pacing equilibrium** (Conitzer et al., 2022) when two things hold:

1. Nobody spends more than their budget.
2. Nobody holds back for no reason: an advertiser who has money left bids in full, $\mu_i = 1$.

This gives three cases to expect:

- **Loose budgets.** Almost every $\mu_i$ is 1. One arm's spending does not limit the other, so Naive A/B should be close to the truth.
- **Tight budgets.** Everyone spends the whole budget under either model. Revenue is $\sum_i B_i$ both times, so the true lift is 0 no matter how good the new model is.
- **Medium budgets.** Some run out and some do not. A new model changes who wins and who runs out, and revenue can move either way. It fell with matched budgets and rose with uneven ones (section 4).

Naive A/B breaks because $\mu_i$ depends on spending in both arms together. If the new model raises $p_{ij}$ in its arm, that arm bids more, $\mu_i$ falls for every advertiser who is short of money, and the old arm loses auctions it would have won on its own. Budget-Split gives each arm its own $B_i$, so each arm finds its own equilibrium.

## 6. Limits

- The market is simulated. The numbers say nothing about how large the error is at a real company.
- The results hold for the budget levels, competition and auction rules we ran, not for every ad platform.
- The main table sets every budget to past spending times a level. Uneven budgets (50 markets) flip the average true lift at medium budgets from negative to positive, though 4 of 50 markets still lose money.
- The map covers three kinds of change that we chose. The click model tests use one model and smaller markets.
- Advertisers do not react to the test. They keep the same budget and the same value per click.
- Budget-Split halves every budget. A very small budget may behave differently once it is cut, which Liao et al. (2025) discuss.
- Switchback has few days and Advertiser Cluster has few groups, so both have wide ranges and can miss a real gain.
- The money figures count platform revenue only. They leave out the cost of building and running a test beyond the split itself, and assume a launched change keeps the same effect for the whole period.
- The harsher markets have one setting of each kind, 20 markets and matched budgets only.
- Shared budgets misleading an A/B test is not our discovery.

## 7. Reproduce

The first command runs 1,200 simulations. The second writes the table, both charts and `results.json` for the web app:

```powershell
python -m engine.runner --root data/official --seeds 50 --workers 5
python -m analytics.report --root data/official --seeds 50 --source "Full simulator" --out report
```

The A/A check and the 50-market uneven-budget batch (write its report to a separate folder so the main table is kept):

```powershell
python -m scripts.aa_test --seeds 50 --workers 5 --root data/aa --out data/aa/numbers.json
python -m engine.runner --root data/official_noise_0.5 --seeds 50 --budget-noise 0.5 --workers 5
python -m analytics.report --root data/official_noise_0.5 --seeds 50 --source "Full simulator, uneven budgets" --out data/official_noise_0.5_report
```

The map of wrong calls needs both batches above. One market takes about 15 minutes, and a stopped run continues where it was:

```powershell
python -m scripts.decision_map --seeds 50 --workers 5 --root data/decision_map --exact data/official --uneven data/official_noise_0.5 --figures data/decision_map
```

The split cost, then the money figures. The second command reuses the two large batches above:

```powershell
python -m scripts.split_cost --seeds 50 --workers 5 --out data/split_cost/numbers.json
python -m scripts.decision_map --seeds 50 --workers 5 --root data/money_map --exact data/official --uneven data/official_noise_0.5
python -m scripts.money --numbers data/money_map/numbers.json --out data/money_map/money.json --figure report/figures/money.png
```

The harsher markets. This reads the split cost and money batches above:

```powershell
python -m scripts.stress --seeds 20 --workers 5
```

## References

- Azevedo, E. M., Deng, A., Montiel Olea, J. L., Rao, J., & Weyl, E. G. (2020). A/B testing with fat tails. *Journal of Political Economy*, *128*(12). https://doi.org/10.1086/710607
- Basse, G. W., Soufiani, H. A., & Lambert, D. (2016). Randomization and the pernicious effects of limited budgets on auction experiments. In *Proceedings of the 19th International Conference on Artificial Intelligence and Statistics* (Vol. 51, pp. 1412–1420). PMLR. https://proceedings.mlr.press/v51/basse16b.html ([free preprint](https://arxiv.org/abs/1605.09171))
- Bojinov, I., Simchi-Levi, D., & Zhao, J. (2023). Design and analysis of switchback experiments. *Management Science*, *69*(7), 3759–3777. https://doi.org/10.1287/mnsc.2022.4583 ([free preprint](https://arxiv.org/abs/2009.00148))
- Chou, W., Gray, C., Kallus, N., Bibaut, A., & Ejdemyr, S. (2025). Evaluating decision rules across many weak experiments. In *Proceedings of the 31st ACM SIGKDD Conference on Knowledge Discovery and Data Mining V.2* (pp. 4365–4374). https://doi.org/10.1145/3711896.3737217
- Conitzer, V., Kroer, C., Panigrahi, D., Schrijvers, O., Stier-Moses, N. E., Sodomka, E., & Wilkens, C. A. (2022). Pacing equilibrium in first price auction markets. *Management Science*, *68*(12), 8515–8535. https://doi.org/10.1287/mnsc.2022.4310 ([free preprint](https://arxiv.org/abs/1811.07166))
- Deng, A., Xu, Y., Kohavi, R., & Walker, T. (2013). Improving the sensitivity of online controlled experiments by utilizing pre-experiment data. In *Proceedings of the Sixth ACM International Conference on Web Search and Data Mining* (pp. 123–132). Association for Computing Machinery. https://doi.org/10.1145/2433396.2433413
- Johari, R., Li, H., Murthy, A., & Weintraub, G. Y. (2024). *When does interference matter? Decision-making in platform experiments* (arXiv:2410.06580). arXiv. https://doi.org/10.48550/arXiv.2410.06580
- Liao, L., Kroer, C., Leonenkov, S., Schrijvers, O., Shi, L., Stier-Moses, N., & Zhang, C. (2025). Interference among first-price pacing equilibria: A bias and variance analysis. In *The Thirteenth International Conference on Learning Representations*. https://openreview.net/forum?id=6bDJ3CIm5w ([free preprint](https://arxiv.org/abs/2402.07322))
- Liu, M., Mao, J., & Kang, K. (2021). Trustworthy and powerful online marketplace experimentation with budget-split design. In *Proceedings of the 27th ACM SIGKDD Conference on Knowledge Discovery & Data Mining* (pp. 3319–3329). Association for Computing Machinery. https://doi.org/10.1145/3447548.3467193 ([free preprint](https://arxiv.org/abs/2012.08724))
- Middleton, J. A., Scott, M. A., Diakow, R., & Hill, J. L. (2016). Bias amplification and bias unmasking. *Political Analysis*, *24*(3), 307–323. https://doi.org/10.1093/pan/mpw015
- Sudijono, T., Ejdemyr, S., Lal, A., & Tingley, M. (2025). Optimizing returns from experimentation programs. In *Proceedings of the 26th ACM Conference on Economics and Computation* (p. 869). https://doi.org/10.1145/3736252.3742638
