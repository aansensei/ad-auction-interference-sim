import argparse
from pathlib import Path

import matplotlib
import numpy as np

from algorithms.ctr_models import count_log, fit_mean, fit_mf, log_loss, rescale
from algorithms.market import generate_market, predict_ctr
from scripts.click_log import eligible_ads, make_click_log

REPORT_CFG = {
    "market": {
        "num_users": 2_000,
        "num_advertisers": 200,
        "latent_dim": 4,
        "num_segments": 20,
        "leak": 0.01,
        "lift_low": -0.10,
        "lift_high": 0.20,
    }
}
DAYS = 7
PER_DAY = 100_000
REGS = (8, 16, 32)
EVAL_AUCTIONS = 20_000


def choose_mf(shows, clicks, val, dim, regs, rng):
    best = None
    for reg in regs:
        raw = fit_mf(shows, clicks, dim=dim, reg=reg, rng=rng)
        scaled = rescale(raw, val["user_id"], val["adv_id"], val["click"])
        loss = log_loss(scaled.predict(val["user_id"], val["adv_id"]), val["click"])
        if best is None or loss < best[0]:
            best = (loss, reg, raw, scaled)
    return best[1], best[2], best[3]


def draw_eval_auctions(cfg, market, rng, n_auctions):
    u = rng.integers(0, len(market.U), n_auctions, dtype=np.int32)
    return u, eligible_ads(cfg, market, u, rng)


def eval_winners(market, u, eligible, true_mat, pred_mat):
    # winner = highest guess, so its CTR is usually guessed too high
    rows = np.arange(len(u))
    winner = np.where(eligible, market.value * pred_mat, -1.0).argmax(axis=1)
    true_win = true_mat[rows, winner]
    pred_win = pred_mat[rows, winner]
    val_per_auc = float((market.value[winner] * true_win).mean())
    return float(true_win.mean()), float(pred_win.mean()), val_per_auc


def save_calibration_chart(path, y, series):
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(6, 5))
    lo, hi = 100.0, 0.0
    for label, pred, marker in series:
        groups = np.array_split(np.argsort(pred), 10)
        xs = np.array([pred[idx].mean() for idx in groups]) * 100
        ys = np.array([y[idx].mean() for idx in groups]) * 100
        ns = np.array([len(idx) for idx in groups])
        p = ys / 100
        yerr = 1.96 * np.sqrt(p * (1 - p) / ns) * 100
        ax.errorbar(xs, ys, yerr=yerr, fmt=f"{marker}-", capsize=3, label=label)
        lo = min(lo, float(xs.min()), float((ys - yerr).min()))
        hi = max(hi, float(xs.max()), float((ys + yerr).max()))

    ax.plot([lo, hi], [lo, hi], linestyle="--", color="gray", label="Ideal")
    ax.set_xlabel("Predicted CTR (%)")
    ax.set_ylabel("Observed click rate (%)")
    ax.legend()
    fig.tight_layout()
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=150)
    plt.close(fig)


def print_table(market, u_eval, eligible, test, models, seed, reg, mf_scaled):
    advs = np.arange(market.V.shape[0])
    true_eval = predict_ctr(market, u_eval[:, None], advs, 0)
    true_test = predict_ctr(market, test["user_id"], test["adv_id"], 0)
    exp = test["explore"]

    print(f"seed={seed} chosen_reg={reg} alpha={mf_scaled.alpha:.4f} beta={mf_scaled.beta:.4f}")
    print(
        f"{'model':<16} {'ll_all':>8} {'ll_exp':>8} {'true_win':>9} {'pred_win':>9} {'val/auc':>8}"
    )
    rows = [
        (name, m.predict(test["user_id"], test["adv_id"]), m.predict(u_eval[:, None], advs))
        for name, m in models
    ]
    rows.append(("true_ctr", true_test, true_eval))
    for name, p_test, p_eval in rows:
        tw, pw, va = eval_winners(market, u_eval, eligible, true_eval, p_eval)
        ll_all = log_loss(p_test, test["click"])
        ll_exp = log_loss(p_test[exp], test["click"][exp])
        print(f"{name:<16} {ll_all:8.5f} {ll_exp:8.5f} {tw:8.2%} {pw:8.2%} {va:8.5f}")
    return rows


def split_log(log):
    train = {k: v[log["day"] <= 4] for k, v in log.items()}
    val = {k: v[log["day"] == 5] for k, v in log.items()}
    test = {k: v[log["day"] == 6] for k, v in log.items()}
    return train, val, test


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", type=int, default=0)
    args = parser.parse_args()

    print("Synthetic click log: these numbers are not project results.")
    rng = np.random.default_rng(args.seed)
    market = generate_market(REPORT_CFG, rng)
    log = make_click_log(REPORT_CFG, market, rng, days=DAYS, per_day=PER_DAY)

    train, val, test = split_log(log)

    n_users = REPORT_CFG["market"]["num_users"]
    n_advs = REPORT_CFG["market"]["num_advertisers"]
    shows, clicks = count_log(
        train["user_id"], train["adv_id"], train["click"], n_users, n_advs
    )
    mean_model = fit_mean(shows, clicks)
    dim = REPORT_CFG["market"]["latent_dim"]
    reg, mf_raw, mf_scaled = choose_mf(shows, clicks, val, dim, REGS, rng)

    u_eval, eligible = draw_eval_auctions(REPORT_CFG, market, rng, EVAL_AUCTIONS)
    models = [("average", mean_model), ("mf_raw", mf_raw), ("mf_rescaled", mf_scaled)]
    rows = print_table(market, u_eval, eligible, test, models, args.seed, reg, mf_scaled)
    save_calibration_chart(
        Path("data/ctr_calibration.png"),
        test["click"].astype(np.float64),
        [("Average", rows[0][1], "o"), ("MF rescaled", rows[2][1], "s")],
    )


if __name__ == "__main__":
    main()
