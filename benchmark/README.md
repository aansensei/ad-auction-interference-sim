# Estimator benchmark

## What question it answers

If you have a new way to estimate the lift of an A/B test, real logs never tell you the true lift, so you cannot score your idea. This benchmark runs your estimator on simulated markets where the true lift is known (from running the same market under global treatment and global control) and reports bias, RMSE, confidence interval coverage, and how often the launch decision is wrong.

## Quick start

```powershell
pip install -r requirements.txt
python -m benchmark.make_sample --seeds 10
python -m benchmark.run --estimator benchmark/example_estimator.py
```

The second command writes practice data to `data/benchmark_sample` (about 20 seconds). Pass `--estimator ours` (the default) to score the repository's own estimators through the same scoring loop. Use `--out path.json --source "description"` to export results in the web app format.

## Score on the full simulator

The practice data has no budgets, so every design looks fine on it. The full simulator has budgets, and that is where designs start to disagree. Make its runs first (50 markets take several hours, 10 are enough to try):

```powershell
python -m engine.runner --root data/full --seeds 10 --budgets 1.0 --budget-noise 0.5
python -m benchmark.run --estimator ours analytics/cuped.py benchmark/example_estimator.py --design naive_user budget_split --root data/full --seeds 10
```

`--estimator` and `--design` take several values, so one command compares methods side by side. On 50 markets with uneven budgets at the medium level:

| Test | Method | Bias | RMSE | Coverage | Wrong |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Naive | ours | +3.47% | 3.56% | 0% | 16% |
| Naive | `cuped.py` | +3.38% | 3.46% | 0% | 16% |
| Naive | `example_estimator.py` | +3.47% | 3.56% | 0% | 16% |
| Budget-Split | ours | -0.01% | 0.30% | 98% | 18% |
| Budget-Split | `cuped.py` | +0.02% | 0.20% | 72% | 4% |
| Budget-Split | `example_estimator.py` | -0.01% | 0.30% | 48% | 2% |

Two things to take from it:

- **No method repairs the Naive test.** Its bias comes from the shared budget, and a better formula on the same data cannot see that.
- **Fewest wrong calls is not the same as best.** The daily pairs method is wrong least often here, but its 95% range holds the truth in only 48% of markets. It launches easily, and on these markets most launches are right.

## Write your own estimator

Create a `.py` file with one function named `estimate`. It does not need to import anything from this repository. See [example_estimator.py](example_estimator.py) for a working template.

```python
def estimate(metrics, design):
    # metrics: path to one metrics.parquet
    # design: "naive_user", "budget_split", "cluster", "switchback_4h", ...
    return lift, ci_low, ci_high  # 0.05 means +5%
```

Rules for the return value:

- Exactly three finite numbers (no NaN, no infinity).
- `ci_low <= ci_high`.
- Fractions, not percentages: `0.05` means +5%.
- Read only the `metrics` file passed to your function. The true answer sits in neighbouring folders (`global_treatment` and `global_control`), and reading it is cheating.

## Columns of `metrics.parquet`

Each row sums auctions that share the same key columns:

| Column | Type | Meaning |
| :--- | :--- | :--- |
| `day` | `int16` | Negative values are pre-period; 0 and above are the experiment |
| `hour` | `int8` | Hour of day, from 0 to 23 |
| `arm` | `int8` | 0 for control, 1 for treatment (for `cluster`, the winning advertiser's arm) |
| `user_bucket` | `int16` | User hash bucket, from 0 to 99 |
| `adv_segment` | `int16` | Winning advertiser's segment, or `-1` when nobody won |
| `auctions` | `int64` | Number of auctions in this row |
| `revenue` | `float64` | Total revenue in this row |
| `clicks` | `int64` | Total clicks in this row |

## How to read the four scores

On each seed, the benchmark compares `(lift, ci_low, ci_high)` with the seed's true lift `truth`:

- **Bias**: mean of `lift - truth`. Values near 0 mean the estimator is centered on the truth. Printed with its standard error across seeds.
- **RMSE**: square root of the mean of `(lift - truth)^2`. Captures both bias and spread; lower is better.
- **Coverage**: fraction of seeds where `ci_low <= truth <= ci_high`. A 95% confidence interval should be near 0.95. Printed with its standard error.
- **Wrong decision rate**: fraction of seeds where the launch decision disagrees with the truth, using `(ci_low > 0.005) != (truth > 0.005)`. A lift of 0.5% or less is too small to launch for. Lower is better. Printed with its standard error.

In printed output these numbers are fractions (`0.0500` means 5%). In JSON written with `--out`, `bias_pct` and `rmse_pct` are percentages (`5.0` means 5%), while `ci_coverage` and `wrong_decision_rate` remain fractions between 0 and 1.

## Limits

- The practice data has a fixed 5% effect, **no auction, and no shared budgets**, so it only checks that an estimator works. It cannot show which design is best. Use the full simulator for that.
- With 10 seeds a rate is rough. For example, 2 wrong decisions out of 10 is 20% with a standard error of about 13%.
