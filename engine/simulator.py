import numpy as np

from algorithms.auction import run_auction
from algorithms.market import generate_market, predict_ctr
from algorithms.pacing import PACERS
from engine.router import Assignment, assign
from engine.traffic import HOURLY_SHARE, SEC_PER_DAY, SEC_PER_HOUR, generate_arrivals

# pacing updates mu every 15 minutes, so bids are fixed inside a slot
SLOT_SEC = 900
SLOTS_PER_DAY = SEC_PER_DAY // SLOT_SEC

# share of a normal day's traffic seen by the end of each slot
_slots_per_hour = SEC_PER_HOUR // SLOT_SEC
ELAPSED = np.cumsum(np.repeat(HOURLY_SHARE, _slots_per_hour)) / _slots_per_hour


class MemoryWriter:
    """Same add() as MetricsWriter, but keeps the rows in memory."""

    def __init__(self):
        self.chunks = []

    def add(self, columns):
        self.chunks.append(columns)

    def columns(self):
        return {k: np.concatenate([c[k] for c in self.chunks]) for k in self.chunks[0]}


def eligible_advs(market, user_ids, leak, rng):
    # own segment always joins, the others join w/ prob leak. shape (users, advs)
    same_segment = market.user_segment[user_ids][:, None] == market.adv_segment
    return same_segment | (rng.random(same_segment.shape) < leak)


def get_ctrs(market, user_ids, adv_ids, arm, models=None):
    # pred_ctr sets the bids, true_ctr draws the clicks
    if models is None:
        # made up lift: a real change in CTR, so the 2 are equal
        true_ctr = predict_ctr(market, user_ids, adv_ids, arm)
        return true_ctr, true_ctr

    control, treatment = models
    # users click as before, only the guess changes
    true_ctr = predict_ctr(market, user_ids, adv_ids, 0)
    user_ids = np.asarray(user_ids)
    adv_ids = np.asarray(adv_ids)
    is_treated = np.broadcast_to(np.asarray(arm) == 1, user_ids.shape)
    pred_ctr = np.empty(user_ids.shape, dtype=np.float64)
    # skip treatment entirely when arm is all 0, e.g. pre-period and calibration
    if (~is_treated).any():
        pred_ctr[~is_treated] = control.predict(user_ids[~is_treated], adv_ids[~is_treated])
    if is_treated.any():
        pred_ctr[is_treated] = treatment.predict(user_ids[is_treated], adv_ids[is_treated])
    return pred_ctr, true_ctr


def run_slot(auction_idx, wallet_idx, bids, n, remaining, reserve):
    """Run n auctions in order and take the price from the winner's wallet.

    Returns the winning pair of each auction, -1 if nobody wins. Changes remaining in place.
    """
    # money only goes down inside a slot, so a wallet that cannot pay now is out for the slot
    # out means removed: a bid of 0 would still win when reserve = 0
    pairs = np.flatnonzero(bids <= remaining[wallet_idx])
    pair_wallet, pair_bid = wallet_idx[pairs], bids[pairs]

    # pairs of auction i are ends[i] to ends[i + 1]
    counts = np.bincount(auction_idx[pairs], minlength=n)
    ends = np.concatenate([[0], np.cumsum(counts)])
    win_pair = np.full(n, -1, dtype=np.intp)

    for i in range(n):
        start, end = ends[i], ends[i + 1]
        pos, price = run_auction(pair_bid[start:end], reserve)

        # losers do not change the price, so only the winner's wallet has to be checked
        if pos != -1 and price > remaining[pair_wallet[start + pos]]:
            can_pay = pair_bid[start:end] <= remaining[pair_wallet[start:end]]
            pos, price = run_auction(np.where(can_pay, pair_bid[start:end], -1.0), reserve)
        if pos == -1:
            continue

        # pos counts inside this auction only, start + pos is the place in the full list
        remaining[pair_wallet[start + pos]] -= price
        win_pair[i] = pairs[start + pos]
    return win_pair


