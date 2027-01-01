import copy
import io

import pyarrow.compute as pc
import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient

from analytics.estimators import Estimate, estimate
from analytics.inference import interval
from engine.runner import DEFAULT_CFG
from engine.simulator import run_experiment
from engine.writer import MetricsWriter
from service import jobs
from service.api import create_app
from service.schemas import RunConfig
from service.store import MemoryStore

SMALLEST = {
    "experiment": {"design": "naive_user", "master_seed": 3},
    "auction": {"budget_ratio": 0.4},
}


@pytest.fixture
def store():
    return MemoryStore()


@pytest.fixture
def client(store):
    return TestClient(create_app(store))


@pytest.fixture
def small(cfg):
    cfg = copy.deepcopy(cfg)
    cfg["traffic"] = {"auctions_per_day": 1_000, "pre_days": 1, "experiment_days": 2}
    cfg["auction"] = {"budget_ratio": 0.4}
    return cfg


def errors(response):
    assert response.status_code == 422, response.text
    return {e["field"]: e["message"] for e in response.json()["detail"]}


def test_post_returns_a_ticket_right_away(client, monkeypatch):
    monkeypatch.setattr(jobs, "run_experiment", lambda cfg: pytest.fail("ran inside the API"))
    r = client.post("/runs", json=SMALLEST)
    assert r.status_code == 202
    assert r.json() == {"run_id": 1, "status": "queued"}
    assert client.get(r.headers["Location"]).json()["status"] == "queued"
    assert client.post("/runs", json=SMALLEST).json()["run_id"] == 2


def test_left_out_settings_are_the_runner_defaults(client):
    client.post("/runs", json=SMALLEST)
    config = client.get("/runs/1").json()["config"]
    assert config["market"] == DEFAULT_CFG["market"]
    assert config["traffic"] == DEFAULT_CFG["traffic"]
    assert config["auction"] == {**DEFAULT_CFG["auction"], "budget_ratio": 0.4, "budget_mix": 0.0}
    assert config["experiment"] == {**DEFAULT_CFG["experiment"], **SMALLEST["experiment"]}


@pytest.mark.parametrize(
    "section, name, value",
    [
        ("auction", "budget_ratio", "banana"),
        ("auction", "budget_ratio", "0.4"),
        ("auction", "budget_ratio", -1),
        ("auction", "budget_ratio", 0),
        ("auction", "pacing", "fast"),
        ("auction", "mechanism", "second_price"),
        ("auction", "budget_mix", 1.5),
        ("auction", "budget_noise", -0.1),
        ("auction", "reserve_price", -1),
        ("experiment", "design", "coin_flip"),
        ("experiment", "master_seed", -1),
        ("experiment", "master_seed", 1.5),
        ("experiment", "master_seed", True),
        ("experiment", "switchback_window_sec", 0),
        ("experiment", "switchback_window_sec", 7000),
        ("experiment", "switchback_window_sec", 86400),
        ("experiment", "num_seeds", 50),
        ("market", "leak", 2),
        ("market", "num_users", 0),
        ("market", "lift_low", -1),
        ("market", "leek", 0.1),
        ("traffic", "auctions_per_day", 0),
        ("traffic", "experiment_days", 0),
        ("traffic", "pre_days", -1),
    ],
)
def test_bad_setting_is_refused_by_name(client, store, section, name, value):
    body = copy.deepcopy(SMALLEST)
    body.setdefault(section, {})[name] = value
    found = errors(client.post("/runs", json=body))
    assert list(found) == [f"{section}.{name}"]
    assert found[f"{section}.{name}"]
    assert store.get(1) is None


def test_settings_that_do_not_fit_together(client):
    body = {**SMALLEST, "auction": {"budget_ratio": None}}
    assert "pacing" in errors(client.post("/runs", json=body))["auction"]
    body["auction"]["pacing"] = "none"
    assert client.post("/runs", json=body).status_code == 202

    body = {**SMALLEST, "market": {"lift_low": 0.2, "lift_high": 0.1}}
    assert "lift_low" in errors(client.post("/runs", json=body))["market"]


def test_every_problem_is_reported_at_once(client):
    found = errors(client.post("/runs", json={"experiment": {}}))
    assert set(found) == {"experiment.design", "experiment.master_seed", "auction"}


@pytest.mark.parametrize("body", ["{not json", "", "[]", "null"])
def test_body_that_is_not_a_config(client, body):
    r = client.post("/runs", content=body, headers={"Content-Type": "application/json"})
    assert list(errors(r)) == ["body"]


