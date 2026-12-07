# A/B Test Results Dashboard

Every page variant side by side across the required metrics, with lift vs a chosen baseline, a significance test on conversion rate, and a validation report for the input file. Built with Vite + React + TypeScript and plain CSS. The only runtime dependencies are `react` and `react-dom`.

- **Live:** https://ab-test-results-dashboard.vercel.app
- **Repo:** https://github.com/Sai-Prashanth123/ab-test-dashboard

> **DEMO DATA.** No real sample file was provided, so the dashboard runs on a seeded, generated data set (`data/demo-data.csv`) and shows a **DEMO DATA** badge. See [When the real data arrives](#when-the-real-data-arrives).

![Dashboard](docs/screenshots/01-dashboard-desktop.png)

## Contents
- [How to run](#how-to-run)
- [Data format](#data-format)
- [Formulas](#formulas)
- [How to add a metric](#how-to-add-a-metric)
- [Verification results](#verification-results)
- [Performance](#performance)
- [What I caught](#what-i-caught)
- [Screenshots of every state](#screenshots-of-every-state)
- [Assumptions](#assumptions)
- [Project structure](#project-structure)
- [Definition of Done](#definition-of-done)

## How to run

Requires Node 22+.

```powershell
npm install
npm run dev          # http://localhost:5173
npm test             # 67 unit tests (Vitest)
npm run verify       # independent recompute, PASS/FAIL per cell
npm run build        # type-check + production build into dist/
npm run preview      # serve dist/ on http://localhost:4173
```

Other scripts: `npm run gen:demo` (regenerate the demo CSV, identical every run), `npm run gen:large` + `npm run perf` (100,000-row timing), `node scripts/screenshots.mjs` (re-take the README screenshots from a running preview).

**Load any file:** use the **Load CSV / JSON…** button, or put the file in `./data/` and open `/?file=name.csv`.

## Data format

CSV (header row) or JSON (an array of objects, or `{ "rows": [...] }`). One row per variant, or per variant per day.

| field | required | notes |
|---|---|---|
| `variant` | yes | trimmed and lower-cased: `Control`, `control ` and ` CONTROL` are the same variant |
| `visitors` | yes | whole number ≥ 0 |
| `orders` | yes | whole number, ≤ visitors |
| `revenue` | yes | ≥ 0, decimals allowed, `1,234.50` accepted |
| `date` | no | `YYYY-MM-DD`; enables the date filter and the trend chart |
| `add_to_carts`, `checkouts`, `rebills` | no | whole numbers |
| `refunds` | no | refunded orders, ≤ orders |
| `refund_amount` | no | refunded money |

Header names are matched case-insensitively with aliases (`users`/`sessions` → visitors, `purchases`/`conversions` → orders, `sales` → revenue, …). The mapping is one object, `COLUMN_MAP` in [src/lib/loadData.ts](src/lib/loadData.ts).

**Validation** (never silently drops a row). Each problem is listed with its row number and reason, and counted by reason:

| dropped (error) | kept (warning) |
|---|---|
| missing required column (whole file rejected) | empty optional cell (counted as 0) |
| non-numeric value, negative number, non-integer count | duplicate variant + date (summed) |
| orders > visitors, refunds > orders | refund_amount > revenue |
| missing variant, missing required value, invalid date | revenue with 0 orders, wrong cell count |

## Formulas

Per-day rows are **summed per variant first**; every ratio is computed from those sums. Daily ratios are never averaged.

| metric | formula | better |
|---|---|---|
| Visitors | Σ visitors | neutral (traffic split) |
| Orders | Σ orders | higher |
| Conversion rate | Σ orders ÷ Σ visitors | higher |
| Revenue | Σ revenue | higher |
| Average order value | Σ revenue ÷ Σ orders | higher |
| Revenue per visitor | Σ revenue ÷ Σ visitors | higher |
| Refund rate | Σ refunds ÷ Σ orders | **lower** |
| Net revenue | Σ revenue − Σ refund_amount | higher |
| Net revenue per visitor | net revenue ÷ Σ visitors | higher |

- **Division by zero / missing column → `null` → `—`.** Never `NaN`, `Infinity` or a fake `0`.
- **Lift vs baseline** = (variant − baseline) ÷ |baseline|; `—` if the baseline is 0 or missing. The arrow shows the direction of change; the colour and the word (*better*/*worse*) follow `higherIsBetter`, so a falling refund rate is ▼ green *better*.
- **Significance (conversion rate only):** two-sided two-proportion z-test with pooled variance.
  p = (x₁+x₂)/(n₁+n₂), z = (p₂−p₁) / √(p(1−p)(1/n₁+1/n₂)), p-value = 2(1−Φ(|z|)).
  Labels: *Significant (95%)* (p < 0.05), *Not significant*, *Not enough data* (either side < 100 visitors or < 5 orders).
  Φ is implemented in [src/lib/stats.ts](src/lib/stats.ts) with the Abramowitz & Stegun 7.1.26 erf approximation and tested against table values (Φ(1.96) = 0.975).
- **No significance for revenue metrics:** revenue is not a yes/no outcome and per-visitor revenue data (needed for its variance) is not available. Each such row says so in a tooltip.
- **Best per row** is highlighted (yellow + ★ + screen-reader text), respecting `higherIsBetter`.

All formatting goes through one formatter, [src/lib/format.ts](src/lib/format.ts).

## How to add a metric

Add **one object** to `METRICS` in [src/lib/metrics.ts](src/lib/metrics.ts). The table row, the metric checkbox, tooltips, formatting, lift, "best" highlighting and (optionally) significance all come from the registry; no component changes. For example, cart-to-order rate:

```ts
{
  id: 'cart_to_order_rate',
  label: 'Cart → order rate',
  description: 'Orders ÷ add-to-carts.',
  compute: (t) => safeDiv(t.orders, t.add_to_carts), // null if the column is absent or 0
  format: 'percent',
  higherIsBetter: true,
  // Optional: make it a tested proportion. Omit for a metric without a z-test.
  proportion: { successes: (t) => t.orders, trials: (t) => t.add_to_carts },
},
```

To make it a summary card too, add its id to `SUMMARY_METRIC_IDS` (same file). Add its independent formula to `formulas` in [scripts/verify.ts](scripts/verify.ts); verify reports `FAIL` for any registry metric it cannot recompute, so a new metric can't skip verification.

## Verification results

Full outputs are committed under [docs/proof/](docs/proof/).

### 1. Unit tests with hand-calculated numbers: 67 passed

Fixture ([tests/fixtures.ts](tests/fixtures.ts)): 2 variants × 2 days. Every value was worked out on paper first and is asserted exactly:

| | visitors | orders | revenue | refunds | refund $ | CR | AOV | RPV | refund rate | net rev | net RPV |
|---|---|---|---|---|---|---|---|---|---|---|---|
| control | 1,000 | 50 | 4,000 | 5 | 400 | 5% | 80 | 4.00 | 10% | 3,600 | 3.60 |
| variant_a | 1,000 | 60 | 4,500 | 2 | 150 | 6% | 75 | 4.50 | 3.33% | 4,350 | 4.35 |
| lift | 0% | +20% | +12.5% | | | **+20%** | −6.25% | +12.5% | −66.7% (better) | +20.8% | +20.8% |

variant_a's daily conversion rates are 5% and 10%; **averaging them would give 7.5%, the correct summed value is 6%**, and a test asserts exactly that. Also covered: division by zero, missing columns → null, inclusive date filter, lift sign when the baseline is switched, refund rate (`higherIsBetter: false`) best/verdict, ties, single variant, z-test against a textbook example (200/1000 vs 250/1000 → z = 2.677, p = 0.0074) and the fixture (z = 0.981, p = 0.327), Φ at 0, ±1, ±1.96, 1.645, 2.576, 3, the CSV/JSON loader, every validation rule, and formatting (0.034 → `3.40%`, `null`/`NaN`/`Infinity` → `—`).

```
 Test Files  4 passed (4)
      Tests  67 passed (67)
```
→ [docs/proof/unit-tests.txt](docs/proof/unit-tests.txt)

### 2. Independent recompute: 1,139 / 1,139 PASS

[scripts/verify.ts](scripts/verify.ts) reads the raw CSV with its **own** parser and recomputes every value, every lift and every p-value with its **own** formulas (it does not import `metrics.ts` or `stats.ts`; its normal CDF uses Simpson's-rule integration instead of erf). It compares against the app's pipeline for the full range, an inner range, a single middle day and every individual day (which includes the zero-order day).

```
PASS  conversion_rate / variant_a                                app=0.03006012024048096    independent=0.03006012024048096
PASS  conversion_rate / variant_a lift vs control                app=0.1970082919985609     independent=0.1970082919985609
PASS  conversion_rate / variant_a p-value                        app=3.054862234286304e-7   independent=3.0494527836211205e-7
...
ALL PASS: 1139 passed, 0 failed
```
Values and lifts must match to 1e-9 (relative). p-values must match to 1e-6 (absolute), because the app's erf approximation has a known maximum error of 1.5e-7; that is far below the 0.05 decision threshold.

→ [docs/proof/verify-output.txt](docs/proof/verify-output.txt)

### 3. Manual spot check (spreadsheet): 4 / 4 PASS

Raw CSV summed in PowerShell (`Import-Csv | Measure-Object`, no project code), compared with the running dashboard (full range, baseline control):

| cell | calculation | result | dashboard |
|---|---|---|---|
| variant_b · Average order value | 103,301.74 ÷ 1,421 | 72.6965 | **$72.70** ✓ |
| variant_c · Refund rate | 88 ÷ 1,347 | 6.53% | **6.53%** ✓ |
| variant_a · Net revenue per visitor | (108,487.12 − 4,317.58) ÷ 60,379 | 1.7253 | **$1.73** ✓ |
| variant_a · Conversion-rate lift | (3.0060% − 2.5113%) ÷ 2.5113% | +19.70% | **+19.7%** ✓ |

Edge-case files were also checked by hand in the browser (single-variant and malformed files). → [docs/proof/manual-spot-check.txt](docs/proof/manual-spot-check.txt)

### 4. Review pass for common AI mistakes

| check | result |
|---|---|
| Averaging ratios instead of summing first | Not present. All ratios use summed totals; test asserts 6% not 7.5%. |
| Off-by-one in the date filter | Inclusive on both ends; tested with single-day and two-day ranges; verify checks every single day. |
| Percent shown as a fraction | One formatter; test asserts 0.034 → `3.40%`. |
| Wrong sign on lift | Tested both directions and after swapping the baseline (−1/6). Negative baselines use \|c\|. |
| Hard-coded variant names | Only in the demo generator and the documented "control first" default ordering. |
| `NaN` / `Infinity` in the UI | `safeDiv` returns null; the formatter turns any non-finite value into `—`; tested for every metric on an all-zero variant. |

### 5. Build, bundle, console, Lighthouse

- `npm run build`: type-check passes, no warnings. → [docs/proof/build-output.txt](docs/proof/build-output.txt)
- **Initial JS bundle: 78.3 KB gzipped** (248.6 KB raw) + 2.1 KB CSS. Limit was 200 KB. The parser worker is a separate 6.2 KB chunk.
- Browser console on every state: no errors, no warnings.
- **Lighthouse** (mobile preset, throttled):

| run | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|
| **deployed (Vercel), 3 runs** | **94** / 97 / 87 (median 94) | 100 | 100 | 100 |
| local `vite preview` (3 runs) | 88 / 97 / 98 | 100 | 100 | 100 |

Live run: FCP 0.9 s, LCP 1.3 s, CLS 0, TBT 210–530 ms (the variation between runs is CPU-bound blocking time on the test machine). Reports: [docs/proof/lighthouse-live.report.html](docs/proof/lighthouse-live.report.html) (median run) · [docs/proof/lighthouse-local.report.html](docs/proof/lighthouse-local.report.html) (first local run, before the heading/robots fixes)

## Performance

- The file is parsed and validated **once**, in a **Web Worker**, so the UI never freezes. Aggregation, the comparison table and the filtered view are memoised (`useMemo`) on exactly what they depend on.
- **100,000 rows** (5.4 MB, 5 variants, 20,000 dates), production build in Chrome:

| step | time |
|---|---|
| parse + validate (in the worker, off the main thread) | 902 ms |
| longest main-thread task while results arrive | 223 ms |
| change baseline (re-compute + render) | 49 ms |
| change date range (re-aggregate + render) | 53 ms |
| trend chart | bucketed to 51-day points, 28 SVG nodes |

Node timing of the same pipeline: [docs/proof/perf-100k-node.txt](docs/proof/perf-100k-node.txt). Browser numbers: [docs/proof/perf-100k-browser.txt](docs/proof/perf-100k-browser.txt).

## What I caught

Mistakes found in my own work by tests, the verify script, screenshots and a review pass, and fixed before shipping:

1. **"Best" visitors.** The first table highlighted the variant with the most traffic as *best* and *better*. Visitors is the traffic split, not an outcome. It is now a `neutral` metric: grey lift, no verdict, no highlight.
2. **Page overflow on mobile (1).** The table was supposed to scroll, but the whole page widened to the table's width: CSS grid children default to `min-width: auto`. Fixed with `min-width: 0`.
3. **Page overflow on mobile (2).** After that fix the page was still 641 px wide on a 375 px screen. The screen-reader-only `★ best` spans are `position: absolute`, had no positioned ancestor, and escaped the scroll container. Fixed by making `.table-wrap` the containing block; measured scroll width now equals the viewport.
4. **UI freeze on 100k rows.** Parse + validate took ~1 s on the main thread. Moved into a Web Worker, cached date validation, hoisted per-row work out of the loop.
5. **Chart with 20,000 dates** would have rendered ~100,000 SVG circles plus a 20,000-row data table. Long ranges are now bucketed (orders and visitors summed per bucket, then divided: no averaged ratios), markers are dropped above 120 points, and the data table renders only when opened.
6. **Misleading day count.** The header said "(2 days)" for a range spanning 5 calendar days. It now says "2 days with data".
7. **Absent column shown as zero.** A file without `refunds` would have shown a 0% refund rate. Missing optional columns are now `null` → `—`, and the summary card explains why.
8. **Missing file returned as HTML.** Static hosts often answer a missing file with `index.html` and status 200, which would be parsed as a broken CSV. HTML responses are now treated as "file not found".
9. **Negative baseline lift sign.** If net revenue is negative, (v − c)/c flips the sign. Lift uses \|c\| so "went up" is always positive.
10. **Lighthouse findings:** heading levels skipped (h1 → h3) and no `robots.txt`. Both fixed: Accessibility and SEO went from 98 / 91 to 100 / 100.
11. **Verify script tied to the demo data.** It originally checked hard-coded demo date ranges, which would fail on real data. The ranges are now derived from the file.

## Screenshots of every state

All taken from the production build with [scripts/screenshots.mjs](scripts/screenshots.mjs) (headless Chrome).

| | |
|---|---|
| **Baseline = variant_b, date range = one day** (zero-order day: AOV `—`, z-test "Not enough data") | **Metric picker** (some metrics hidden) |
| ![](docs/screenshots/02-baseline-and-date-filter.png) | ![](docs/screenshots/03-metric-picker.png) |
| **Malformed rows**: each dropped row with line number and reason, counts by reason, ignored column | **Single-variant data set** |
| ![](docs/screenshots/04-validation-malformed-rows.png) | ![](docs/screenshots/05-single-variant.png) |
| **Missing required column** | **Missing data file** |
| ![](docs/screenshots/06-missing-required-columns.png) | ![](docs/screenshots/07-missing-file.png) |
| **JSON without dates, a variant with 0 visitors, no refund columns** | **Mobile (390 px): the table scrolls, the page doesn't** |
| ![](docs/screenshots/08-no-dates-and-zero-visitors.png) | ![](docs/screenshots/09-mobile.png) |

Open any state on the live site: [malformed rows](https://ab-test-results-dashboard.vercel.app/?file=samples/malformed.csv) · [single variant](https://ab-test-results-dashboard.vercel.app/?file=samples/single-variant.csv) · [missing columns](https://ab-test-results-dashboard.vercel.app/?file=samples/missing-columns.csv) · [no dates / zero visitors](https://ab-test-results-dashboard.vercel.app/?file=samples/no-dates.json) · [missing file](https://ab-test-results-dashboard.vercel.app/?file=does-not-exist.csv)

## Assumptions

Every ambiguity and the decision taken is in **[ASSUMPTIONS.md](ASSUMPTIONS.md)** (25 items). The main ones: demo data because no real file was given; USD; ISO dates only; absent optional column = unknown (not 0); visitors treated as neutral; significance only on conversion rate with no multiple-comparison correction.

## When the real data arrives

1. Put the file in `./data/`.
2. If its column names differ, add aliases to `COLUMN_MAP` in `src/lib/loadData.ts` (the only place that knows column names).
3. Replace or extend the metric list in `METRICS` (`src/lib/metrics.ts`) with the employer's required metrics.
4. In `src/config.ts` set `file` to the new file name and `isDemo: false` (removes the DEMO DATA badge); update the preload link in `index.html`.
5. Run `npm test` and `npx tsx scripts/verify.ts data/<file>`; fix every FAIL before sending the link.

## Project structure

```
data/                     static files served at / (demo data, sample edge-case files, robots.txt)
src/
  config.ts               which data file loads by default, demo flag
  lib/
    metrics.ts            metric registry + safeDiv
    stats.ts              lift, erf / normal CDF, z-test, best-per-row
    loadData.ts           CSV/JSON parsing, column mapping, validation, aggregation
    table.ts              builds the comparison table (used by UI and verify script)
    format.ts             the single number formatter
    demoData.ts           seeded demo data generator
    parseAsync.ts, parse.worker.ts   off-main-thread parsing
  components/             Dashboard, Header, Controls, SummaryCards, MetricCard,
                          VariantTable, TrendChart, ValidationSummary, EmptyState, badges
tests/                    metrics, stats, loadData, format (Vitest)
scripts/                  verify.ts, genDemoCsv.ts, genLarge.ts, perf.ts, screenshots.mjs
docs/screenshots/, docs/proof/   evidence referenced above
```

## Definition of Done

- [x] App loads the data file and shows all variants side by side
- [x] All required metrics present, values match the independent recompute (1,139 / 1,139 PASS)
- [x] Adding a metric = one registry entry ([example](#how-to-add-a-metric))
- [x] Lift and significance correct and tested
- [x] No `NaN` / `Infinity` anywhere, `—` for undefined
- [x] Validation summary shown, errors handled with clear messages
- [x] Unit tests pass (`npm test`: 67 passed)
- [x] Production build passes with no console errors or warnings
- [x] Bundle size (78.3 KB gzipped) and Lighthouse score measured and reported
- [x] Deployed to Vercel, public link works
- [x] README includes how to run, data format, how to add a metric, formulas, assumptions, verification results, "What I caught"
- [x] `ASSUMPTIONS.md` is complete
