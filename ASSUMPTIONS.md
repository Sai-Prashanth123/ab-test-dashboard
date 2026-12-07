# Assumptions

Every place where the spec or data was unclear, and what I decided. Each item says where it lives in code.

## Data
1. **No real data was provided.** `./data/` had no sample file, so the app uses a seeded generator (`src/lib/demoData.ts`, seed `20261208`) written to `data/demo-data.csv`. The header shows a **DEMO DATA** badge whenever that file is loaded (`src/config.ts`).
2. **`./data/` is the static folder** (`vite.config.ts` → `publicDir: 'data'`). The app fetches the data file at runtime instead of bundling it, so the loader reads real files exactly as it will with real data, and the bundle stays small.
3. **Granularity:** one row per variant, or per variant per day. If several rows share the same variant + date they are **summed** and flagged as a `duplicate` warning (never silently merged).
4. **Required columns:** `variant, visitors, orders, revenue`. Optional: `date, add_to_carts, checkouts, refunds, refund_amount, rebills`. Header names are matched case-insensitively, ignoring spaces/dashes/underscores, with aliases (`users`, `sessions` → visitors; `purchases`, `conversions` → orders; `sales` → revenue …) in `COLUMN_MAP` (`src/lib/loadData.ts`), the only place that knows source column names.
5. **Absent optional column ≠ zero.** If the file has no `refunds` column, refund rate and net revenue show `—` (null), not `0%`. An **empty cell** in an optional column that does exist is counted as 0 and reported as an `empty_optional` warning (row kept). An empty **required** cell drops the row.
6. **Numbers:** plain decimals, optionally with comma thousands separators (`1,234.50`). Rejected as non-numeric: currency symbols, scientific notation, words. Count fields (visitors, orders, carts, checkouts, refunds, rebills) must be whole numbers.
7. **Dates:** ISO `YYYY-MM-DD` only; impossible dates (`2026-11-31`) are rejected. Other formats are ambiguous (01/02 = Jan 2 or Feb 1?) so I did not guess.
8. **Variant names** are trimmed, lower-cased and inner whitespace collapsed: `Control`, `control `, ` CONTROL` are the same variant.
9. **Currency is USD** (the spec does not say). Change `CURRENCY` in `src/lib/format.ts`.
10. **`refund_amount > revenue`** on a row is allowed but warned; `orders == 0` with revenue > 0 is warned. The spec only lists the five hard rejections (missing column, non-numeric, negative, orders > visitors, refunds > orders), so these are kept.
11. **Row numbers** in the validation list are file line numbers (header = line 1) for CSV and 1-based array positions for JSON.
12. Demo data range is 2026-11-01 → 2026-11-14. The spec's forced edge cases are deliberate: `variant_b` has 0 refunds on 4 days and `variant_c` has **0 orders on 2026-11-07**, so that day's conversion rate (0%) sits outside the 1.5–4% range by design.

## Metrics and statistics
13. **Ratios use summed totals** per variant over the selected date range. Daily ratios are never averaged.
14. **Visitors is a neutral metric.** It is the traffic split, not an outcome: lift is shown in grey with no "better/worse" and no "best" highlight. Orders, revenue and net revenue are totals and depend on the traffic split; the per-visitor metrics are the fair comparison. I kept the spec's default list unchanged.
15. **Lift** = (variant − baseline) / |baseline|. The absolute value only matters if a baseline is negative (net revenue when refunds exceed revenue), so that "went up" is always a positive lift. `null` when the baseline is 0 or missing.
16. **Better/worse** follows `higherIsBetter`: refund rate going down is green "better".
17. **Significance** is only computed for conversion rate (two-sided pooled two-proportion z-test, α = 0.05). "Not enough data" if either side has < 100 visitors or < 5 orders, or if the pooled rate is 0 or 1 (standard error 0). No multiple-comparison correction is applied across variants; that is noted here rather than silently changed.
18. **No significance for revenue metrics**, refund rate, visitors or orders. Each row says why in a tooltip (`noSignificanceReason` in the registry).
19. **Best per row:** ties are all marked only if they are not *all* equal; if every value is equal, or fewer than two values are comparable, nothing is highlighted.
20. **Summary card "leader"** = the single best value for that metric across all variants including the baseline. If the baseline leads, the card says so and shows no lift.
21. **Normal CDF:** Abramowitz & Stegun 7.1.26 erf approximation (max error 1.5e-7). The verify script cross-checks p-values against numerical integration.

## UI
22. **Date filter** is inclusive on both ends and limited to the data's date range; if "from" is moved past "to" the other end follows, so the range can never be inverted.
23. The baseline defaults to `control` when present, otherwise the first variant in the file. Columns are ordered baseline first, then file order.
24. `?file=samples/x.csv` loads another file from `./data/` (letters, digits, `-`, `_`, `/` and a `.csv`/`.json` extension only). Used for the error-state screenshots and for reviewers; the badge only shows DEMO DATA for the demo file.
25. Long ranges in the trend chart (> 180 days) are grouped into equal buckets, summing orders and visitors per bucket before dividing.