@pytest.mark.parametrize("number", ["NaN", "Infinity", "1e999"])
def test_not_a_real_number(client, number):
    body = f"""{{"experiment": {{"design": "cluster", "master_seed": 1}},
                "auction": {{"budget_ratio": {number}}}}}"""
    r = client.post("/runs", content=body, headers={"Content-Type": "application/json"})
    assert list(errors(r)) == ["auction.budget_ratio"]


def test_unknown_run(client):
    for path in ("/runs/99", "/runs/99/results", "/runs/99/metrics.parquet"):
        r = client.get(path)
        assert r.status_code == 404
        assert "99" in r.json()["detail"]
    assert list(errors(client.get("/runs/abc"))) == ["run_id"]


def test_results_wait_until_the_run_is_done(client, store):
    client.post("/runs", json=SMALLEST)
    for status in ("queued", "running"):
        for name in ("results", "metrics.parquet"):
            r = client.get(f"/runs/1/{name}")
            assert r.status_code == 409
            assert status in r.json()["detail"]
        if status == "queued":
            store.start(1)


def test_failed_run_says_why(client, store, monkeypatch):
    def crash(cfg):
        raise ValueError("out of cookies")

    monkeypatch.setattr(jobs, "run_experiment", crash)
    client.post("/runs", json=SMALLEST)
    jobs.execute(store, 1)
    run = client.get("/runs/1").json()
    assert (run["status"], run["error"]) == ("failed", "ValueError: out of cookies")
    r = client.get("/runs/1/results")
    assert r.status_code == 409
    assert "out of cookies" in r.json()["detail"]


def test_a_run_is_not_done_twice(client, store):
    client.post("/runs", json=SMALLEST)
    store.start(1)
    with pytest.raises(ValueError, match="running"):
        jobs.execute(store, 1)


@pytest.mark.parametrize(
    "design, window, folder",
    [
        ("naive_user", 14400, "naive_user"),
        ("budget_split", 14400, "budget_split"),
        ("cluster", 14400, "cluster"),
        ("switchback", 14400, "switchback_4h"),
        ("switchback", 7200, "switchback_4h"),  # 2 hours has no folder name of its own
    ],
)
def test_real_run_matches_the_batch_files(client, store, small, design, window, folder, tmp_path):
    small["experiment"].update(design=design, switchback_window_sec=window)
    assert client.post("/runs", json=small).status_code == 202
    jobs.execute(store, 1)
    assert client.get("/runs/1").json()["status"] == "done"
    results = client.get("/runs/1/results").json()

    # same config without the service
    path = tmp_path / "metrics.parquet"
    writer = MetricsWriter(path)
    writer.add(run_experiment(RunConfig(**small).model_dump()))
    writer.close()
    table = pq.ParquetFile(path).read()

    r = client.get("/runs/1/metrics.parquet")
    assert r.status_code == 200
    assert pq.ParquetFile(io.BytesIO(r.content)).read().equals(table)

    est = estimate(path, folder)
    low, high = interval(est)
    assert results["estimate"] == {"lift": est.lift, "low": low, "high": high}
    assert low < est.lift < high
    assert results["no_estimate_reason"] is None

    rows = results["rows"]
    assert {row["day"] for row in rows} == {-1, 0, 1}
    assert sum(row["auctions"] for row in rows) == pc.sum(table["auctions"]).as_py()
    for row in rows:
        same = pc.and_(pc.equal(table["day"], row["day"]), pc.equal(table["arm"], row["arm"]))
        part = table.filter(same)
        assert row["auctions"] == pc.sum(part["auctions"]).as_py()
        assert row["clicks"] == pc.sum(part["clicks"]).as_py()
        assert row["revenue"] == pytest.approx(pc.sum(part["revenue"]).as_py())


@pytest.mark.parametrize(
    "design, days, pre_days, reason",
    [
        ("global_control", 2, 1, "same arm"),
        ("global_treatment", 2, 1, "same arm"),
        ("switchback", 1, 1, "at least 2 units"),
        ("cluster", 2, 0, "positive experiment and pre totals"),
    ],
)
def test_run_without_a_lift_says_why(client, store, small, design, days, pre_days, reason):
    small["experiment"]["design"] = design
    small["traffic"].update(experiment_days=days, pre_days=pre_days)
    client.post("/runs", json=small)
    jobs.execute(store, 1)
    results = client.get("/runs/1/results").json()
    assert results["estimate"] is None
    assert reason in results["no_estimate_reason"]
    assert results["rows"]
    assert client.get("/runs/1/metrics.parquet").status_code == 200


def test_interval_too_wide_for_json(monkeypatch):
    monkeypatch.setattr(jobs, "estimate", lambda path, design: Estimate(0.1, 1e4, 1))
    with pytest.warns(RuntimeWarning):
        result = jobs.measure("unused", "naive_user")
    assert result["estimate"] is None
    assert "too little data" in result["no_estimate_reason"]
