# Reading guide for the DS role (causal inference)

For the person who owns the market, traffic, router, writer, CTR model, ground truth, estimators, inference, report and web demo. Terms are explained in [../roadmap/glossary.md](../roadmap/glossary.md). The explanations below are my own summaries, so check anything you plan to cite in the report against the paper itself. Page numbers are PDF pages.

## Start here: your first 90 minutes

1. **Set up (10 min).**

   ```powershell
   git clone https://github.com/aansensei/ad-auction-interference-sim.git
   ```

   ```powershell
   python -m pip install -r requirements.txt
   ```

   ```powershell
   python -m pytest -q
   ```

2. **Run the toy check in a second terminal (a few minutes) and keep reading while it runs.**

   ```powershell
   python scripts/toy_check.py
   ```

3. **Read Part 1 below, items 1 to 4 (about 40 min).** That is enough to understand why the toy check prints what it prints.
4. **Open `scripts/toy_check.py` and read `make_market` (about 10 lines).** It builds user vectors, advertiser vectors, CTRs from their dot product, advertiser values and a random lift per advertiser. Your first task grows out of it.
5. **Start task D1.**

   ```powershell
   git switch feat/d1-market
   ```

   Create `algorithms/market.py` with `generate_market(cfg, rng)` returning the fields `U, V, user_segment, adv_segment, value, lift` (spec in [../roadmap/system-architecture.md](../roadmap/system-architecture.md) section 5.3), and `tests/test_market.py` with two tests: same seed gives the same market, and mean lift is near +5%. Do not copy the toy file wholesale. Write it yourself so you can explain each line.

Everything else in this guide can wait until you hit the task that needs it.

## Part 1: Liu, Mao, Kang (LinkedIn, 2021), Budget-split Design

