"""Draw the moving pictures of the README from the numbers the web app uses."""

import argparse
import json
from pathlib import Path

FONT = "-apple-system, 'Segoe UI', Inter, Helvetica, Arial, sans-serif"
SILVER = ("#f4f4f5", "#c9cbcf", "#f2f2f4", "#b9bbc0", "#e6e7e9", "#cfd1d4")
ORANGE = ("#ff9a55", "#f4741f", "#ffa15f", "#df6209", "#ff8a3f", "#e8650f")
STOPS = (0, 24, 42, 66, 84, 100)
LOOP = 15
TURN = 0.018  # half a card turn, as a share of the loop


def pct(value, digits=1):
    sign = "" if round(abs(value), digits) == 0 else "−" if value < 0 else "+"
    return f"{sign}{abs(value):.{digits}f}%"


def metal(name, colors, width, height):
    stops = "".join(
        f'<stop offset="{s}%" stop-color="{c}"/>' for s, c in zip(STOPS, colors, strict=True)
    )
    return (
        f'<linearGradient id="{name}" gradientUnits="userSpaceOnUse" x1="0" y1="0" '
        f'x2="{width}" y2="{height * 0.6:.0f}">{stops}</linearGradient>'
    )


def keyframes(name, prop, on, off, start, end, ease):
    """Turn a part on between two moments of the loop, given as shares from 0 to 1."""
    points = {0: off, start: off, start + ease: on, end - ease: on, end: off, 1: off}
    if start == 0:
        points[0] = off if ease else on
    body = "".join(f"{100 * t:.2f}%{{{prop}:{v}}}" for t, v in sorted(points.items()))
    return f"@keyframes {name}{{{body}}}"


def page(width, height, label, defs, css, body):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" '
        f'aria-label="{label}"><defs>{defs}</defs><style>text{{font-family:{FONT};'
        f"font-weight:600;letter-spacing:-.03em;font-variant-numeric:tabular-nums}}{css}"
        "@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>"
        f'<rect width="{width}" height="{height}" rx="28" fill="#000"/>{body}</svg>\n'
    )


def lines(x, y, size, step, fill, texts):
    return "".join(
        f'<text x="{x}" y="{y + i * step}" font-size="{size}" fill="{fill}">{t}</text>'
        for i, t in enumerate(texts)
    )


