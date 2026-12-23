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
