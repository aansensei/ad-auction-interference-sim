import numpy as np

# gains found by comparing mu with the offline equilibrium, see tests/test_pacing.py
KP = 1.0
KI = 0.03
KD = 0.0  # spend per step is a few wins, so the D term would mostly react to noise
MIN_MU = 0.01


class Pacer:
    """PID pacing for many wallets at once: 1 multiplier mu in [MIN_MU, 1] per wallet.

    Bids are multiplied by mu. The goal is to spend the budget evenly over the traffic of
    the day, so the wallet lasts until the end but nothing is left over.
    """

    def __init__(self, budget, kp=KP, ki=KI, kd=KD):
        # a wallet w/o budget cannot bid anyway, 1.0 only avoids 0 / 0
        self.budget = np.where(budget > 0, budget, 1.0)
        self.kp, self.ki, self.kd = kp, ki, kd
        self.mu = np.ones(len(budget))
        self.new_day()

    def new_day(self):
        # mu is kept: yesterday's value is the best first guess for today
        self.err = np.zeros(len(self.budget))
        self.prev_err = np.zeros(len(self.budget))

    def update(self, spend, elapsed_fraction):
        # spend: money spent today. elapsed_fraction: share of today's traffic already seen
        # err > 0: behind plan, bid more. err < 0: ahead of plan, bid less
        err = elapsed_fraction - spend / self.budget
        step = (
            self.kp * (err - self.err)
            + self.ki * err
            + self.kd * (err - 2 * self.err + self.prev_err)
        )
        self.prev_err, self.err = self.err, err

        # step on log(mu) so mu stays > 0. clipping at 1 also stops the error from piling up
        self.mu = np.clip(self.mu * np.exp(step), MIN_MU, 1.0)
        return self.mu
