import pytest

from scripts.export_early import build_decision_row, build_partial_split, classify_call


def make_seed_entry(seed, truth, designs):
    return {"seed": seed, "budgets": {"1.0": {"truth": truth, "designs": designs}}}


def full_designs(naive_low, naive_lift, split_low=-0.01, cluster_low=-0.01, sw_low=-0.01):
    return {
        "naive_user": {"lift": naive_lift, "low": naive_low},
        "budget_split": {"lift": 0.0, "low": split_low},
        "cluster": {"lift": 0.0, "low": cluster_low},
        "switchback_4h": {"lift": 0.0, "low": sw_low},
    }


def test_classify_call_cases():
    assert classify_call(0.01, 0.0) == "shipped_bad"
    assert classify_call(0.002, 0.02) == "missed_good"
    assert classify_call(0.01, 0.02) == "right"
    assert classify_call(0.005, 0.005) == "right"
    assert classify_call(0.006, 0.005) == "shipped_bad"
    assert classify_call(0.005, 0.006) == "missed_good"


def test_build_decision_row_mean_and_seed_order():
    results = [
        make_seed_entry(2, 0.02, full_designs(0.001, 0.03)),
        make_seed_entry(0, 0.0, full_designs(0.01, 0.05)),
        make_seed_entry(1, 0.04, full_designs(0.02, 0.07)),
    ]
    row = build_decision_row("past_spend", 1.0, results)
    assert row["wallets"] == "past_spend"
    assert row["budget_ratio"] == 1.0
    assert row["truth_pct"] == pytest.approx(2.0)
    assert row["truth_low_pct"] == pytest.approx(0.0)
    assert row["truth_high_pct"] == pytest.approx(4.0)
    assert row["designs"]["naive_user"]["lift_pct"] == pytest.approx(5.0)
    assert row["designs"]["naive_user"]["calls"] == [
        "shipped_bad",
        "right",
        "missed_good",
    ]
    assert "switchback" in row["designs"]


def test_build_decision_row_missing_design_names_it():
    designs = full_designs(0.01, 0.05)
    del designs["switchback_4h"]
    with pytest.raises(ValueError, match="switchback_4h"):
        build_decision_row("past_spend", 1.0, [make_seed_entry(0, 0.01, designs)])


def test_build_partial_split_only_keeps_25_wallet_parts():
    def rule_row(money, lift, pg=0.01, pr=0.02):
        return {
            "money_share": money,
            "lift": lift,
            "part_group": pg,
            "part_rest": pr,
            "true_part_group": 0.005,
            "true_part_rest": 0.015,
        }

    rules = {
        "none": rule_row(0.0, 0.05),
        "top_10": rule_row(0.3, 0.08, pg=0.9, pr=0.9),
        "top_25": rule_row(0.5, 0.09, pg=-0.01, pr=0.10),
        "top_50": rule_row(0.6, 0.07, pg=0.8, pr=0.8),
        "top_100": rule_row(0.75, 0.04, pg=0.7, pr=0.7),
        "all": rule_row(1.0, 0.02, pg=-0.01, pr=0.03),
    }
    budget_block = {"truth": 0.02, "rules": rules}
    partial_data = {
        "config": {"market": {"num_advertisers": 200}},
        "results": [
            {"seed": 0, "budgets": {"0.4": budget_block, "1.0": budget_block, "2.0": budget_block}}
        ],
    }
    out = build_partial_split(partial_data)
    assert out["total_wallets"] == 200
    assert len(out["points"]) == 18
    assert len(out["parts"]) == 9
    assert {p["split_wallets"] for p in out["parts"]} == {0, 25, 200}
    top_25_point = next(
        p for p in out["points"] if p["budget_ratio"] == 1.0 and p["split_wallets"] == 25
    )
    assert top_25_point["error_points"] == pytest.approx(7.0)
    assert top_25_point["worse_than_none"] == 1
    part = next(p for p in out["parts"] if p["budget_ratio"] == 1.0 and p["split_wallets"] == 25)
    assert part["measured_big_25"] == pytest.approx(-1.0)
    assert part["measured_rest"] == pytest.approx(10.0)
    assert part["true_big_25"] == pytest.approx(0.5)
    assert part["true_rest"] == pytest.approx(1.5)


def test_distance_does_not_let_high_and_low_markets_cancel():
    row = {
        "money_share": 0.0,
        "part_group": 0.0,
        "part_rest": 0.0,
        "true_part_group": 0.0,
        "true_part_rest": 0.0,
    }
    names = ("none", "top_10", "top_25", "top_50", "top_100", "all")

    def market(seed, lift):
        block = {"truth": 0.02, "rules": {name: {**row, "lift": lift} for name in names}}
        return {"seed": seed, "budgets": {"0.4": block, "1.0": block, "2.0": block}}

    data = {
        "config": {"market": {"num_advertisers": 200}},
        "results": [market(0, 0.05), market(1, -0.01)],
    }
    point = build_partial_split(data)["points"][0]
    assert point["lift_pct"] == pytest.approx(point["truth_pct"])
    assert point["error_points"] == pytest.approx(3.0)
