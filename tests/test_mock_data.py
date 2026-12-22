import numpy as np
import pyarrow.parquet as pq
import pytest

from scripts.mock_data import build_mock


def revenue_per_auction(t, mask):
    return t["revenue"][mask].sum() / t["auctions"][mask].sum()


def test_mock_file_counts_and_effect(cfg, tmp_path):
    path = tmp_path / "metrics.parquet"
    build_mock(cfg, path, seed=1)
    t = {k: np.array(v) for k, v in pq.read_table(path).to_pydict().items()}

    # 5 days x 20000 auctions, Poisson noise ~ sqrt(100000) = 316
    assert abs(t["auctions"].sum() - 100_000) < 1500

    pre, exp = t["day"] < 0, t["day"] >= 0
    # pre-period: no treatment effect, ratio ~ 1 (se ~ 0.01)
    pre_ratio = revenue_per_auction(t, pre & (t["arm"] == 1)) / revenue_per_auction(
        t, pre & (t["arm"] == 0)
    )
    assert 0.95 < pre_ratio < 1.05
    # experiment: +5% on treatment (se ~ 0.008)
    exp_ratio = revenue_per_auction(t, exp & (t["arm"] == 1)) / revenue_per_auction(
        t, exp & (t["arm"] == 0)
    )
    assert 1.02 < exp_ratio < 1.08


@pytest.mark.parametrize(
    "design", ["global_control", "global_treatment", "cluster", "switchback", "budget_split"]
)
def test_mock_runs_for_every_design(cfg, tmp_path, design):
    cfg["experiment"]["design"] = design
    path = tmp_path / "metrics.parquet"
    build_mock(cfg, path, seed=1)
    assert pq.read_table(path).num_rows > 0
