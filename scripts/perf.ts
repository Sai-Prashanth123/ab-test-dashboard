/** Times the exact pipeline the UI runs, on the 100k-row file. */
import { readFileSync } from 'node:fs';
import { aggregate, dailyTotals, dateRange, loadText, variantOrder } from '../src/lib/loadData';
import { METRICS } from '../src/lib/metrics';
import { computeTable } from '../src/lib/table';

const text = readFileSync('.perf/large.csv', 'utf8');
const t = (label: string, fn: () => unknown) => {
  const s = performance.now();
  const r = fn();
  console.log(`${label.padEnd(44)} ${(performance.now() - s).toFixed(1)} ms`);
  return r;
};
for (let run = 1; run <= 3; run++) {
  console.log(`--- run ${run} (${(text.length / 1e6).toFixed(1)} MB) ---`);
  const res = t('parse + validate (once per file)', () => loadText(text, 'large.csv')) as ReturnType<typeof loadText>;
  const variants = t('variant order + date list', () => [variantOrder(res.rows), dateRange(res.rows)]) as [string[], string[]];
  t('daily totals for trend chart', () => dailyTotals(res.rows));
  const totals = t('aggregate (full range)', () => aggregate(res.rows, res.presentFields, {}, variants[0])) as ReturnType<typeof aggregate>;
  t('aggregate (date filter change)', () => aggregate(res.rows, res.presentFields, { from: '2021-01-01', to: '2021-12-31' }, variants[0]));
  t('computeTable (baseline change)', () => computeTable(totals, 'variant_b', METRICS));
  console.log(`rows used ${res.rows.length.toLocaleString()}, dropped ${res.droppedRows}, variants ${variants[0].length}, dates ${variants[1].length}`);
}
