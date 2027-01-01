"""The settings a client may send. Same names as config.yaml, see architecture 5.1.

1 run = 1 design and 1 seed, so num_seeds and output are not accepted here.
Anything left out gets the default of the batch runner.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from engine.runner import DEFAULT_CFG
from engine.traffic import SEC_PER_DAY

INT16_MAX = 2**15 - 1  # days and segments are saved as int16
Ratio = Annotated[float, Field(ge=0, le=1)]
Lift = Annotated[float, Field(gt=-1, le=1)]  # -1 would mean nobody ever clicks


class Section(BaseModel):
    # strict: "5" is not 5. forbid: a typo in a name is an error, not silently the default
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class Experiment(Section):
    design: Literal[
        "global_control",
        "global_treatment",
        "naive_user",
        "cluster",
        "switchback",
        "budget_split",
    ]
    master_seed: int = Field(ge=0, lt=2**63)
    switchback_window_sec: int = Field(
        DEFAULT_CFG["experiment"]["switchback_window_sec"], gt=0, le=SEC_PER_DAY
    )

    @field_validator("switchback_window_sec")
    @classmethod
    def even_number_of_windows(cls, window):
        # same rule as engine/router.py, checked here so the client hears about it right away
        if SEC_PER_DAY % window or (SEC_PER_DAY // window) % 2:
            raise ValueError("must cut a day (86400 seconds) into an even number of windows")
        return window


class MarketSettings(Section):
    num_users: int = Field(DEFAULT_CFG["market"]["num_users"], ge=2, lt=2**31)
    num_advertisers: int = Field(DEFAULT_CFG["market"]["num_advertisers"], ge=1)
    latent_dim: int = Field(DEFAULT_CFG["market"]["latent_dim"], ge=1)
    num_segments: int = Field(DEFAULT_CFG["market"]["num_segments"], ge=1, le=INT16_MAX)
    leak: Ratio = DEFAULT_CFG["market"]["leak"]
    lift_low: Lift = DEFAULT_CFG["market"]["lift_low"]
    lift_high: Lift = DEFAULT_CFG["market"]["lift_high"]

    @model_validator(mode="after")
    def low_is_below_high(self):
        if self.lift_low > self.lift_high:
            raise ValueError("lift_low must not be above lift_high")
        return self


class Traffic(Section):
    auctions_per_day: int = Field(DEFAULT_CFG["traffic"]["auctions_per_day"], ge=1)
    pre_days: int = Field(DEFAULT_CFG["traffic"]["pre_days"], ge=0, le=365)
    experiment_days: int = Field(DEFAULT_CFG["traffic"]["experiment_days"], ge=1, le=365)


class Auction(Section):
    # no default: the budget level changes the answer the most, so the client has to choose
    budget_ratio: Annotated[float, Field(gt=0)] | None
    mechanism: Literal["first_price"] = "first_price"
    reserve_price: float = Field(DEFAULT_CFG["auction"]["reserve_price"], ge=0)
    pacing: Literal["none", "pid", "dual_mirror"] = DEFAULT_CFG["auction"]["pacing"]
    budget_noise: float = Field(DEFAULT_CFG["auction"]["budget_noise"], ge=0, le=5)
    budget_mix: Ratio = 0.0

    @model_validator(mode="after")
    def pacing_needs_a_budget(self):
        if self.budget_ratio is None and self.pacing != "none":
            raise ValueError('budget_ratio null means no budgets, so pacing must be "none"')
        return self


class RunConfig(Section):
    experiment: Experiment
    auction: Auction
    market: MarketSettings = Field(default_factory=MarketSettings)
    traffic: Traffic = Field(default_factory=Traffic)
