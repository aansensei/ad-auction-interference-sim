from analytics.read import unit_totals


def true_lift(treatment_path, control_path, metric="revenue"):
    # group by day so rows with adv_segment = -1 stay in the auction count
    _, yt, nt = unit_totals(treatment_path, "day", metric=metric, period="experiment")
    _, yc, nc = unit_totals(control_path, "day", metric=metric, period="experiment")

    if nt[0].sum() != 0 or nc[1].sum() != 0:
        raise ValueError("expected global_treatment (arm 1) and global_control (arm 0) files")

    n_t = int(nt[1].sum())
    n_c = int(nc[0].sum())
    if n_t != n_c:
        raise ValueError(f"auction count mismatch: treatment={n_t}, control={n_c}")
    if n_t == 0:
        raise ValueError("no experiment auctions found")

    y_t = float(yt[1].sum())
    y_c = float(yc[0].sum())
    if y_c == 0:
        raise ValueError("control total is zero")

    return (y_t / n_t) / (y_c / n_c) - 1.0


def revenue_gap(test_path, control_path):
    """Money a test run made over the test days next to the same market with no test at all."""
    _, y_test, n_test = unit_totals(test_path, "day", period="experiment")
    _, y_old, n_old = unit_totals(control_path, "day", period="experiment")
    if n_test.sum() != n_old.sum():
        raise ValueError(f"auction count mismatch: test={n_test.sum()}, control={n_old.sum()}")
    if y_old.sum() == 0:
        raise ValueError("control total is zero")
    return float(y_test.sum() / y_old.sum()) - 1.0
