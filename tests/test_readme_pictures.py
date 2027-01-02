import json
import xml.etree.ElementTree as ET
from pathlib import Path

import pytest

from scripts.readme_pictures import draw_wall, main

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "frontend" / "public" / "data"
NAMES = ["main-finding.svg", "main-finding-phone.svg", "shared-wallet.svg",
         "shared-wallet-phone.svg"]


@pytest.mark.parametrize("name", NAMES)
def test_saved_pictures_match_the_data_of_the_web_app(tmp_path, name):
    main(["--data", str(DATA), "--out", str(tmp_path)])
    saved = (ROOT / ".github" / "images" / name).read_text(encoding="utf-8")
    assert (tmp_path / name).read_text(encoding="utf-8") == saved
    # GitHub shows a broken image when the file is not valid XML
    ET.fromstring(saved)
    assert "prefers-reduced-motion" in saved


def test_wall_counts_come_from_the_markets():
    markets = json.loads((DATA / "markets.json").read_text(encoding="utf-8"))
    results = json.loads((DATA / "results.json").read_text(encoding="utf-8"))
    markets["budgets"]["medium"]["naive_user"]["wrong"][0] = False
    svg = draw_wall(markets, results)
    n = markets["seeds"]
    assert f"{n - 1} of {n} were wrong" in svg
    # a market with a right call shows no empty card
    assert svg.count('stroke="#c2551a"') == n - 1


def test_architecture_has_two_routes_and_a_shared_simulator(tmp_path):
    main(["--data", str(DATA), "--out", str(tmp_path)])
    saved = (ROOT / ".github" / "images" / "architecture.svg").read_text(encoding="utf-8")
    assert (tmp_path / "architecture.svg").read_text(encoding="utf-8") == saved
    svg = ET.fromstring(saved)
    assert "same simulator" in svg.attrib["aria-label"]
    assert "Postgres" in svg.attrib["aria-label"]
    assert saved.count(">Simulator</text>") == 1
