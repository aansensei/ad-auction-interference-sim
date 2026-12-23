import numpy as np

from algorithms.auction import run_auction


def test_highest_bid_wins_and_pays_its_own_bid():
    bids = np.array([0.02, 0.05, 0.04])

    winner, price = run_auction(bids, reserve=0.03)

    assert winner == 1
    assert price == 0.05


def test_no_bids_higher_than_reserve():
    bids = np.array([0.01,0.02])
    winner , price = run_auction(bids,reserve = 0.03)
    assert winner == -1
    assert price == 0.00


def test_bid_equal_to_reserve_wins():
    bids = np.array([0.01, 0.03])

    winner, price = run_auction(bids, reserve=0.03)

    assert winner == 1
    assert price == 0.03


def test_tie_goes_to_the_lowest_index():
    bids = np.array([0.02, 0.05, 0.05])

    winner, price = run_auction(bids, reserve=0.03)

    assert winner == 1
    assert price == 0.05


def test_no_winner_when_there_are_no_bids():
    bids = np.array([])

    winner, price = run_auction(bids, reserve=0.03)

    assert winner == -1
    assert price == 0.0
