# Reading guide for the CS + Math role (engine and service)

For the person who owns the auction, simulator, pacing, budget wallets, runner, speed, the experiment service and CI/CD. Terms are explained in [../roadmap/glossary.md](../roadmap/glossary.md). The explanations below are my own summaries, so check anything you plan to cite against the paper itself. Page numbers are PDF pages.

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

3. **Read `run_market` in `scripts/toy_check.py` (about 20 lines) next to Part 2, item 3 below.** It is a hand-rolled pacing loop: bid, find the winner, measure spend, scale the pacing multiplier by how far spend is from budget, repeat. Your simulator replaces this with a proper day-long loop.
4. **Read Part 1, items 1 and 2, and Part 2, items 1 to 3 (about 50 min).**
5. **Start task C1.**

   ```powershell
   git switch feat/c1-auction
   ```

   Create `algorithms/auction.py` with `run_auction(bids, reserve) -> (winner_idx, price)` (spec in [../roadmap/system-architecture.md](../roadmap/system-architecture.md) section 5.3) and `tests/test_auction.py`. Cases to cover: highest bid wins and pays its own bid, a bid below the reserve loses, all bids below the reserve gives no winner, ties are broken in a fixed, documented way, and an empty auction. Write it yourself so you can explain each line.

Everything else in this guide can wait until you hit the task that needs it.

## Part 1: Liu, Mao, Kang (LinkedIn, 2021), Budget-split Design

Paper: [open the PDF on arXiv](https://arxiv.org/pdf/2012.08724v1). Page numbers below match this version. You need about 8 pages.

| # | Read | Pages | Time | Why you need it |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Abstract and section 1 | 1 to 3 | 15 min | What problem the whole project is about |
| 2 | Section 2.2, Example 1 | 7 | 5 min | The $100 budget example |
| 3 | Section 3, up to Theorem 1 | 9 to 11 | 25 min | You build the two wallets (task C6) |
| 4 | Section 4 | 12 to 13 | 10 min | How the real system keeps spend per treatment |

**1. Introduction (pp. 1 to 3).** Treated and control units compete for the same buyer budgets. A test that randomizes users looks better than it is because the treated side takes spend from the control side. The paper calls this cannibalization bias. Because there are far fewer advertisers than users, tests randomized on the advertiser side are also low on power.

**2. Example 1 (p. 7).** A buyer with $100 who already spends all of it under the old ranking cannot spend more under a better ranking, so the true revenue effect is at most zero. A user-level A/B test would still report a gain. This is the case your simulator has to reproduce.

**3. Section 3 (pp. 9 to 11).** Split users into two buckets. Give each campaign a budget in each bucket proportional to the bucket's size (equation 3.1). Run the two halves as separate marketplaces with the same auction rules and bidding. The two halves never share a wallet. For you, the engineering content is: an advertiser has two wallets, an auction is routed to the wallet of the bucket the user belongs to, and the total spent across both wallets never exceeds the original budget. That is the test `test_budget_conservation`.

**4. Section 4 (pp. 12 to 13).** Describes the real ad server. Three things carry over to our design: the arm is decided at request time from the user ID, the tracker records the arm together with the campaign, and pacing and budgets are tracked per campaign and per treatment, so each treatment really is a standalone marketplace. This is a good blueprint for how `simulate()` should key its state.

**You should be able to answer:**
- Why do two arms that share one wallet interfere?
- In budget-split, which quantities are split and which are not?
- How would you test that no wallet is ever overspent?

## Part 2: Liao et al. (Columbia and Meta, ICLR 2025), Pacing Equilibria

File: [papers/liao-et-al-2024-first-price-pacing.pdf](papers/liao-et-al-2024-first-price-pacing.pdf). Your part is section 1.1 and section 2, about 5 pages. This is the math you will lean on most.

| # | Read | Pages | Time | Why you need it |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Section 1.1 | 2 to 3 | 10 min | The market model: bid equals pacing multiplier times value |
| 2 | Definition 1 (limit FPPE) | 4 | 20 min | What "equilibrium" means, as three conditions |
| 3 | Finite FPPE and the Eisenberg-Gale program, equations 1 to 4 | 4 to 5 | 40 min | A way to solve the equilibrium exactly, to test your PID |
| 4 | Abstract and Figure 1 | 1 to 2 | 10 min | Real Meta data, and why the project measures decision errors |

**1. Market model (pp. 2 to 3).** Each advertiser has a budget, a value for each impression, and a pacing multiplier between 0 and 1 that scales the bid. In a first-price auction the highest scaled bid wins and pays that bid. A budget system keeps adjusting the multiplier so spending lands on the budget. The paper's multiplier is our `mu`, and its value for an impression is our `value x pred_ctr`.

**2. Definition 1 (p. 4).** An equilibrium is a set of multipliers where three things hold. First, the highest scaled bid wins each item and pays its own bid. Second, no budget is exceeded and every item with a positive price is sold. Third, no one is slowed down unnecessarily: if an advertiser has money left over, its multiplier must be 1. Read it twice. The third condition is the one that is easy to implement wrong.

**3. The Eisenberg-Gale program (p. 5).** The equilibrium multipliers are the minimizer of a convex function (equation 1 defines it per item, equations 3 and 4 say to minimize its average over the market). That means you can compute the true equilibrium offline for a small market with a convex solver and compare your PID controller against it. That is what `test_pacing_converges` should do. You do not need the proofs, only the objective and the statement that its minimizer is the equilibrium.

**4. Introduction (pp. 1 to 2).** Skim. The point to take away: budget-split is correct but limited in how many experiments you can run, so they cluster advertisers into nearly separate submarkets and run budget-split in each. Real data on 99 experiments shows 75% agreement on the sign of the result.

**You should be able to answer:**
- What are the three conditions of a pacing equilibrium, in your own words?
- Why does a PID controller on spend end up near the equilibrium?
- What would you compare to decide that your pacing is correct?

## Part 3: for the experiment service

The papers say nothing about it, so there is nothing to read first. Go straight to task C12 once the simulator can run from a function call. The only background to have is Liu section 4 (above) for what gets keyed per arm.

## Part 4: stretch

Liao section 4 (pp. 6 to 8) builds a debiased estimator for the contaminated market, using the derivative of the multipliers with respect to the contamination level (equations 5 to 7). It builds directly on your equilibrium work and on matrix methods, which makes it a natural stretch for you. Read it only after the simulator reproduces the toy table.

## Skip

Liu sections 2.1 and 5, the proofs in Liu section 7, and the Liao appendices. The statistics side (estimators, confidence intervals, bootstrap) belongs to the DS role.
