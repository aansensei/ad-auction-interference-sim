import numpy as np


def run_auction(bids, reserve):
    """First-price auction. Returns (winner, price), or (-1, 0.0) if nobody wins."""
    if len(bids) == 0:
        return -1, 0.0

    winner = np.argmax(bids)
    price = bids[winner]

    if price < reserve:
        return -1, 0.0

    return winner, price
