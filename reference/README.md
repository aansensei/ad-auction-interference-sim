# Reference

Background material the project builds on. Nothing here is imported by code. For what each paper says in plain language (Vietnamese), see [../roadmap/references.md](../roadmap/references.md). Which pages each person should read, with short explanations and a first task, is in [reading-guide-ds.md](reading-guide-ds.md) and [reading-guide-cs-math.md](reading-guide-cs-math.md).

## Anchor papers

1. Min Liu, Jialiang Mao, Kang Kang (LinkedIn). *Trustworthy Online Marketplace Experimentation with Budget-split Design.* KDD 2021. [arXiv:2012.08724](https://arxiv.org/abs/2012.08724). [Local PDF](papers/liu-mao-kang-2021-budget-split.pdf).
   - Shows that user-level and seller-level randomization are biased through shared budgets, and proposes splitting both users and budgets.
   - Used here for: the Budget-Split design.
2. Luofeng Liao, Christian Kroer, Sergei Leonenkov, Okke Schrijvers, Liang Shi, Nicolas Stier-Moses, Congshan Zhang (Columbia, Meta). *Interference Among First-Price Pacing Equilibria: A Bias and Variance Analysis.* ICLR 2025. [arXiv:2402.07322](https://arxiv.org/abs/2402.07322). [Local PDF](papers/liao-et-al-2024-first-price-pacing.pdf).
   - Proposes parallel budget-controlled A/B tests on submarkets, and a debiased estimator under first-price pacing equilibrium.
   - Used here for: the pacing equilibrium model and the submarket idea behind the Cluster design. Their debiasing method is a stretch goal.

## Supporting work

- Bojinov et al., *Management Science*, for Switchback designs.
- Deng et al. (Microsoft, 2013), for CUPED.
