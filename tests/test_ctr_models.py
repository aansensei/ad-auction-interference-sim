from types import SimpleNamespace

import numpy as np
import pytest

from algorithms.ctr_models import (
    CTRModel,
    count_log,
    fit_mean,
    fit_mf,
    log_loss,
    mf_gradients,
    rescale,
)
from algorithms.market import generate_market, predict_ctr
from scripts.click_log import make_click_log
from scripts.ctr_report import choose_mf, draw_eval_auctions, eval_winners, split_log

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
DAYS = 7
PER_DAY = 20_000
EVAL_AUCTIONS = 20_000


def _total_loss(U, V, b, b0, shows, clicks, reg):
    z = np.clip(b + U @ V.T, -30, 30)
    p = 1 / (1 + np.exp(-z))
    nll = -(clicks * np.log(p) + (shows - clicks) * np.log(1 - p)).sum()
    penalty = 0.5 * reg * ((U**2).sum() + (V**2).sum() + ((b - b0) ** 2).sum())
    return float(nll + penalty)


def _row_losses(p, click):
    p = np.clip(np.asarray(p, dtype=np.float64), 1e-12, 1 - 1e-12)
    y = np.asarray(click, dtype=np.float64)
    return -(y * np.log(p) + (1 - y) * np.log(1 - p))


@pytest.fixture(scope="module")
def fitted_seeds():
    results = []
    n_users = SMALL_CFG["market"]["num_users"]
    n_advs = SMALL_CFG["market"]["num_advertisers"]
    dim = SMALL_CFG["market"]["latent_dim"]
    for seed in range(8):
        rng = np.random.default_rng(seed)
        market = generate_market(SMALL_CFG, rng)
        log = make_click_log(SMALL_CFG, market, rng, days=DAYS, per_day=PER_DAY)
        train, val, test = split_log(log)
        shows, clicks = count_log(
            train["user_id"], train["adv_id"], train["click"], n_users, n_advs
        )
        mean_model = fit_mean(shows, clicks)
        _, mf_raw, mf_scaled = choose_mf(shows, clicks, val, dim, (8, 16, 32), rng)
        low_reg_raw = fit_mf(shows, clicks, dim=dim, reg=2, rng=np.random.default_rng(100 + seed))
        low_reg_scaled = rescale(low_reg_raw, val["user_id"], val["adv_id"], val["click"])
        u_eval, eligible = draw_eval_auctions(SMALL_CFG, market, rng, EVAL_AUCTIONS)
        results.append(
            {
                "market": market,
                "test": test,
                "mean": mean_model,
                "mf_raw": mf_raw,
                "mf_scaled": mf_scaled,
                "low_reg_raw": low_reg_raw,
                "low_reg_scaled": low_reg_scaled,
                "u_eval": u_eval,
                "eligible": eligible,
            }
        )
    return results


def test_mf_gradients_match_central_differences():
    rng = np.random.default_rng(7)
    U = rng.normal(0.0, 0.3, (5, 2))
    V = rng.normal(0.0, 0.3, (4, 2))
    b0 = rng.normal(-2.5, 0.3, 4)
    b = b0 + rng.normal(0.0, 0.2, 4)
    shows = rng.integers(0, 8, (5, 4)).astype(np.float64)
    clicks = rng.integers(0, shows + 1).astype(np.float64)
    reg = 3.5

    grads = mf_gradients(U, V, b, b0, shows, clicks, reg)
    eps = 1e-6
    for arr, grad in zip((U, V, b), grads, strict=True):
        numeric = np.zeros_like(arr)
        for idx in np.ndindex(arr.shape):
            orig = arr[idx]
            arr[idx] = orig + eps
            hi = _total_loss(U, V, b, b0, shows, clicks, reg)
            arr[idx] = orig - eps
            lo = _total_loss(U, V, b, b0, shows, clicks, reg)
            arr[idx] = orig
            numeric[idx] = (hi - lo) / (2 * eps)
        denom = np.maximum(np.abs(grad) + np.abs(numeric), 1e-8)
        assert np.max(np.abs(grad - numeric) / denom) < 1e-4


