import copy

import pyarrow.parquet as pq
import pytest

from analytics.ground_truth import true_lift
from analytics.read import metrics_path
from scripts.run_globals import main, run_and_save, run_globals

DESIGNS = [
    "global_control",
    "global_treatment",
    "naive_user",
    "cluster",
    "switchback_4h",
    "budget_split",
]


def read_file(path):
    # read_table would add the folder names (design=..., seed=...) as columns
    return pq.ParquetFile(path).read()


@pytest.fixture
def replay_cfg(cfg):
    cfg = copy.deepcopy(cfg)
    cfg["traffic"] = {"auctions_per_day": 3_000, "pre_days": 1, "experiment_days": 2}
    cfg["auction"] = {"mechanism": "first_price", "reserve_price": 0.0, "pacing": "pid"}
    return cfg


@pytest.mark.parametrize("budget", ["unlimited", "0.4"])
@pytest.mark.parametrize("design", DESIGNS)
def test_same_seed_writes_the_same_table(replay_cfg, tmp_path, design, budget):
    # compare table contents, not file bytes
    a = read_file(run_and_save(replay_cfg, design, 5, tmp_path / "a", budget))
    b = read_file(run_and_save(replay_cfg, design, 5, tmp_path / "b", budget))
    assert a.num_rows > 0
    assert a.equals(b)


def test_other_seed_writes_another_table(replay_cfg, tmp_path):
    a = read_file(run_and_save(replay_cfg, "global_control", 5, tmp_path))
    b = read_file(run_and_save(replay_cfg, "global_control", 6, tmp_path))
    assert not a.equals(b)


def test_globals_share_arrivals_and_have_no_lift_without_treatment(replay_cfg, tmp_path):
    replay_cfg["market"].update(lift_low=0.0, lift_high=0.0)
    control, treatment, lift = run_globals(replay_cfg, 5, tmp_path)
    c, t = read_file(control), read_file(treatment)
    assert lift == 0
    assert c.drop_columns("arm").equals(t.drop_columns("arm"))


def test_command_saves_both_files_and_prints_the_lift(tmp_path, capsys):
    args = "--seed 3 --auctions-per-day 2000 --pre-days 1 --days 1"
    main(["--root", str(tmp_path), *args.split()])
    control = metrics_path(tmp_path, "global_control", "unlimited", 3)
    treatment = metrics_path(tmp_path, "global_treatment", "unlimited", 3)
    assert f"revenue lift={true_lift(treatment, control):+.4f}" in capsys.readouterr().out


def test_command_uses_the_leak_option(tmp_path):
    tables = []
    for leak in ("0", "1"):
        root = tmp_path / leak
        args = f"--auctions-per-day 2000 --pre-days 1 --days 1 --leak {leak}"
        main(["--root", str(root), *args.split()])
        tables.append(read_file(metrics_path(root, "global_control", "unlimited", 0)))
    assert not tables[0].equals(tables[1])
