import json
import re
from pathlib import Path

import pytest

from analytics import report
from analytics.evaluate import evaluate
from analytics.read import metrics_path
from tests.test_evaluate import write_rows

ROW = {
    "mean_truth": -0.03, "mean_lift": 0.05, "bias": 0.08, "bias_se": 0.01, "rmse": 0.09,
    "coverage": 0.1, "wrong_rate": 0.9, "false_ship_rate": 0.7, "missed_ship_rate": 0.2,
}


def write_market(root, budget, seed, truth, lift, design="naive_user"):
    # same revenue in both buckets, so se = 0 and the range is the lift itself
    write_rows(metrics_path(root, "global_control", budget, seed), [(0, 0, 0, 0, 100, 100.0)])
    write_rows(
        metrics_path(root, "global_treatment", budget, seed), [(0, 1, 0, 0, 100, 100 * (1 + truth))]
    )
    write_rows(
        metrics_path(root, design, budget, seed),
        [(b, 0, b, 0, 50, 50.0) for b in (0, 1)]
        + [(b, 1, b, 0, 50, 50 * (1 + lift)) for b in (0, 1)],
    )


def test_wrong_launch_and_missed_launch_are_counted_apart(tmp_path):
    # wrong launch, wrong launch, missed launch, right launch, right wait
    pairs = [(-0.02, 0.05), (0.004, 0.05), (0.05, 0.004), (0.05, 0.05), (-0.02, -0.02)]
    for seed, (truth, lift) in enumerate(pairs):
        write_market(tmp_path, "1.0", seed, truth, lift)
    r = evaluate(tmp_path, "naive_user", "1.0", range(5))
    assert r["false_ship_rate"] == pytest.approx(0.4)
    assert r["missed_ship_rate"] == pytest.approx(0.2)
    assert r["wrong_rate"] == pytest.approx(0.6)


def test_wilson_matches_known_values():
    # 0 of 50 and 10 of 50, 95% wilson
    assert report.wilson(0.0, 50) == pytest.approx((0.0, 0.07135), abs=1e-5)
    assert report.wilson(0.2, 50) == pytest.approx((0.11244, 0.33037), abs=1e-5)
    low, high = report.wilson(1.0, 50)
    assert low == pytest.approx(1 - 0.07135, abs=1e-5) and high == 1.0


def test_table_puts_each_number_in_its_own_column():
    lines = report.make_table({"medium": {"naive_user": ROW}}, 50).split("\n")
    cells = [c.strip() for c in lines[2].strip("|").split("|")]
    assert len(cells) == len(lines[0].strip("|").split("|")) == len(lines[1].strip("|").split("|"))
    assert cells == [
        "Medium", "Naive A/B", "-3.00%", "+8.00% (se 1.00%)", "9.00%", "10%", "70%", "20%",
        "**90%** (79% to 96%)",
    ]


def test_fill_replaces_only_the_results_and_can_run_again():
    text = f"intro\n{report.START}\nold\n{report.END}\nlimits\n"
    once = report.fill(text, "new")
    assert once == f"intro\n{report.START}\nnew\n{report.END}\nlimits\n"
    assert report.fill(once, "new") == once
    with pytest.raises(ValueError, match="results start"):
        report.fill("no markers", "new")


def test_build_writes_report_charts_and_play_numbers(tmp_path):
    root, out = tmp_path / "runs", tmp_path / "out"
    for budget, truth in (("2.0", 0.06), ("1.0", -0.03), ("0.4", 0.0)):
        for seed in range(2):
            write_market(root, budget, seed, truth, 0.05)
            write_market(root, budget, seed, truth, truth, design="budget_split")
            write_market(root, budget, seed, truth, 0.04 if seed == 0 else truth,
                         design="switchback_4h")
    report.main(["--root", str(root), "--seeds", "2", "--source", "Test run", "--out", str(out)])

    text = (out / "README.md").read_text(encoding="utf-8")
    assert "Source: Test run, 2 seeds." in text
    assert "No results yet" not in text
    assert "## 6. Limits" in text
    links = re.findall(r"!\[.*?\]\((.*?)\)", text)
    for name in ("figures/decisions.png", "figures/bias.png"):
        assert name in links
        assert (out / name).stat().st_size > 10_000
    # the map charts come from scripts/decision_map.py and are saved in the repo
    for link in links:
        assert (Path("report") / link).stat().st_size > 10_000

    play = json.loads((out / "results.json").read_text(encoding="utf-8"))
    assert play["ship_threshold_pct"] == 0.5
    assert play["seeds"] == 2
    assert play["results"]["medium"] == {
        "truth": -3.0, "naive_user": 5.0, "budget_split": -3.0,
        "switchback_4h": 0.5,
        "wrong_calls": {"naive_user": 2, "switchback_4h": 1, "budget_split": 0},
    }
    assert play["results"]["tight"]["truth"] == 0.0


def test_play_numbers_wait_for_all_three_budgets():
    designs = {"naive_user": ROW, "budget_split": ROW}
    assert report.play_numbers({"loose": designs, "medium": designs}, "x") is None
    one_missing = {b: designs for b in ("loose", "medium")} | {"tight": {"naive_user": ROW}}
    assert report.play_numbers(one_missing, "x") is None


@pytest.mark.parametrize(
    "args, message",
    [
        (["--seeds", "1", "--source", "x"], "at least 2 seeds"),
        (["--source", " "], "cannot be empty"),
        (["--source", "x"], "no runs found"),
    ],
)
def test_bad_input_stops_before_writing(tmp_path, args, message):
    out = tmp_path / "out"
    with pytest.raises(SystemExit, match=message):
        report.main(["--root", str(tmp_path / "none"), "--out", str(out), *args])
    assert not out.exists()


def test_committed_report_has_one_results_block():
    text = Path("report/README.md").read_text(encoding="utf-8")
    assert "\nx\n" in report.fill(text, "x")