def make_wallets(cfg, assignment, budgets):
    """Return wallet_of[bucket, adv] -> wallet id, and the daily budget of each wallet.

    Normally adv a has 1 wallet, number a. In budget_split it has a second one, number
    n_advs + a, for users of bucket 1. experiment.split_advs lists the advs that get 2 wallets,
    the others keep 1 wallet for both buckets. Not set means every adv is split.
    """
    n_advs = len(budgets)
    advs = np.arange(n_advs)
    if assignment.wallet is None:
        return np.stack([advs, advs]), budgets

    split = np.ones(n_advs, dtype=bool)
    split_advs = cfg["experiment"].get("split_advs")
    if split_advs is not None:
        split = np.isin(advs, split_advs)

    # the budget is cut by traffic share, so the two parts add up to the original
    share = assignment.wallet.mean()
    first = np.where(split, budgets * (1 - share), budgets)
    second = np.where(split, budgets * share, 0.0)
    return np.stack([advs, np.where(split, n_advs + advs, advs)]), np.concatenate([first, second])


def simulate(cfg, market, arrivals, assignment, budgets, rng, writer, bid_writer=None, models=None):
    """Run every auction in time order and pass one row per auction to writer.add().

    budgets: money per adv per day, refilled every midnight. None means unlimited.
    bid_writer: optional log of every bid before pacing, losers and empty wallets included.
    About 30 rows per auction, so only turn it on for a few runs.
    """
    day, ts, user_id = arrivals
    leak = cfg["market"]["leak"]
    reserve = cfg["auction"]["reserve_price"]

    unlimited = budgets is None
    if unlimited:
        wallet_of, daily = make_wallets(cfg, Assignment(None), np.full(len(market.value), np.inf))
    else:
        wallet_of, daily = make_wallets(cfg, assignment, np.asarray(budgets, dtype=np.float64))
    pacing = cfg["auction"].get("pacing", "none")
    pacer = PACERS[pacing](daily) if pacing != "none" and not unlimited else None
    mu = np.ones(len(daily))

    # separate streams, and 1 click draw per auction even if nobody wins,
    # so two designs w/ the same seed see the same luck
    leak_rng, click_rng = rng.spawn(2)

    n_days = ts[-1] // SEC_PER_DAY + 1 if len(ts) else 0
    slot_starts = np.searchsorted(ts, np.arange(n_days * SLOTS_PER_DAY + 1) * SLOT_SEC)

    for slot in range(n_days * SLOTS_PER_DAY):
        slot_of_day = slot % SLOTS_PER_DAY
        if slot_of_day == 0:
            remaining = daily.copy()
            if pacer:
                pacer.new_day()

        chunk = slice(slot_starts[slot], slot_starts[slot + 1])
        users, days = user_id[chunk], day[chunk]
        n = len(users)

        if n:
            # flat list of (auction, adv) pairs, only advs that may bid
            auction_idx, adv_idx = np.nonzero(eligible_advs(market, users, leak, leak_rng))

            if assignment.auction_arm is None:
                arm = np.zeros(n, dtype=np.int8)  # cluster: filled in once the winner is known
                pair_arm = assignment.adv_arm[adv_idx]
            else:
                arm = assignment.auction_arm[chunk].copy()
                pair_arm = arm[auction_idx]

            # pre-period (day < 0) is never treated, even though the router labels an arm
            treated = np.where(days[auction_idx] >= 0, pair_arm, 0)
            pred_ctr, true_ctr = get_ctrs(market, users[auction_idx], adv_idx, treated, models)
            full_bids = (market.value[adv_idx] * pred_ctr).astype(np.float64)
            if bid_writer is not None:
                bid_writer.add(
                    {
                        "auction": chunk.start + auction_idx,
                        "day": days[auction_idx],
                        "arm": pair_arm,
                        "adv_id": adv_idx,
                        "bid": full_bids,
                    }
                )

            bucket = np.zeros(n, np.intp) if assignment.wallet is None else assignment.wallet[chunk]
            wallet_idx = wallet_of[bucket[auction_idx], adv_idx]
            bids = full_bids * mu[wallet_idx]

            win_pair = run_slot(auction_idx, wallet_idx, bids, n, remaining, reserve)
            won = win_pair >= 0
            winner = np.where(won, adv_idx[win_pair], -1) if len(adv_idx) else win_pair
            revenue, win_ctr, win_pred = np.zeros(n), np.zeros(n), np.zeros(n)
            revenue[won] = bids[win_pair[won]]
            win_ctr[won] = true_ctr[win_pair[won]]
            win_pred[won] = pred_ctr[win_pair[won]]

            if assignment.auction_arm is None:
                arm[won] = assignment.adv_arm[winner[won]]

            writer.add(
                {
                    "day": days,
                    "hour": (ts[chunk] % SEC_PER_DAY) // SEC_PER_HOUR,
                    "arm": arm,
                    "user_bucket": users % 100,
                    "adv_segment": np.where(won, market.adv_segment[winner], -1),
                    "revenue": revenue,
                    "clicks": click_rng.random(n) < win_ctr,
                    "adv_id": winner,  # not in metrics.parquet, needed for spend per adv
                    "true_ctr": win_ctr,
                    "pred_ctr": win_pred,
                }
            )

        if pacer:
            mu = pacer.update(daily - remaining, ELAPSED[slot_of_day])


