import numpy as np
import pytest

from engine import simulator, traffic
from engine.runner import DEFAULT_CFG
from scripts import stress


@pytest.fixture(autouse=True)
def back_to_normal():
    yield
    stress.apply("normal")


def test_peaky_curve_is_30_times_and_the_pacer_follows_it():
    normal = traffic.HOURLY_SHARE.copy()
    stress.apply("peaky")
    share = traffic.HOURLY_SHARE
    assert share.max() / share.min() == pytest.approx(30)
    assert share.argmax() == normal.argmax()
    assert share.sum() == pytest.approx(1.0)
    assert len(simulator.ELAPSED) == simulator.SLOTS_PER_DAY
    assert simulator.ELAPSED[-1] == pytest.approx(1.0)
    stress.apply("normal")
    assert np.array_equal(traffic.HOURLY_SHARE, normal)


def test_big_multiplies_only_the_10_most_valuable_advertisers():
    plain = simulator.generate_market(DEFAULT_CFG, np.random.default_rng(1))
    stress.apply("big")
    big = simulator.generate_market(DEFAULT_CFG, np.random.default_rng(1))
    changed = np.flatnonzero(big.value != plain.value)
    assert set(changed) == set(np.argsort(plain.value)[-10:])
    assert big.value[changed] == pytest.approx(plain.value[changed] * 12)


def test_decisions_are_counted_per_kind_of_market():
    def row(truth, low):
        test = {"low": low, "high": low + 0.02, "gap": 0.0}
        return {"truth": truth, "budget": "1.0", **{d: test for d in stress.TESTS}}

    done = {"peaky|tests|1.0|0": [row(-0.02, 0.01), row(0.02, 0.0)], "peaky|split|1.0|0": -0.01}
    out = stress.summarize(done)
    assert out["split"] == [{"kind": "peaky", "ratio": "1.0", "seeds": 1, "gap": -0.01}]
    first = out["tests"][0]
    assert (first["bad_shipped"], first["good_missed"], first["tests"]) == (1, 1, 2)
    assert first["missed_at"] == {"2.0": 0, "1.0": 1, "0.4": 0}
    assert first["half_width"] == pytest.approx(0.01)


def test_differences_are_taken_inside_each_market():
    done = {f"big|split|{r}|{s}": v for s, v in ((0, 0.0), (1, 0.01))
            for r, v in (("0.9", v - 0.002), ("1.1", v - 0.001))}
    mean, err = stress.paired(done, "big")["gap_1.1_minus_0.9"]
    assert mean == pytest.approx(0.001)
    assert err == pytest.approx(0.0, abs=1e-12)
