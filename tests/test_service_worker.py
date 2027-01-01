"""These need a real Postgres: set DATABASE_URL. Each test gets a schema (a folder for tables)
of its own, so runs you already have in that database are not touched."""

import copy
import io
import os
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path

import psycopg
import pyarrow.parquet as pq
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import make_conninfo

from service import jobs, worker
from service.api import create_app
from service.postgres import PostgresStore
from service.schemas import RunConfig
from service.store import MemoryStore

URL = os.environ.get("DATABASE_URL")
if not URL:
    if os.environ.get("CI"):
        # skipping here would leave CI green w/o testing the queue
        raise RuntimeError("DATABASE_URL is not set in CI")
    pytest.skip("needs Postgres, set DATABASE_URL", allow_module_level=True)

ROOT = Path(__file__).parents[1]


@pytest.fixture
def url():
    schema = f"test_{uuid.uuid4().hex}"
    with psycopg.connect(URL, autocommit=True) as con:
        con.execute(f"CREATE SCHEMA {schema}")
        # lock_timeout: if the queue ever waits for a lock, the test fails and does not hang
        yield make_conninfo(URL, options=f"-c search_path={schema} -c lock_timeout=5000")
        con.execute(f"DROP SCHEMA {schema} CASCADE")


@pytest.fixture
def store(url):
    store = PostgresStore(url)
    store.setup()
    return store


@pytest.fixture(params=["memory", "postgres"])
def any_store(request):
    return MemoryStore() if request.param == "memory" else request.getfixturevalue("store")


@pytest.fixture
def small(cfg):
    cfg = copy.deepcopy(cfg)
    cfg["traffic"] = {"auctions_per_day": 1_000, "pre_days": 1, "experiment_days": 2}
    cfg["auction"] = {"budget_ratio": 0.4}
    return cfg


def wait_for(check, seconds=30):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if check():
            return
        time.sleep(0.05)
    pytest.fail("waited too long")


def make_stale(url, run_id):
    with psycopg.connect(url) as con:
        con.execute(
            "UPDATE runs SET heartbeat_at = now() - interval '61 seconds' WHERE id = %s", [run_id]
        )


def test_both_stores_behave_the_same(any_store):
    config = {"b": 0.1, "a": [1, None, 1e-9], "seed": 2**63 - 1}
    assert any_store.claim() is None
    assert any_store.get(1) is None
    assert any_store.get(10**30) is None
    assert any_store.metrics(1) is None

    first, second = any_store.create(config), any_store.create({})
    assert (first.id, first.status) == (1, "queued")
    assert any_store.get(1) == first
    assert list(any_store.get(1).config) == ["b", "a", "seed"]

    run = any_store.claim()
    assert (run.id, run.status, run.tries, run.config) == (1, "running", 1, config)
    assert any_store.heartbeat(run)
    assert any_store.finish(run, {"rows": [0.1]}, b"\x00\xff")
    done = any_store.get(1)
    assert (done.status, done.results, done.error) == ("done", {"rows": [0.1]}, None)
    assert any_store.metrics(1) == b"\x00\xff"

    # a finished run cannot change any more
    assert not any_store.heartbeat(run)
    assert not any_store.finish(run, {}, b"")
    assert not any_store.fail(run, "late")
    assert any_store.get(1) == done

    run = any_store.claim()
    assert run.id == second.id
    assert any_store.fail(run, "no cookies")
    assert (any_store.get(2).status, any_store.get(2).error) == ("failed", "no cookies")
    assert any_store.claim() is None


def test_workers_never_take_the_same_run(store):
    n_runs, n_workers = 40, 8
    for _ in range(n_runs):
        store.create({})
    barrier = threading.Barrier(n_workers)
    taken = [[] for _ in range(n_workers)]

    def take_all(mine):
        barrier.wait()
        while run := store.claim():
            mine.append(run.id)

    threads = [threading.Thread(target=take_all, args=(mine,)) for mine in taken]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(sum(taken, [])) == list(range(1, n_runs + 1))
    assert sum(bool(mine) for mine in taken) > 1  # otherwise nobody was racing


def test_claim_skips_a_locked_run_and_does_not_wait(store, url):
    store.create({})
    store.create({})
    with psycopg.connect(url) as other:
        other.execute("SELECT 1 FROM runs WHERE id = 1 FOR UPDATE")
        start = time.monotonic()
        assert store.claim().id == 2
        assert store.claim() is None
        assert time.monotonic() - start < 5
    assert store.claim().id == 1


