import json
from pathlib import Path

from scripts.web_findings import number_cells, percent, report_tables

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "frontend/public/data/findings.json").read_text(encoding="utf-8"))
REPORT = (ROOT / "report/README.md").read_text(encoding="utf-8")


def test_rounding():
    assert percent(0.0088513747) == 0.89
    assert percent(0.0000623973) == 0.01
    assert percent(-0.00071460483, 3) == -0.071
    assert percent(0.2937567484, 0) == 29


def test_split():
    split, _, _ = report_tables(REPORT)
    budget = DATA["split"]["budget"]
    sizes = DATA["split"]["sizes"]
    assert len(budget) == 7
    assert len(sizes) == 3
    assert [x["level"] for x in budget] == number_cells(split[0][0])
    assert [x["lostPct"] for x in budget] == number_cells(split[0][1])
    assert [x["lostPct"] for x in sizes] == number_cells(split[1][1])
    assert all(x["markets"] == 50 for x in budget)
    assert [x["markets"] for x in sizes] == [10, 50, 10]


def test_money():
    _, money, _ = report_tables(REPORT)
    data = DATA["money"]
    assert (data["tests"], data["good"], data["bad"], data["markets"]) == (900, 342, 252, 50)
    assert data["horizons"] == [28, 90, 180, 365]
    assert len(DATA["designs"]) == 4
    for design in DATA["designs"]:
        values = data["breakEven"][design["id"]]
        row = next(r for r in money[1] if r[0] == design["label"])
        assert values == number_cells(row)
        assert all(isinstance(x, int) and 0 <= x <= 100 for x in values)
    for key, values in data["revenuePct"].items():
        label = next((d["label"] for d in DATA["designs"] if d["id"] == key),
                     "Launch everything untested")
        assert values == number_cells(next(r for r in money[0] if r[0] == label))


def test_stress():
    _, _, stress = report_tables(REPORT)
    assert len(DATA["stress"]) == 3
    for market in DATA["stress"]:
        col = stress[1][0].index(market["label"])
        assert market["tests"] == 180
        assert market["markets"] == 20
        assert [market["good"], market["bad"]] == [
            int(x) for x in stress[1][-1][col].split(" and ")
        ]
        assert set(market["decisions"]) == {d["id"] for d in DATA["designs"]}
        for design in DATA["designs"]:
            counts = market["decisions"][design["id"]]
            row = next(r for r in stress[1] if r[0] == design["label"])
            assert [counts["badShipped"], counts["goodMissed"]] == [
                int(x) for x in row[col].split("/")
            ]
            assert 0 <= counts["badShipped"] <= market["bad"]
            assert 0 <= counts["goodMissed"] <= market["good"]
            assert len(counts["badMarks"]) == market["bad"]
            assert len(counts["goodMarks"]) == market["good"]
            assert all(isinstance(flag, bool) for flag in counts["badMarks"] + counts["goodMarks"])
            assert sum(counts["badMarks"]) == counts["badShipped"]
            assert sum(counts["goodMarks"]) == counts["goodMissed"]
    assert DATA["decisionThresholdPct"] == 0.5