def draw_wall(markets, results, phone=False):
    block, row, n = markets["budgets"]["medium"], results["results"]["medium"], markets["seeds"]
    naive, split = block["naive_user"], block["budget_split"]
    launch, wrong, split_wrong = sum(naive["launch"]), sum(naive["wrong"]), sum(split["wrong"])
    said, true = pct(row["naive_user"], 2), pct(row["truth"], 2)
    if phone:
        width, pad, cols, gap, card_h, top, size, big = 480, 22, 5, 7, 46, 172, 19, 112
        text = (160, 62, 25, 30, 16, 21)
    else:
        width, pad, cols, gap, card_h, top, size, big = 1200, 48, 10, 10, 66, 236, 24, 200
        text = (306, 134, 42, 46, 24, 32)
    tx, ty, title, title_step, small, small_step = text
    acts = (
        (launch, [f"of {n} tests", "said launch."] if phone else [f"of {n} tests said launch."],
         ["The usual A/B test,", "one card per simulated market."] if phone
         else ["The usual A/B test at medium budgets, one card per simulated market."]),
        (wrong, [f"of {n} launches", "were wrong."] if phone
         else [f"of {n} launches were wrong."],
         [f"The test said {said} on average.", f"The truth was {true}."] if phone
         else [f"The test said {said} on average. The truth was {true}."]),
        (split_wrong, [f"of {n} wrong with", "a split budget."] if phone
         else [f"of {n} wrong with a split budget."],
         ["Each version gets its own half", "of every advertiser budget."] if phone
         else ["Each version gets its own half of every advertiser budget."]),
    )
    rows = -(-n // cols)
    card_w = (width - 2 * pad - (cols - 1) * gap) / cols
    height = round(top + rows * card_h + (rows - 1) * gap + pad)
    css = [
        ".f{transform-box:fill-box;transform-origin:center;transform:scaleX(0)}"
        ".f1{transform:none}.a{opacity:0}.a1{opacity:1}"
    ]
    body = []
    for k, (count, head, note) in enumerate(acts):
        start, end = k / 3, (k + 1) / 3
        css.append(keyframes(f"t{k}", "transform", "scaleX(1)", "scaleX(0)", start, end, TURN))
        css.append(keyframes(f"w{k}", "opacity", 1, 0, start, end, 0.012))
        css.append(f".f{k}{{animation:t{k} {LOOP}s ease-in-out infinite backwards}}")
        css.append(f".a{k}{{animation:w{k} {LOOP}s linear infinite}}")
        note_y = ty + len(head) * title_step - title_step + small_step + 8
        body.append(
            f'<g class="a a{k}"><text x="{pad - big * 0.05:.0f}" y="{top - big * 0.24:.0f}" '
            f'font-size="{big}" fill="#f5f5f7" style="letter-spacing:-.07em">{count}</text>'
            + lines(tx, ty, title, title_step, "#f5f5f7", head)
            + lines(tx, note_y, small, small_step, "#a1a1a6", note).replace(
                "<text", '<text style="font-weight:400;letter-spacing:-.015em"'
            )
            + "</g>"
        )
    for i in range(n):
        col, line = i % cols, i // cols
        x, y = pad + col * (card_w + gap), top + line * (card_h + gap)
        faces = (
            (naive["lift_pct"][i], "launch" if naive["launch"][i] else "wait"),
            (block["truth_pct"][i], "empty" if naive["wrong"][i] else "wait"),
            (split["lift_pct"][i], "launch" if split["launch"][i] else "wait"),
        )
        for k, (value, look) in enumerate(faces):
            fill = {"launch": "url(#o)", "wait": "url(#s)", "empty": "#0b0705"}[look]
            edge = ' stroke="#c2551a" stroke-width="2"' if look == "empty" else ""
            ink = "#f5f5f7" if look == "empty" else "#1d1d1f"
            body.append(
                f'<g class="f f{k}" style="animation-delay:{(col + line) * 45}ms">'
                f'<rect x="{x:.1f}" y="{y}" width="{card_w:.1f}" height="{card_h}" rx="10" '
                f'fill="{fill}"{edge}/><text x="{x + card_w / 2:.1f}" y="{y + card_h / 2}" '
                f'dy=".35em" text-anchor="middle" font-size="{size}" fill="{ink}">'
                f"{pct(value)}</text></g>"
            )
    label = (
        f"{launch} of {n} usual A/B tests said launch. {wrong} of {n} were wrong. "
        f"With a split budget, {split_wrong} of {n} were wrong."
    )
    defs = metal("o", ORANGE, width, height) + metal("s", SILVER, width, height)
    return page(width, height, label, defs, "".join(css), "".join(body))


def draw_wallet(new_spend=(50, 52, 55), phone=False):
    if phone:
        width, height, x, y, card_w = 480, 560, 22, 22, 436
        left, first, second, big = 26, 400, 510, 66
    else:
        width, height, x, y, card_w = 1200, 490, 48, 48, 624
        left, first, second, big = 740, 176, 372, 112
    card_h = round(card_w / 1.586)
    pad, name, money = card_w * 0.045, card_w * 0.036, card_w * 0.1
    moments = ((0, 0.17), (0.17, 0.34), (0.34, 1))
    css = [".a{opacity:0}.a2{opacity:1}.seam{animation:seam 10s ease-in-out infinite}"]
    seam, body = [], []
    end_shift = -card_w * (new_spend[-1] - 50) / 100
    for k, (new, (start, end)) in enumerate(zip(new_spend, moments, strict=True)):
        shift = -card_w * (new - 50) / 100
        seam.append(f"{100 * start + 3:.0f}%,{100 * min(end, 0.96):.0f}%"
                    f"{{transform:translateX({shift:.1f}px)}}")
        css.append(keyframes(f"w{k}", "opacity", 1, 0, start, end, 0.012))
        css.append(f".a{k}{{animation:w{k} 10s linear infinite}}")
        old = 100 - new
        gain = pct(100 * (new / old - 1))
        bottom = y + card_h - pad
        body.append(
            f'<g class="a a{k}"><g fill="#1d1d1f" font-size="{money:.0f}">'
            f'<text x="{x + pad:.0f}" y="{bottom:.0f}">${old}</text>'
            f'<text x="{x + card_w - pad:.0f}" y="{bottom:.0f}" text-anchor="end">${new}</text>'
            f'</g><text x="{left}" y="{first}" font-size="{big}" fill="#ff8a3f" '
            f'style="letter-spacing:-.05em">{gain}</text></g>'
        )
    css.append(f".seam{{transform:translateX({end_shift:.1f}px)}}"
               f"@keyframes seam{{0%,100%{{transform:none}}{''.join(seam)}}}")
    small = name * 1.05 if phone else 24
    upper = y + card_h - pad - money * 1.05
    card = (
        f'<g clip-path="url(#card)"><rect x="{x}" y="{y}" width="{card_w}" height="{card_h}" '
        f'fill="url(#s)"/><g class="seam"><rect x="{x + card_w / 2}" y="{y}" width="{card_w}" '
        f'height="{card_h}" fill="url(#o)"/><rect x="{x + card_w / 2 - 1}" y="{y}" width="2" '
        f'height="{card_h}" fill="#fff" opacity=".6"/></g></g>'
        f'<g fill="#1d1d1f" font-size="{name:.0f}"><text x="{x + pad:.0f}" '
        f'y="{y + pad + name * 0.7:.0f}">One advertiser</text><text x="{x + card_w - pad:.0f}" '
        f'y="{y + pad + name * 0.7:.0f}" text-anchor="end">$100 a day</text>'
        f'<text x="{x + pad:.0f}" y="{upper:.0f}">Old version</text>'
        f'<text x="{x + card_w - pad:.0f}" y="{upper:.0f}" text-anchor="end">New version</text></g>'
    )
    side = (
        f'<text x="{left}" y="{second}" font-size="{big}" fill="#f5f5f7" '
        'style="letter-spacing:-.05em">$0</text>'
        f'<g fill="#a1a1a6" font-size="{max(small, 17):.0f}" style="font-weight:400">'
        f'<text x="{left}" y="{first - big * 0.95:.0f}">What the A/B test reports</text>'
        f'<text x="{left}" y="{second - big * 0.95:.0f}">What the market gained</text></g>'
    )
    defs = (
        metal("o", ORANGE, x + 1.5 * card_w, height) + metal("s", SILVER, x + card_w, height)
        + f'<clipPath id="card"><rect x="{x}" y="{y}" width="{card_w}" height="{card_h}" '
        f'rx="{card_w * 0.04:.0f}"/></clipPath>'
    )
    new, old = new_spend[-1], 100 - new_spend[-1]
    label = (
        f"One advertiser with $100 a day. The new version takes ${new} and the old one ${old}. "
        f"The A/B test reports {pct(100 * (new / old - 1))}, but the market gained $0."
    )
    return page(width, height, label, defs, "".join(css), card + "".join(body) + side)


def draw_architecture():
    width, height = 1200, 510
    ink, soft, silver, paper = "#1d1d1f", "#6e6e73", "#a0a0a5", "#f5f5f7"
    x, y, w, h = 486, 168, 228, 144
    defs = (
        metal("silver", SILVER, w, h) + metal("orange", ORANGE, w, h)
        + '<clipPath id="station"><rect width="228" height="144" rx="15"/></clipPath>'
        + '<pattern id="brush" width="1" height="5" patternUnits="userSpaceOnUse">'
        '<path d="M0 .5H1 M0 3.5H1" stroke="#fff" stroke-opacity=".22" stroke-width=".5"/>'
        '<path d="M0 2H1" stroke="#1d1d1f" stroke-opacity=".07" stroke-width=".5"/></pattern>'
    )
    body = [
        f'<rect width="{width}" height="{height}" rx="28" fill="{paper}"/>',
        f'<path d="M48 44H72" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>',
        f'<text x="86" y="50" font-size="19" fill="{ink}">The numbers on this site</text>',
        f'<path d="M48 465H72" stroke="{silver}" stroke-width="5" stroke-linecap="round"/>',
        f'<text x="86" y="471" font-size="19" fill="{soft}">The experiment service</text>',
    ]
    rails = [
        (ink, "M130 145H426L474 193H726L774 145H1090"),
        (silver, "M90 335H426L474 287H726L774 335H1090"),
    ]
    for color, path in rails:
        body.append(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="6" '
                    'stroke-linecap="round" stroke-linejoin="round"/>')
    # one small wallet rides each line and passes under the simulator card
    for (_, path), seconds in zip(rails, (7, 9), strict=True):
        body.append('<g class="go"><rect x="-14" y="-9" width="28" height="18" rx="4" '
                    'fill="url(#silver)" stroke="#8e9197" stroke-width="1.5"/>'
                    '<rect y="-9" width="14" height="18" rx="4" fill="url(#orange)"/>'
                    f'<animateMotion dur="{seconds}s" repeatCount="indefinite" path="{path}"/></g>')
    stops = [
        (130, 145, ink, "A made up market", ("visitors, advertisers, budgets",)),
        (900, 145, ink, "Analytics", ("each test against the truth",)),
        (1090, 145, ink, "This website", ("reads saved numbers",)),
        (90, 335, silver, "Send a setup", ("API",)),
        (230, 335, silver, "Job queue", ("Postgres",)),
        (365, 335, silver, "Worker", ("takes one run",)),
        (1090, 335, silver, "Results", ("revenue lift per auction", "and range, if available")),
    ]
    for px, py, color, title, text in stops:
        above = py == 145
        ty = py - 41 if above else py + 41
        body.append(f'<circle cx="{px}" cy="{py}" r="10" fill="#fff" '
                    f'stroke="{color}" stroke-width="5"/>')
        body.append(f'<text x="{px}" y="{ty}" text-anchor="middle" '
                    f'font-size="22" fill="{ink}">{title}</text>')
        for i, line in enumerate(text):
            body.append(f'<text x="{px}" y="{ty + 24 + i * 19}" text-anchor="middle" '
                        f'font-size="15" font-weight="400" fill="{soft}">{line}</text>')
    body.append(
        f'<g transform="translate({x} {y})"><g clip-path="url(#station)">'
        f'<rect width="{w}" height="{h}" fill="url(#silver)"/>'
        f'<rect x="{w/2}" width="{w/2}" height="{h}" fill="url(#orange)"/>'
        f'<rect width="{w}" height="{h}" fill="url(#brush)"/>'
        f'<path d="M{w/2} 0V{h}" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>'
        f'<text x="{w/2}" y="70" text-anchor="middle" font-size="34" fill="{ink}">Simulator</text>'
        f'<text x="{w/2}" y="96" text-anchor="middle" font-size="16" '
        f'font-weight="400" fill="{ink}">two worlds, four tests</text></g></g>'
    )
    label = ("Site: made up market, simulator, analytics, website reading saved numbers. "
             "Local service: setup API, Postgres queue, worker, the same simulator, "
             "results with lift and range if available.")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" '
            f'aria-label="{label}"><title>How Same Wallet is built</title>'
            f'<desc>{label}</desc><defs>{defs}</defs>'
            f'<style>text{{font-family:{FONT};font-weight:600;letter-spacing:-.02em}}'
            'text[font-weight="400"]{font-weight:400}'
            '@media (prefers-reduced-motion:reduce){.go{display:none}}</style>'
            + "".join(body) + '</svg>\n')


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--data", default="frontend/public/data")
    p.add_argument("--out", default=".github/images")
    a = p.parse_args(argv)
    read = lambda name: json.loads((Path(a.data) / name).read_text(encoding="utf-8"))  # noqa: E731
    markets, results, out = read("markets.json"), read("results.json"), Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "architecture.svg").write_text(draw_architecture(), encoding="utf-8", newline="\n")
    for phone, end in ((False, ""), (True, "-phone")):
        (out / f"main-finding{end}.svg").write_text(
            draw_wall(markets, results, phone), encoding="utf-8", newline="\n"
        )
        (out / f"shared-wallet{end}.svg").write_text(
            draw_wallet(phone=phone), encoding="utf-8", newline="\n"
        )


if __name__ == "__main__":
    main()
