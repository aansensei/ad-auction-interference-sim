from dataclasses import dataclass, replace

import numpy as np


def _sigmoid(x):
    return 1 / (1 + np.exp(-np.clip(x, -30, 30)))


@dataclass
class CTRModel:
    U: np.ndarray
    V: np.ndarray
    adv_logit: np.ndarray
    alpha: float = 0.0
    beta: float = 1.0

    def predict(self, user_ids, adv_ids):
        # matches market.predict_ctr broadcasting, e.g. (n, 1) with (a,)
        dot = (self.U[user_ids] * self.V[adv_ids]).sum(axis=-1)
        return _sigmoid(self.adv_logit[adv_ids] + self.alpha + self.beta * dot)


def count_log(user_id, adv_id, click, n_users, n_advs):
    user_id = np.asarray(user_id)
    adv_id = np.asarray(adv_id)
    if user_id.size and (user_id.min() < 0 or user_id.max() >= n_users):
        raise ValueError("user_id out of range")
    if adv_id.size and (adv_id.min() < 0 or adv_id.max() >= n_advs):
        raise ValueError("adv_id out of range")

    flat = user_id.astype(np.int64) * n_advs + adv_id.astype(np.int64)
    size = n_users * n_advs
    shows = np.bincount(flat, minlength=size).reshape(n_users, n_advs).astype(np.float32)
    weights = np.asarray(click, dtype=np.float64)
    clicks = (
        np.bincount(flat, weights=weights, minlength=size)
        .reshape(n_users, n_advs)
        .astype(np.float32)
    )
    return shows, clicks


def fit_mean(shows, clicks, strength=50):
    total_shows = float(shows.sum())
    total_clicks = float(clicks.sum())
    if total_shows == 0 or total_clicks == 0:
        raise ValueError("training counts must contain at least one click")

    # zero-show advs shrink to overall CTR g
    g = total_clicks / total_shows
    p = (clicks.sum(axis=0) + strength * g) / (shows.sum(axis=0) + strength)
    adv_logit = np.log(p / (1 - p)).astype(np.float32)
    n_users, n_advs = shows.shape
    U = np.zeros((n_users, 0), dtype=np.float32)
    V = np.zeros((n_advs, 0), dtype=np.float32)
    return CTRModel(U, V, adv_logit)


def mf_gradients(U, V, b, b0, shows, clicks, reg):
    # counts, not rows: same user + adv gives the same gradient
    p = _sigmoid(b + U @ V.T)
    G = shows * p - clicks
    grad_U = G @ V + reg * U
    grad_V = G.T @ U + reg * V
    grad_b = G.sum(axis=0) + reg * (b - b0)
    return grad_U, grad_V, grad_b


def fit_mf(shows, clicks, dim, reg, rng, steps=160, lr=0.05):
    b0 = fit_mean(shows, clicks).adv_logit
    shows = np.asarray(shows, dtype=np.float32)
    clicks = np.asarray(clicks, dtype=np.float32)
    n_users, n_advs = shows.shape

    U = rng.normal(0.0, 0.1, (n_users, dim)).astype(np.float32)
    V = rng.normal(0.0, 0.1, (n_advs, dim)).astype(np.float32)
    b = b0.copy()
    params = (U, V, b)
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    b1, b2, eps = np.float32(0.9), np.float32(0.99), np.float32(1e-8)
    lr, reg = np.float32(lr), np.float32(reg)

    for t in range(1, steps + 1):
        grads = mf_gradients(U, V, b, b0, shows, clicks, reg)
        c1, c2 = np.float32(1 - 0.9**t), np.float32(1 - 0.99**t)
        for p, g, mt, vt in zip(params, grads, m, v, strict=True):
            mt[:] = b1 * mt + (1 - b1) * g
            vt[:] = b2 * vt + (1 - b2) * (g * g)
            p -= lr * (mt / c1) / (np.sqrt(vt / c2) + eps)
    return CTRModel(U, V, b)


def rescale(model, user_id, adv_id, click):
    # fit in float64 so the 2x2 Newton Hessian stays well conditioned
    offset = model.adv_logit[adv_id].astype(np.float64)
    dot = (model.U[user_id] * model.V[adv_id]).sum(axis=-1).astype(np.float64)
    y = np.asarray(click, dtype=np.float64)
    alpha, beta = 0.0, 1.0

    # when strong reg shrinks dot to 0, beta cannot be estimated
    if dot.std() < 1e-6:
        for _ in range(20):
            p = _sigmoid(offset + alpha + beta * dot)
            alpha -= float((p - y).sum() / (p * (1 - p)).sum())
        return replace(model, alpha=alpha)

    for _ in range(20):
        p = _sigmoid(offset + alpha + beta * dot)
        r = p - y
        w = p * (1 - p)
        g = np.array([r.sum(), (r * dot).sum()])
        h01 = (w * dot).sum()
        H = np.array([[w.sum(), h01], [h01, (w * dot * dot).sum()]])
        step = np.linalg.solve(H, g)
        alpha -= float(step[0])
        beta -= float(step[1])
    return replace(model, alpha=alpha, beta=beta)


def log_loss(p, click):
    p = np.clip(np.asarray(p, dtype=np.float64), 1e-12, 1 - 1e-12)
    y = np.asarray(click, dtype=np.float64)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))
