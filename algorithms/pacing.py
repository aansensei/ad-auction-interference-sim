import numpy as np

# gains found by comparing mu with the offline equilibrium, see tests/test_pacing.py
KP = 1.0
KI = 0.03
KD = 0.0  # spend per step is a few wins, so the D term would mostly react to noise
MIN_MU = 0.01

# step size of MirrorPacer: smaller needs more days to settle, bigger makes mu jump around
MIRROR_STEP = 4.0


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


class MirrorPacer:
    """Dual mirror descent pacing, same interface as Pacer.

    Each wallet has a price of money, lam >= 0: 1 dollar spent costs the adv 1 + lam.
    So the adv bids value / (1 + lam), which means mu = 1 / (1 + lam).

    After each step lam goes up if the wallet spent more than its share, down if less.
    This is dual mirror descent (Balseiro, Lu, Mirrokni) w/ the squared distance, where the
    mirror step is a plain gradient step cut off at 0. Unlike Pacer it looks only at the last
    step: money left over from the morning does not make it bid more in the evening.
    """

    def __init__(self, budget, step=MIRROR_STEP):
        self.budget = np.where(budget > 0, budget, 1.0)
        self.step = step
        self.lam = np.zeros(len(budget))
        self.new_day()

    def new_day(self):
        self.prev_spend = np.zeros(len(self.budget))
        self.prev_elapsed = 0.0

    def update(self, spend, elapsed_fraction):
        used = (spend - self.prev_spend) / self.budget
        share = elapsed_fraction - self.prev_elapsed
        self.prev_spend, self.prev_elapsed = spend, elapsed_fraction

        # an empty wallet spends 0 because it has to, so that says nothing about the price.
        # w/o this the price drops all evening and the next day starts by overspending
        active = spend < 0.98 * self.budget
        lam = np.clip(self.lam + self.step * (used - share), 0.0, 1 / MIN_MU - 1)
        self.lam = np.where(active, lam, self.lam)
        return 1 / (1 + self.lam)


PACERS = {"pid": Pacer, "dual_mirror": MirrorPacer}