def test_fit_mean_hand_worked_and_zero_show_adv():
    shows = np.array([[6, 4, 0], [4, 6, 0]], dtype=np.float32)
    clicks = np.array([[1, 0, 0], [1, 0, 0]], dtype=np.float32)
    model = fit_mean(shows, clicks, strength=10)
    # overall CTR g = 2 / 20 = 0.1; adv 0: 3/20, adv 1: 1/20, adv 2: 1/10
    preds = model.predict(np.array([0, 0, 0]), np.array([0, 1, 2]))
    assert np.allclose(preds, [0.15, 0.05, 0.10], atol=1e-6)
    assert model.U.shape == (2, 0) and model.V.shape == (3, 0)


def test_validation_errors():
    shows = np.ones((2, 3), dtype=np.float32)
    clicks = np.zeros((2, 3), dtype=np.float32)
    with pytest.raises(ValueError):
        fit_mean(shows, clicks)
    with pytest.raises(ValueError):
        count_log(np.array([-1]), np.array([0]), np.array([True]), 2, 3)
    with pytest.raises(ValueError):
        count_log(np.array([0]), np.array([3]), np.array([True]), 2, 3)


def test_fit_mf_determinism():
    shows = np.full((10, 5), 4.0, dtype=np.float32)
    clicks = np.zeros((10, 5), dtype=np.float32)
    clicks[:5, :3] = 1.0
    m1 = fit_mf(shows, clicks, dim=2, reg=4, rng=np.random.default_rng(1))
    m2 = fit_mf(shows, clicks, dim=2, reg=4, rng=np.random.default_rng(1))
    m3 = fit_mf(shows, clicks, dim=2, reg=4, rng=np.random.default_rng(2))
    assert np.array_equal(m1.U, m2.U)
    assert np.array_equal(m1.V, m2.V)
    assert np.array_equal(m1.adv_logit, m2.adv_logit)
    assert not np.allclose(m1.U, m3.U)
    assert not np.allclose(m1.V, m3.V)


def test_mf_beats_mean_on_test_day_for_three_seeds(fitted_seeds):
    for item in fitted_seeds[:3]:
        test = item["test"]
        ll_mean = log_loss(item["mean"].predict(test["user_id"], test["adv_id"]), test["click"])
        ll_mf = log_loss(item["mf_scaled"].predict(test["user_id"], test["adv_id"]), test["click"])
        assert ll_mf < ll_mean


def test_winner_value_and_rescaling_across_eight_seeds(fitted_seeds):
    advs = np.arange(SMALL_CFG["market"]["num_advertisers"])
    mean_vals, mf_vals = [], []
    wins = 0
    for item in fitted_seeds:
        m = item["market"]
        u, eligible = item["u_eval"], item["eligible"]
        true_mat = predict_ctr(m, u[:, None], advs, 0)
        _, _, v_mean = eval_winners(
            m, u, eligible, true_mat, item["mean"].predict(u[:, None], advs)
        )
        _, _, v_mf = eval_winners(
            m, u, eligible, true_mat, item["mf_scaled"].predict(u[:, None], advs)
        )
        mean_vals.append(v_mean)
        mf_vals.append(v_mf)
        wins += v_mf > v_mean

        tw_raw, pw_raw, _ = eval_winners(
            m, u, eligible, true_mat, item["low_reg_raw"].predict(u[:, None], advs)
        )
        tw_sc, pw_sc, _ = eval_winners(
            m, u, eligible, true_mat, item["low_reg_scaled"].predict(u[:, None], advs)
        )
        assert abs(pw_sc - tw_sc) < abs(pw_raw - tw_raw)

    assert np.mean(mf_vals) > np.mean(mean_vals)
    assert wins >= 6


def test_winner_is_highest_value_times_ctr_among_eligible():
    market = SimpleNamespace(value=np.array([1.0, 3.0, 10.0]))
    pred = np.array([[0.09, 0.04, 0.05]])
    true = np.array([[0.09, 0.02, 0.05]])
    eligible = np.array([[True, True, False]])
    # bids 0.09, 0.12, (0.50 not eligible): adv 1 wins w/ true value 3 * 0.02
    result = eval_winners(market, np.array([0]), eligible, true, pred)
    assert np.allclose(result, (0.02, 0.04, 0.06))


def test_choose_mf_keeps_the_reg_with_lowest_validation_loss():
    rng = np.random.default_rng(31)
    market = generate_market(SMALL_CFG, rng)
    train, val, _ = split_log(make_click_log(SMALL_CFG, market, rng, DAYS, PER_DAY))
    shows, clicks = count_log(train["user_id"], train["adv_id"], train["click"], 300, 40)
    # reg = 10_000 shrinks the vectors to 0, so 16 must win in any order
    for regs in ((16, 10_000), (10_000, 16)):
        assert choose_mf(shows, clicks, val, 4, regs, np.random.default_rng(1))[0] == 16


