# Reference

Background material the project builds on. Nothing here is imported by code. For what each paper says in plain language (Vietnamese), see [../roadmap/references.md](../roadmap/references.md). Which pages each person should read, with short explanations and a first task, is in [reading-guide-ds.md](reading-guide-ds.md) and [reading-guide-cs-math.md](reading-guide-cs-math.md).

## Anchor papers

1. Min Liu, Jialiang Mao, Kang Kang (LinkedIn). *Trustworthy Online Marketplace Experimentation with Budget-split Design.* KDD 2021. [arXiv:2012.08724](https://arxiv.org/abs/2012.08724). [Read the PDF on arXiv](https://arxiv.org/pdf/2012.08724v1).
   - Shows that user-level and seller-level randomization are biased through shared budgets, and proposes splitting both users and budgets.
   - Used here for: the Budget-Split design.
2. Luofeng Liao, Christian Kroer, Sergei Leonenkov, Okke Schrijvers, Liang Shi, Nicolas Stier-Moses, Congshan Zhang (Columbia, Meta). *Interference Among First-Price Pacing Equilibria: A Bias and Variance Analysis.* ICLR 2025. [arXiv:2402.07322](https://arxiv.org/abs/2402.07322). [Local PDF](papers/liao-et-al-2024-first-price-pacing.pdf), shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
   - Proposes parallel budget-controlled A/B tests on submarkets, and a debiased estimator under first-price pacing equilibrium.
   - Used here for: the pacing equilibrium model and the submarket idea behind the Cluster design. Their debiasing method is a stretch goal.

## Supporting work

- Bojinov et al. (2023), for Switchback designs.
- Conitzer et al. (2022), for the market model in the toy check.
- Deng et al. (2013), for CUPED.

## Full reference list (APA 7th edition)

- Badanidiyuru, A. (2026). *Model monotonicity in autobidding auctions: When do better predictions lead to better outcomes?* (arXiv:2605.31036). arXiv. https://doi.org/10.48550/arXiv.2605.31036
- Basse, G. W., Soufiani, H. A., & Lambert, D. (2016). Randomization and the pernicious effects of limited budgets on auction experiments. In *Proceedings of the 19th International Conference on Artificial Intelligence and Statistics* (Vol. 51, pp. 1412–1420). PMLR. https://proceedings.mlr.press/v51/basse16b.html ([free preprint](https://arxiv.org/abs/1605.09171))
- Blake, T., & Coey, D. (2014). Why marketplace experimentation is harder than it seems: The role of test-control interference. In *Proceedings of the Fifteenth ACM Conference on Economics and Computation* (pp. 567–582). Association for Computing Machinery. https://doi.org/10.1145/2600057.2602837
- Bojinov, I., Simchi-Levi, D., & Zhao, J. (2023). Design and analysis of switchback experiments. *Management Science*, *69*(7), 3759–3777. https://doi.org/10.1287/mnsc.2022.4583 ([free preprint](https://arxiv.org/abs/2009.00148))
- Bright, I., Delarue, A., & Lobel, I. (2025). Reducing marketplace interference bias via shadow prices. *Management Science*, *71*(8), 7094–7112. https://doi.org/10.1287/mnsc.2022.01881 ([free preprint](https://arxiv.org/abs/2205.02274))
- Conitzer, V., Kroer, C., Panigrahi, D., Schrijvers, O., Stier-Moses, N. E., Sodomka, E., & Wilkens, C. A. (2022). Pacing equilibrium in first price auction markets. *Management Science*, *68*(12), 8515–8535. https://doi.org/10.1287/mnsc.2022.4310 ([free preprint](https://arxiv.org/abs/1811.07166))
- Deng, A., Xu, Y., Kohavi, R., & Walker, T. (2013). Improving the sensitivity of online controlled experiments by utilizing pre-experiment data. In *Proceedings of the Sixth ACM International Conference on Web Search and Data Mining* (pp. 123–132). Association for Computing Machinery. https://doi.org/10.1145/2433396.2433413
- Johari, R., Li, H., Murthy, A., & Weintraub, G. Y. (2024). *When does interference matter? Decision-making in platform experiments* (arXiv:2410.06580). arXiv. https://doi.org/10.48550/arXiv.2410.06580
- Johari, R., Page, O. B., & Weintraub, G. Y. (2023). *Price experimentation and interference* (arXiv:2310.17165). arXiv. https://doi.org/10.48550/arXiv.2310.17165
- Liao, L., & Kroer, C. (2023). Statistical inference and A/B testing for first-price pacing equilibria. In *Proceedings of the 40th International Conference on Machine Learning* (Vol. 202, pp. 20868–20905). PMLR. https://proceedings.mlr.press/v202/liao23a.html ([free preprint](https://arxiv.org/abs/2301.02276))
- Liao, L., Kroer, C., Leonenkov, S., Schrijvers, O., Shi, L., Stier-Moses, N., & Zhang, C. (2025). Interference among first-price pacing equilibria: A bias and variance analysis. In *The Thirteenth International Conference on Learning Representations*. https://openreview.net/forum?id=6bDJ3CIm5w ([free preprint](https://arxiv.org/abs/2402.07322))
- Liu, M., Mao, J., & Kang, K. (2021). Trustworthy and powerful online marketplace experimentation with budget-split design. In *Proceedings of the 27th ACM SIGKDD Conference on Knowledge Discovery & Data Mining* (pp. 3319–3329). Association for Computing Machinery. https://doi.org/10.1145/3447548.3467193 ([free preprint](https://arxiv.org/abs/2012.08724))
- Menon, A. K., Chitrapura, K.-P., Garg, S., Agarwal, D., & Kota, N. (2011). Response prediction using collaborative filtering with hierarchies and side-information. In *Proceedings of the 17th ACM SIGKDD International Conference on Knowledge Discovery and Data Mining* (pp. 141–149). Association for Computing Machinery. https://doi.org/10.1145/2020408.2020436
- Middleton, J. A., Scott, M. A., Diakow, R., & Hill, J. L. (2016). Bias amplification and bias unmasking. *Political Analysis*, *24*(3), 307–323. https://doi.org/10.1093/pan/mpw015
- Restelli, S., & Garcia Alvarado, C. (2026, September 1). *Scaling reliable experimentation in a two-sided AdTech marketplace: ZMS Budget Split*. Zalando Engineering Blog. https://engineering.zalando.com/posts/2026/09/scaling-reliable-experimentation-in-two-sided-adtech-marketplace.html
- Shekhar, P., & Howard, C. (2026). *Choosing online experiment designs under interference in ads, recommendations, and member-experience systems* (arXiv:2605.25290). arXiv. https://doi.org/10.48550/arXiv.2605.25290
