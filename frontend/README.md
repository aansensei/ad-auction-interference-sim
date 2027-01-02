# Same Wallet, frontend

A static web app that shows how an A/B test can mislead when both groups spend the same advertiser budgets.

Overview (`pages/Home`), Play and the first part of Plan use the main run of the full simulator, 50 seeds. The other charts use the runs in the table below. Check and Today only use what the visitor types. The benchmark table in Research waits for its own run.

Methodology (`/methodology`) is a lazy page opened by a shared receipt on Research. Its 23 source formulas live in `src/pages/Methodology/equations.ts`, rendered by KaTeX, with one plain line for each in `plain.ts`. The interactive example and calculation tests use `src/lib/interval.ts`; the receipt data is shared in `src/components/Receipt/Receipt.tsx`.

## Run it

```bash
cd frontend
npm ci
npm run dev
```

Other commands: `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:browser` (tests the production preview).

## How it connects to the simulator

The app never imports Python and never talks to a database. It reads JSON files, so the two sides can be built separately.

```text
engine + algorithms  ->  data/*.parquet  ->  analytics  ->  frontend/public/data/*.json  ->  pages
```

| File | Written by | Used by | Exists |
| :--- | :--- | :--- | :--- |
| `public/data/results.json` | `python -m analytics.report`, copied from `report/results.json` | Overview, Play, Plan picker, Research | Main run, 50 seeds |
| `public/data/uneven.json` | `python -m analytics.report` on the uneven budget run, copied from its `results.json` | Overview, the first answer card | Uneven budgets, 50 seeds |
| `public/data/markets.json` | `scripts/export_markets.py` | Overview, the wall of 50 cards | Main run, 50 seeds |
| `public/data/early.json` | `scripts/export_early.py`, from early 10-seed simulator runs | Plan call map, Research split-wallet chart, Overview answer card | Early version |
| `public/data/plan.json` | `analytics/plan.py` | Plan, the cards by test length, Overview answer card | 28-day runs, 10 seeds |
| `public/data/benchmark.json` | `analytics/`, after the full batch | Research | Uneven budgets, 50 seeds |

A missing `benchmark.json` is normal. The page then says what it is waiting for. Without `plan.json`, the Plan page leaves out the cards.

### Units

- Lift, bias and RMSE are percentages: `5.36` means 5.36%.
- Rates are fractions from 0 to 1: `0.08` means 8 out of 100.
- Every file has a `source` sentence. The app prints it next to the numbers.
- Design names match the Python side: `naive_user`, `budget_split`, `switchback`, `cluster`.
- Budget levels: `loose`, `medium`, `tight`.

### results.json

```json
{
  "version": 1,
  "source": "Full simulator, 50 seeds",
  "seeds": 50,
  "ship_threshold_pct": 0.5,
  "results": {
    "loose":  { "truth": 5.91,  "naive_user": 6.03, "budget_split": 5.86, "switchback_4h": 5.94, "wrong_calls": { "naive_user": 0, "switchback_4h": 0, "budget_split": 0 } },
    "medium": { "truth": -1.91, "naive_user": 4.95, "budget_split": -1.4, "switchback_4h": 4.25, "wrong_calls": { "naive_user": 50, "switchback_4h": 50, "budget_split": 0 } },
    "tight":  { "truth": 0.02,  "naive_user": 4.76, "budget_split": 0.02, "switchback_4h": 4.33, "wrong_calls": { "naive_user": 50, "switchback_4h": 50, "budget_split": 0 } }
  }
}
```

The Overview slider uses these three measured stops and the per-market wrong call counts from the report. The separate `uneven.json` file can use the smaller format without `seeds`, `switchback_4h` or `wrong_calls`; its answer card only uses the original three averages.

### markets.json

One list per budget level, with one entry for each seed, in the same order everywhere. The home page draws one card per entry.

```bash
python -m scripts.export_markets --root data/official --seeds 50 --source "Full simulator, 50 simulated markets"
```

```text
{
  "version": 1,
  "source": string,
  "seeds": integer,
  "budgets": {
    "loose" | "medium" | "tight": {
      "truth_pct": number[],
      "naive_user" | "budget_split": { "lift_pct": number[], "launch": boolean[], "wrong": boolean[] }
    }
  }
}
```

### plan.json

One row for each combination of market, design and duration. The values below only show the types.