def test_many_processes_can_set_up_together(url):
    errors = []
    barrier = threading.Barrier(8)

    def setup():
        barrier.wait()
        try:
            PostgresStore(url).setup()
        except psycopg.Error as e:
            errors.append(e)

    threads = [threading.Thread(target=setup) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []


def test_run_of_a_dead_worker_is_taken_again_and_the_old_worker_is_ignored(store, url):
    store.create({})
    old = store.claim()
    assert store.claim() is None  # still alive

    make_stale(url, 1)
    new = store.claim()
    assert (new.id, new.tries) == (1, 2)

    assert not store.heartbeat(old)
    assert not store.finish(old, {"from": "old"}, b"old")
    assert not store.fail(old, "old")
    assert store.get(1).status == "running"
    assert store.finish(new, {"from": "new"}, b"new")
    assert store.get(1).results == {"from": "new"}
    assert store.metrics(1) == b"new"


def test_gives_up_after_3_tries(store, url):
    store.create({})
    for tries in (1, 2, 3):
        assert store.claim().tries == tries
        make_stale(url, 1)
    assert store.claim() is None
    run = store.get(1)
    assert (run.status, run.error) == ("failed", "the worker stopped 3 times before finishing")


def test_heartbeats_keep_a_slow_run(url, monkeypatch):
    store = PostgresStore(url, stale_sec=1)
    store.setup()
    store.create({})
    stolen = []

    def slow(store, run):
        end = time.monotonic() + 2.5
        while time.monotonic() < end:
            stolen.append(store.claim())
            time.sleep(0.1)
        return store.finish(run, {}, b"")

    monkeypatch.setattr(jobs, "execute", slow)
    assert worker.work_once(store, heartbeat_sec=0.1)
    assert set(stolen) == {None}
    assert (store.get(1).status, store.get(1).tries) == ("done", 1)


def test_an_error_in_the_simulator_is_not_tried_again(store, monkeypatch):
    def crash(cfg):
        raise ValueError("bad\0luck")

    monkeypatch.setattr(jobs, "run_experiment", crash)
    store.create({})
    assert worker.work_once(store)
    assert (store.get(1).status, store.get(1).error) == ("failed", "ValueError: badluck")
    assert not worker.work_once(store)


def test_api_and_worker_give_the_same_answer_as_memory(store, small):
    answers = []
    for s in (store, MemoryStore()):
        with TestClient(create_app(s)) as client:
            assert client.post("/runs", json=small).json() == {"run_id": 1, "status": "queued"}
            assert client.get("/runs/1/results").status_code == 409
            assert worker.work_once(s)
            table = pq.ParquetFile(io.BytesIO(client.get("/runs/1/metrics.parquet").content))
            answers.append(
                (client.get("/runs/1").json(), client.get("/runs/1/results").json(), table.read())
            )
    assert answers[0] == answers[1]
    assert answers[0][0]["status"] == "done"


def test_api_uses_postgres_when_the_address_is_set(url, small, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", url)
    with TestClient(create_app()) as client:
        client.post("/runs", json=small)
    # a new app, like after a restart
    with TestClient(create_app()) as client:
        assert client.get("/runs/1").json()["status"] == "queued"


def test_killed_worker_loses_nothing(url, small):
    store = PostgresStore(url)
    store.setup()
    big = copy.deepcopy(small)
    big["traffic"] = {"auctions_per_day": 200_000, "pre_days": 7, "experiment_days": 30}
    store.create(RunConfig(**big).model_dump())

    command = [sys.executable, "-m", "service.worker"]
    env = {**os.environ, "DATABASE_URL": url}
    process = subprocess.Popen(command, cwd=ROOT, env=env)
    try:
        wait_for(lambda: store.get(1).status != "queued")
        assert store.get(1).status == "running"
        process.kill()
        process.wait()
        assert store.get(1).status == "running"  # nobody told the database

        # swap in a small config so the second try is fast
        with psycopg.connect(url) as con:
            config = RunConfig(**small).model_dump_json()
            con.execute("UPDATE runs SET config = %s", [config])
        make_stale(url, 1)
        process = subprocess.Popen(command, cwd=ROOT, env=env)
        wait_for(lambda: store.get(1).status != "running")
        run = store.get(1)
        assert (run.status, run.tries) == ("done", 2)
        assert store.metrics(1)
    finally:
        process.kill()
        process.wait()


def test_worker_needs_an_address(monkeypatch):
    monkeypatch.delenv("DATABASE_URL")
    with pytest.raises(SystemExit, match="DATABASE_URL"):
        worker.main()