def test_rescale_recovers_known_alpha_beta():
    rng = np.random.default_rng(11)
    n_users, n_advs, k, n_rows = 200, 40, 4, 50_000
    base = CTRModel(
        U=rng.normal(0.0, 0.7, (n_users, k)).astype(np.float32),
        V=rng.normal(0.0, 0.7, (n_advs, k)).astype(np.float32),
        adv_logit=rng.normal(-2.5, 0.4, n_advs).astype(np.float32),
    )
    alpha_true, beta_true = 0.3, 0.5
    user_id = rng.integers(0, n_users, n_rows, dtype=np.int32)
    adv_id = rng.integers(0, n_advs, n_rows, dtype=np.int32)
    offset = base.adv_logit[adv_id].astype(np.float64)
    dot = (base.U[user_id] * base.V[adv_id]).sum(axis=-1).astype(np.float64)
    p = 1 / (1 + np.exp(-(offset + alpha_true + beta_true * dot)))
    click = rng.random(n_rows) < p

    fitted = rescale(base, user_id, adv_id, click)
    assert base.alpha == 0.0 and base.beta == 1.0
    w = p * (1 - p)
    h01 = (w * dot).sum()
    H = np.array([[w.sum(), h01], [h01, (w * dot * dot).sum()]])
    se = np.sqrt(np.diag(np.linalg.inv(H)))
    assert abs(fitted.alpha - alpha_true) < 4 * se[0]
    assert abs(fitted.beta - beta_true) < 4 * se[1]


def test_rescale_keeps_beta_one_when_dot_is_zero():
    rng = np.random.default_rng(12)
    base = CTRModel(
        U=np.zeros((10, 2), dtype=np.float32),
        V=np.zeros((5, 2), dtype=np.float32),
        adv_logit=np.full(5, -2.5, dtype=np.float32),
    )
    user_id = rng.integers(0, 10, 10_000, dtype=np.int32)
    adv_id = rng.integers(0, 5, 10_000, dtype=np.int32)
    click = rng.random(10_000) < (1 / (1 + np.exp(-(-2.5 + 0.4))))
    fitted = rescale(base, user_id, adv_id, click)
    assert fitted.beta == 1.0
    assert abs(fitted.alpha - 0.4) < 0.15


def test_split_log_keeps_days_disjoint():
    days = np.repeat(np.arange(7, dtype=np.int16), 3)
    log = {"day": days, "user_id": np.arange(len(days), dtype=np.int32)}
    train, val, test = split_log(log)
    assert train["day"].max() < val["day"].min()
    assert val["day"].max() < test["day"].min()
    assert set(train["day"].tolist()) == {0, 1, 2, 3, 4}
    assert set(val["day"].tolist()) == {5}
    assert set(test["day"].tolist()) == {6}


def test_shuffled_training_labels_do_not_beat_average():
    rng = np.random.default_rng(21)
    market = generate_market(SMALL_CFG, rng)
    log = make_click_log(SMALL_CFG, market, rng, days=DAYS, per_day=PER_DAY)
    train = log["day"] <= 4
    val = {k: v[log["day"] == 5] for k, v in log.items()}
    test = {k: v[log["day"] == 6] for k, v in log.items()}

    shuffled_clicks = rng.permutation(log["click"][train])
    n_users = SMALL_CFG["market"]["num_users"]
    n_advs = SMALL_CFG["market"]["num_advertisers"]
    shows, clicks = count_log(
        log["user_id"][train], log["adv_id"][train], shuffled_clicks, n_users, n_advs
    )
    mean_model = fit_mean(shows, clicks)
    _, _, mf_scaled = choose_mf(
        shows, clicks, val, SMALL_CFG["market"]["latent_dim"], (8, 16, 32), rng
    )
    diff = _row_losses(mean_model.predict(test["user_id"], test["adv_id"]), test["click"]) - (
        _row_losses(mf_scaled.predict(test["user_id"], test["adv_id"]), test["click"])
    )
    se = diff.std(ddof=1) / np.sqrt(len(diff))
    assert diff.mean() < 4 * se