```bash
python -m engine.runner --root data/official_plan --seeds 10 --plan --workers 5
python -m analytics.plan --root data/official_plan --seeds 10 --source "Full simulator, separate 28-day runs" --out frontend/public/data/plan.json
```

```text
{
  "version": 1,
  "source": string,
  "seeds": integer,
  "rows": [{
    "budget": "loose" | "medium" | "tight",
    "leak": "low" | "medium" | "high",
    "days": 7 | 14 | 28,
    "design": "naive_user" | "budget_split" | "switchback" | "cluster",
    "wrong_decision_rate": number,
    "wrong_decision_se": number,
    "bias_pct": number,
    "rmse_pct": number
  }]
}
```

Shorter durations can be cut from the same 28 day run, so they do not need extra simulation.

### benchmark.json

```text
{
  "version": 1,
  "source": string,
  "seeds": integer,
  "rows": [{ "estimator": string, "bias_pct": number, "rmse_pct": number,
             "ci_coverage": number, "wrong_decision_rate": number }]
}
```

### To plug in real results

1. Export the JSON from `analytics/` into `public/data/`.
2. Run `npm test`. The data checks fail if a field is missing or a unit looks wrong.
3. Open the page. No component needs to change.

### If the experiment service is added later

All loading goes through `src/data/source.ts`. Only that file changes when a result comes from the API instead of a JSON file. Pages receive the same types either way.

## Where things live

| Path | What it holds |
| :--- | :--- |
| `src/data/` | Types, loading and validation, and the tags of every page |
| `src/lib/` | Pure functions: Check maths, Play scoring, number formats |
| `src/motion/` | Springs and shared animations |
| `src/components/WalletCard/` | The metal card, used on every page |
| `src/components/Receipt/` | The printed receipt and the wallet that prints it |
| `src/components/ErrorPage/` | Page not found, a page that fails to load, and no connection |
| `src/styles/selection.css` | What can be highlighted, and its color. A new chart or card must be a `figure`, `role="img"` or `aria-hidden`, or be listed there |
| `src/pages/` | One folder for each page |
| `src/pages/Today/` | Daily ad budget pacing page at `/today` |
| `src/styles/` | Colour, type and spacing tokens |

## Shared links and search

`src/data/pages.ts` holds the title, description and picture of every page. `seo.ts` runs during the build and writes one HTML file per page with those tags, because link previews never run JavaScript. It also writes `robots.txt`, `sitemap.xml` and `404.html`. A new route needs an entry in `pages.ts` and a 1200 by 630 picture in `public/share/`.

| Variable at build time | What it does |
| :--- | :--- |
| `SITE_URL` | The public address, for example `https://example.com`. Without it a local build leaves out the sitemap and full links, and a Cloudflare build stops with an error |
| `GOOGLE_SITE_VERIFICATION` | The code from Google Search Console, optional |

## Deploy on Cloudflare

The site is live at [same-wallet.pages.dev](https://same-wallet.pages.dev), a Cloudflare Pages project named `same-wallet`.

A push to `main` runs the tests, then the `deploy` job in `.github/workflows/ci.yml` builds this folder with `SITE_URL` set and uploads `dist/` with `wrangler pages deploy`. The job needs two repository secrets, `CLOUDFLARE_API_TOKEN` (Cloudflare Pages edit only) and `CLOUDFLARE_ACCOUNT_ID`.

`404.html` gives unknown addresses a real 404 status. `public/_headers` lets browsers keep the files in `assets/` for a year, since their names change with their content, and asks search engines not to index the site. `wrangler.jsonc` describes the same files for a Workers deploy and is not used by this job.

When the site is opened to search engines (remove `noindex` from `public/_headers`):

1. Deploy, then open `/robots.txt` and `/sitemap.xml` on the real domain.
2. Add the site in Google Search Console, submit the sitemap and ask for indexing of the home page.
3. Paste a link into LinkedIn Post Inspector to see the preview.

### Saved data on Today

Today stores your monthly budget, campaign names, spend totals, and daily snapshots under one `localStorage` key (`same-wallet.today.v1`).
Data stays on your own device and is never sent to any server; editing again on the same local day replaces that day's snapshot.
Use Back up, Restore, or Delete my data on the page to manage it, and if storage is blocked or unreadable the page still works without saving.
