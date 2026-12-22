import pytest


@pytest.fixture
def cfg():
    # small market so tests run in ms
    return {
        "experiment": {
            "design": "naive_user",
            "master_seed": 42,
            "switchback_window_sec": 14400,
        },
        "market": {
            "num_users": 2000,
            "num_advertisers": 50,
            "latent_dim": 8,
            "num_segments": 5,
            "leak": 0.1,
            "lift_low": -0.10,
            "lift_high": 0.20,
        },
        "traffic": {"auctions_per_day": 20_000, "pre_days": 2, "experiment_days": 3},
    }
