import numpy as np

from algorithms.auction import run_auction
from algorithms.market import generate_market, predict_ctr
from engine.router import assign
from engine.traffic import SEC_PER_DAY, SEC_PER_HOUR, generate_arrivals

CHUNK_SIZE = 5_000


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


def get_ctrs(market, user_ids, adv_ids, arm):
    # pred_ctr sets the bids, true_ctr draws the clicks
    # they are equal for now: the lift is a real change in CTR
    true_ctr = predict_ctr(market, user_ids, adv_ids, arm)
    pred_ctr = true_ctr
    return pred_ctr, true_ctr


def simulate(cfg, market, arrivals, assignment, budgets, rng, writer):
    """Run every auction in time order and pass one row per auction to writer.add()."""
    if budgets is not None:
        raise NotImplementedError("budgets are not supported yet, pass None")

    day, ts, user_id = arrivals
    leak = cfg["market"]["leak"]
    reserve = cfg["auction"]["reserve_price"]

    # separate streams, and 1 click draw per auction even if nobody wins,
    # so two designs w/ the same seed see the same luck
    leak_rng, click_rng = rng.spawn(2)

    for first in range(0, len(user_id), CHUNK_SIZE):
        chunk = slice(first, first + CHUNK_SIZE)
        users, days = user_id[chunk], day[chunk]
        n = len(users)

        # flat list of (auction, adv) pairs, only advs that can bid
        # an adv that cannot bid is left out: a bid of 0 would win when reserve = 0
        eligible = eligible_advs(market, users, leak, leak_rng)
        auction_idx, adv_idx = np.nonzero(eligible)

        if assignment.auction_arm is None:
            arm = np.zeros(n, dtype=np.int8)  # cluster: filled in once the winner is known
            pair_arm = assignment.adv_arm[adv_idx]
        else:
            arm = assignment.auction_arm[chunk].copy()
            pair_arm = arm[auction_idx]

        # pre-period (day < 0) is never treated, even though the router labels an arm
        pair_arm = np.where(days[auction_idx] >= 0, pair_arm, 0)
        pred_ctr, true_ctr = get_ctrs(market, users[auction_idx], adv_idx, pair_arm)
        bids = (market.value[adv_idx] * pred_ctr).astype(np.float64)

        # pairs of auction i are ends[i] to ends[i + 1]
        ends = np.concatenate([[0], np.cumsum(eligible.sum(axis=1))])
        winner = np.full(n, -1, dtype=np.intp)
        revenue = np.zeros(n)
        win_ctr = np.zeros(n)

        for i in range(n):
            start, end = ends[i], ends[i + 1]
            pos, price = run_auction(bids[start:end], reserve)
            if pos == -1:
                continue
            # pos counts inside this auction only, adv_idx gives the real adv id
            winner[i] = adv_idx[start + pos]
            revenue[i] = price
            win_ctr[i] = true_ctr[start + pos]

        clicks = click_rng.random(n) < win_ctr
        won = winner >= 0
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
                "clicks": clicks,
            }
        )


def run_experiment(cfg):
    """Run one config and return the results in memory: a dict of arrays, one row per auction."""
    if cfg["auction"].get("pacing", "none") != "none":
        raise NotImplementedError("pacing is not supported yet, set auction.pacing to none")

    # 1 stream per step: a design that draws more numbers in the router
    # does not change the market, the arrivals or the clicks
    seeds = np.random.SeedSequence(cfg["experiment"]["master_seed"]).spawn(4)
    market_rng, traffic_rng, router_rng, auction_rng = map(np.random.default_rng, seeds)

    market = generate_market(cfg, market_rng)
    arrivals = generate_arrivals(cfg, traffic_rng)
    assignment = assign(cfg, arrivals, market, router_rng)

    writer = MemoryWriter()
    simulate(cfg, market, arrivals, assignment, None, auction_rng, writer)
    return writer.columns()
