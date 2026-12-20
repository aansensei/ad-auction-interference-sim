from scripts.toy_check import scenario


def test_naive_split_overstates_revenue_lift_when_budgets_bind():
    true_lift, naive, split = scenario(
        seed=1, budget_ratio=0.4, hetero=False, n_auctions=5000, n_advertisers=20
    )["revenue"]

    assert abs(true_lift) < 0.01
    assert naive > 0.03
    assert abs(split - true_lift) < abs(naive - true_lift)


def test_naive_split_is_accurate_when_budgets_are_loose():
    true_lift, naive, _ = scenario(
        seed=1, budget_ratio=2.0, hetero=False, n_auctions=40_000, n_advertisers=20
    )["revenue"]

    assert abs(naive - true_lift) < 0.01
