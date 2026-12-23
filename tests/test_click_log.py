import numpy as np

from algorithms.market import generate_market, predict_ctr
from scripts.click_log import make_click_log

SMALL_CFG = {
    "market": {
        "num_users": 300,
        "num_advertisers": 40,
        "latent_dim": 4,
        "num_segments": 4,
        "leak": 0.1,
        "lift_low": -0.10,
        "lift_high": 0.20,
    }
}


def test_click_log_deterministic_and_dtypes():
    m = generate_market(SMALL_CFG, np.random.default_rng(0))
    a = make_click_log(SMALL_CFG, m, np.random.default_rng(5), days=2, per_day=5_000)
    b = make_click_log(SMALL_CFG, m, np.random.default_rng(5), days=2, per_day=5_000)
    for k in ("day", "user_id", "adv_id", "click", "explore"):
        assert np.array_equal(a[k], b[k])
    assert a["day"].dtype == np.int16
    assert a["user_id"].dtype == np.int32
    assert a["adv_id"].dtype == np.int32
    assert a["click"].dtype == bool
    assert a["explore"].dtype == bool


def test_click_log_explore_rate_coverage_and_clicks():
    cfg = SMALL_CFG
    m = generate_market(cfg, np.random.default_rng(1))
    log = make_click_log(cfg, m, np.random.default_rng(2), days=3, per_day=20_000, explore=0.1)
    n = len(log["day"])
    exp = log["explore"]

    exp_se = np.sqrt(0.1 * 0.9 / n)
    assert abs(exp.mean() - 0.1) < 4 * exp_se

    n_advs = cfg["market"]["num_advertisers"]
    pair_ids = log["user_id"].astype(np.int64) * n_advs + log["adv_id"].astype(np.int64)
    exp_pairs = pair_ids[exp]
    non_pairs = pair_ids[~exp][: len(exp_pairs)]
    exp_cov = len(np.unique(exp_pairs)) / len(exp_pairs)
    non_cov = len(np.unique(non_pairs)) / len(non_pairs)
    assert exp_cov > non_cov

    true_p = predict_ctr(m, log["user_id"], log["adv_id"], 0)
    click_se = np.sqrt((true_p * (1 - true_p)).sum()) / n
    assert abs(log["click"].mean() - true_p.mean()) < 4 * click_se


def test_only_own_segment_is_shown_when_leak_is_zero():
    cfg = {"market": {**SMALL_CFG["market"], "leak": 0.0}}
    m = generate_market(cfg, np.random.default_rng(3))
    # every segment needs an adv, else everyone joins by design
    assert len(np.unique(m.adv_segment)) == 4
    log = make_click_log(cfg, m, np.random.default_rng(4), days=1, per_day=5_000)
    assert np.array_equal(m.user_segment[log["user_id"]], m.adv_segment[log["adv_id"]])