def calibrate_budgets(cfg, market, arrivals, rng, models=None):
    """Daily budget per adv: budget_ratio x what the adv spends per day without any budget.

    2 optional settings change who gets the money, never the total:
    auction.budget_mix (default 0): this part of the money is shared equally, 1 = all equal.
    auction.budget_noise (default 0): moves each budget at random, e.g. 0.5 is about 50%.
    """
    day, ts, user_id = arrivals
    # only days before the experiment, like a real platform. no pre-period: use every day
    past = day < 0 if (day < 0).any() else np.ones(len(day), dtype=bool)
    past_arrivals = (day[past], ts[past], user_id[past])
    control = Assignment(np.zeros(past.sum(), dtype=np.int8))

    writer = MemoryWriter()
    simulate(cfg, market, past_arrivals, control, None, rng, writer, models=models)
    out = writer.columns()
    won = out["adv_id"] >= 0
    spend = np.bincount(
        out["adv_id"][won], weights=out["revenue"][won], minlength=len(market.value)
    )
    n_days = len(np.unique(day[past]))
    budgets = cfg["auction"]["budget_ratio"] * spend / n_days

    # an adv that won nothing before would get 0 and could never win under a new model
    mix = cfg["auction"].get("budget_mix", 0.0)
    if not 0 <= mix <= 1:
        raise ValueError("budget_mix must be between 0 and 1")
    if mix:
        budgets = (1 - mix) * budgets + mix * budgets.mean()

    noise = cfg["auction"].get("budget_noise", 0.0)
    if noise and budgets.any():  # nobody spent anything: nothing to move, and 0 / 0 is nan
        # some advs get more, some less, but the total money stays the same
        uneven = budgets * np.exp(rng.normal(0.0, noise, len(budgets)))
        budgets = uneven * budgets.sum() / uneven.sum()
    return budgets


def run_experiment(cfg, bid_writer=None, fit_models=None):
    """Run one config and return the results in memory: a dict of arrays, one row per auction.

    No auction.budget_ratio in the config means unlimited budgets.
    """
    limited = cfg["auction"].get("budget_ratio") is not None
    pacing = cfg["auction"].get("pacing", "none")
    if pacing != "none" and pacing not in PACERS:
        raise NotImplementedError(f"unknown pacing: {pacing}")
    if pacing != "none" and not limited:
        raise ValueError("pacing needs auction.budget_ratio")

    # 1 stream per step: a design that draws more numbers in the router
    # does not change the market, the arrivals, the budgets or the clicks
    seeds = np.random.SeedSequence(cfg["experiment"]["master_seed"]).spawn(5)
    market_rng, traffic_rng, router_rng, auction_rng, budget_rng = map(
        np.random.default_rng, seeds
    )

    market = generate_market(cfg, market_rng)
    models = fit_models(cfg, market) if fit_models is not None else None
    arrivals = generate_arrivals(cfg, traffic_rng)
    assignment = assign(cfg, arrivals, market, router_rng)
    budgets = (
        calibrate_budgets(cfg, market, arrivals, budget_rng, models=models) if limited else None
    )

    writer = MemoryWriter()
    simulate(cfg, market, arrivals, assignment, budgets, auction_rng, writer, bid_writer, models)
    return writer.columns()
