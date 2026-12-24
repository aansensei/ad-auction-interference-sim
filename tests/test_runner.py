import copy
import json

import pyarrow.parquet as pq
import pytest

from analytics.evaluate import evaluate
from analytics.plan import build_rows
from analytics.report import collect, make_table
from engine import runner
from engine.runner import BUDGETS, DESIGNS, PLAN_LEAKS, make_config, make_jobs, run_batch, run_one


@pytest.fixture
def small_cfg(cfg):
    cfg = copy.deepcopy(cfg)
    cfg["traffic"] = {"auctions_per_day": 1_000, "pre_days": 1, "experiment_days": 2}
    cfg["auction"] = {"mechanism": "first_price", "reserve_price": 0.0, "pacing": "pid"}
    return cfg


def read_file(path):
    return pq.ParquetFile(path).read()


def test_every_run_has_its_own_folder(small_cfg, tmp_path):
    jobs = make_jobs(small_cfg, tmp_path, 2, leaks=PLAN_LEAKS)
    paths = {path for _, path in jobs}
    assert len(paths) == len(jobs) == 2 * len(PLAN_LEAKS) * len(BUDGETS) * len(DESIGNS)
    expected = "leak=low/design=switchback_4h/budget=0.4/seed=1/metrics.parquet"
    assert tmp_path / expected in paths


def test_budget_name_sets_the_wallet_config(small_cfg):
    tight = make_config(small_cfg, "naive_user", "0.4", 3)["auction"]
    assert (tight["pacing"], tight["budget_ratio"]) == ("pid", 0.4)
    free = make_config(small_cfg, "naive_user", "unlimited", 3)["auction"]
    assert (free["pacing"], free["budget_ratio"]) == ("none", None)


def test_batch_saves_run_info_and_skips_finished_runs(small_cfg, tmp_path, monkeypatch):
    jobs = make_jobs(small_cfg, tmp_path, 1, ["0.4"], ["naive_user", "budget_split"])
    run_batch(jobs, workers=2)
    cfg, path = jobs[0]
    info = json.loads(path.with_name("run.json").read_text())
    assert info["config"] == cfg
    assert info["seed"] == 0
    assert info["seconds"] > 0
    assert info["commit"]

    def fail(*args):
        raise AssertionError("ran again")

    monkeypatch.setattr(runner, "run_one", fail)
    run_batch(jobs, workers=2)

    # another config in the same folder must not count as done
    cfg["market"]["leak"] = 0.5
    with pytest.raises(AssertionError):
        run_batch(jobs, workers=2)


def test_budget_noise_option_is_saved_and_counts_as_another_config(tmp_path, capsys):
    args = ["--root", str(tmp_path), "--seeds", "1", "--budgets", "0.4", "--designs", "naive_user"]
    args += ["--auctions-per-day", "1000", "--pre-days", "1", "--days", "2", "--users", "500"]
    path = tmp_path / "design=naive_user/budget=0.4/seed=0/run.json"

    runner.main(args)
    exact = read_file(path.with_name("metrics.parquet"))
    assert json.loads(path.read_text())["config"]["auction"]["budget_noise"] == 0.0

    runner.main([*args, "--budget-noise", "0.5"])
    assert json.loads(path.read_text())["config"]["auction"]["budget_noise"] == 0.5
    assert not read_file(path.with_name("metrics.parquet")).equals(exact)

    capsys.readouterr()
    runner.main([*args, "--budget-noise", "0.5"])
    assert "1 already done" in capsys.readouterr().out


def test_parallel_run_gives_the_same_table_as_a_single_run(small_cfg, tmp_path):
    jobs = make_jobs(small_cfg, tmp_path / "a", 2, ["0.4"], ["naive_user"])
    run_batch(jobs, workers=2)
    cfg, path = jobs[1]
    run_one(cfg, tmp_path / "b" / "metrics.parquet")
    assert read_file(path).equals(read_file(tmp_path / "b" / "metrics.parquet"))


def test_analytics_can_read_the_batch(small_cfg, tmp_path):
    run_batch(make_jobs(small_cfg, tmp_path, 2, ["0.4"]), workers=2)
    for design in set(DESIGNS) - {"global_control", "global_treatment"}:
        assert evaluate(tmp_path, design, "0.4", range(2))["seeds"] == 2
    assert "Switchback, 12 hours" in make_table(collect(tmp_path, range(2)), 2)


def test_plan_page_can_read_the_batch(small_cfg, tmp_path):
    small_cfg["traffic"].update(auctions_per_day=500, experiment_days=28)
    designs = ["global_control", "global_treatment", "naive_user"]
    run_batch(make_jobs(small_cfg, tmp_path, 1, ["0.4"], designs, PLAN_LEAKS), workers=2)
    assert len(build_rows(tmp_path, range(1))) == len(PLAN_LEAKS) * 3  # 7, 14 and 28 days


def test_bid_log_is_saved_next_to_the_metrics(small_cfg, tmp_path):
    path = tmp_path / "metrics.parquet"
    run_one(make_config(small_cfg, "naive_user", "0.4", 0), path, bid_log=True)
    log = read_file(tmp_path / "bids.parquet")
    assert log.column_names == ["auction", "day", "arm", "adv_id", "bid"]
    assert log.num_rows > read_file(path)["auctions"].to_numpy().sum()
