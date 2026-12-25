import json

import pytest

from scripts.export_markets import export, main
from tests.test_report import write_market


def write_markets(root, pairs):
    for budget in ("2.0", "1.0", "0.4"):
        for seed, (truth, lift) in enumerate(pairs):
            write_market(root, budget, seed, truth, lift)
            write_market(root, budget, seed, truth, truth, design="budget_split")


def test_each_market_keeps_its_own_numbers_and_call(tmp_path):
    # wrong launch, right launch, missed launch, right wait
    write_markets(tmp_path, [(-0.02, 0.05), (0.05, 0.06), (0.05, 0.004), (-0.01, 0.0)])
    out = tmp_path / "web" / "markets.json"
    data = export(tmp_path, 4, "Test markets", out)
    medium = data["budgets"]["medium"]
    assert medium["truth_pct"] == [-2.0, 5.0, 5.0, -1.0]
    assert medium["naive_user"] == {
        "lift_pct": [5.0, 6.0, 0.4, 0.0],
        "launch": [True, True, False, False],
        "wrong": [True, False, True, False],
    }
    assert medium["budget_split"]["wrong"] == [False] * 4
    assert set(data["budgets"]) == {"loose", "medium", "tight"}
    assert json.loads(out.read_text(encoding="utf-8")) == data


def test_bad_arguments_stop_early(tmp_path):
    with pytest.raises(SystemExit):
        main(["--root", str(tmp_path), "--seeds", "0", "--source", "x"])
    with pytest.raises(SystemExit):
        main(["--root", str(tmp_path), "--source", " "])