Paper: [open the PDF on arXiv](https://arxiv.org/pdf/2012.08724v1). Page numbers below match this version. Read about 12 pages in total.

| # | Read | Pages | Time | Why you need it |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Abstract and section 1 | 1 to 3 | 15 min | The problem and the claim |
| 2 | Section 2.2, Examples 1 and 2 | 7 to 8 | 15 min | The $100 budget story, with the math |
| 3 | Section 2.3 | 8 | 5 min | Why switchback is hard |
| 4 | Section 3 and Theorem 1 | 9 to 11 | 25 min | The design you must implement and test |
| 5 | Section 2.1 | 5 to 6 | 15 min | Notation and the estimand, needed before D6 |
| 6 | Sections 5.1, 5.2, 6 | 13 to 15 | 10 min | What they measured, for the report |

**1. Introduction (pp. 1 to 3).** In a marketplace, treated sellers and control sellers compete for the same buyer budgets. When the treatment makes treated units more attractive, the control units lose sales, so the treatment looks better than it is. The paper calls this cannibalization bias, and it breaks SUTVA. A second problem is power: advertisers are far fewer than users, so an experiment randomized on the advertiser side has little data. The authors say existing fixes either model the interference (needs untestable assumptions) or change the design (low bias, but low power).

**2. Example 1 (p. 7).** One buyer, a $100 budget, and a new ranking that matches the buyer to better sellers. If the buyer already spends the full $100 under the old ranking, the new ranking cannot raise spending, so the true revenue effect is at most zero. A member-level A/B test would still show a positive effect. Our glossary example and the toy check are this idea at scale.

**3. Example 2 (pp. 7 to 8).** Even when the treatment is good for everyone, its value shrinks as more units get it, and control units look worse as the treated group grows. The math shows the naive estimator is biased upward.

**4. Section 2.3 (p. 8).** Switchback flips the whole marketplace between arms over time, so nobody competes across arms at one moment. The paper lists three weaknesses: effects carry over between periods, some features take a long time to show up, and a long experiment assumes the market stays the same. You will need this when you implement the three window sizes.

**5. Section 3 (pp. 9 to 11).** The design in four steps. Randomly split users into two buckets. Split every campaign's budget in proportion to bucket size (equation 3.1). Make two independent half-size marketplaces. Give one the treatment and the other the control. The estimator (3.4) compares the two. Theorem 1 says it is unbiased with a 50/50 split under two assumptions: limited interference (Assumption 2) and a stable system (Assumption 3). Assumption 3 is the one that can fail: a campaign restricted to a fraction of users must behave like the full one. The text says this gets less reliable as the fraction shrinks. That is exactly the "how far can you split" question our stretch goal asks.

**6. Section 2.1 (pp. 5 to 6).** Potential outcomes are indexed by user and campaign and depend on everyone's treatment and on the budgets. Two metrics matter: value delivered to the advertiser and revenue to the platform. The estimand is the total outcome with everyone treated minus the total with nobody treated. That is our ground truth: global treatment against global control on the same arrivals.

**7. Results (pp. 13 to 15).** Naive designs overestimate by about one to two times in their data. Budget-split had far more power than campaign-level or switchback tests. The system section (pp. 12 to 13) is worth a skim for one reason: spend and pacing signals are kept per campaign and per treatment, which is what our two wallets do.

**You should be able to answer:**
- Why does randomizing users into two arms not give two independent markets?
- Why is revenue the right metric here and clicks the wrong one?
- What does the 50/50 budget split cost you, and which assumption stops holding first?

## Part 2: Liao et al. (Columbia and Meta, ICLR 2025), Pacing Equilibria

File: [papers/liao-et-al-2024-first-price-pacing.pdf](papers/liao-et-al-2024-first-price-pacing.pdf). Read 4 to 5 pages; skip the proofs.

| # | Read | Pages | Time | Why you need it |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Abstract and section 1 including Figure 1 | 1 to 2 | 15 min | Real Meta data on decision agreement |
| 2 | Section 1.1 | 2 to 3 | 10 min | How submarkets are built, which is your Cluster design |
| 3 | Section 3.2 | 6 | 10 min | What "interference between submarkets" means |
| 4 | Table 1 and the paragraph around it | 9 to 10 | 10 min | Confidence intervals can undercover, which matters for D9 |

**1. Introduction (pp. 1 to 2).** Budget-split is correct but you can only run a few such experiments, because every extra split shrinks each arm's budget and changes how the market behaves. Their fix is to cluster advertisers into nearly separate submarkets and run a budget-split test inside each, in parallel. Figure 1 compares 99 real experiments against standard budget-split. The two agree on the sign of the result (negative, neutral, positive) in 75% of cases at 90% confidence. The paper notes the best possible agreement at that level is 81.5%. This is the reason our headline metric is the rate of wrong launch decisions.

**2. Section 1.1 (pp. 2 to 3).** Advertisers are clustered using a graph where the edge weight counts how often two advertisers are both among the top bids on the same impression. The clustering minimizes weight between clusters and keeps traffic balanced. The remaining interference comes from users targeted by advertisers in different clusters. Our `leak` parameter plays that role.

**3. Section 3.2 (p. 6).** Impressions that interest buyers from two submarkets are called bad items. They contaminate each submarket's equilibrium by an amount alpha. This is the theory behind "Cluster gets worse as `leak` grows".

**4. Table 1 (pp. 9 to 10).** Even their debiased estimator's confidence intervals covered the truth only about 83% to 88% of the time for the pacing multipliers, against a nominal 95%. They say the variance estimator can be too small or too large in finite markets. Expect the same trouble in your own CI coverage results and report it plainly.

**Optional, only if you get to the stretch:** section 4 (pp. 6 to 8), the debiased estimator, and appendix F for how it is applied to parallel A/B tests.

**You should be able to answer:**
- Why can't you just keep splitting budgets to run more experiments?
- What does "sign agreement" mean and why does a launch team care about it?
- What stays contaminated after you cluster advertisers?

## Part 3: read when the task needs it

These two are not stored in the repo. I have not opened them, so the notes are from memory. Search the exact titles.

| Task | Paper | What to get |
| :--- | :--- | :--- |
| D8 Switchback | Bojinov, Simchi-Levi, Zhao, *Design and Analysis of Switchback Experiments*, Management Science | How to estimate the effect, and what carryover does to it |
| D10 CUPED (stretch) | Deng, Xu, Kohavi, Walker, *Improving the Sensitivity of Online Controlled Experiments by Utilizing Pre-Experiment Data*, WSDM 2013 | Use pre-period data to cut variance. It does not fix interference bias |

## Part 4: three things to stay honest about

1. **The sign flip is a claim to test, not a fact.** Liu et al. report that in their data cannibalization bias overstated effects by one to two times, and they had not yet seen it flip the sign. Our toy check shows a flip at medium budgets in a made-up market. Say "in our simulator" and let the full simulator confirm it.
2. **Clicks barely show the bias, revenue does.** Keep revenue per auction as the primary metric.
3. **A narrow CI is not a correct CI.** A Naive A/B test can be tightly wrong. Compute standard errors at the level you randomize, not per auction.

## Skip

Proofs in Liu section 7 and the Liao appendices, the Eisenberg-Gale program in Liao section 2 (the CS+Math side needs it, you do not), and the system diagram details in Liu section 4 beyond the skim above.
