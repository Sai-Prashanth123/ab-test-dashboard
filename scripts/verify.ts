/**
 * Independent recompute. Reads the raw data file with its OWN parser and
 * recomputes every table cell with its OWN formulas, then compares against
 * the app's pipeline (loadText -> aggregate -> computeTable).
 *
 * Deliberately does NOT import metrics.ts or stats.ts formulas. It only
 * imports the app pipeline in order to read the app's answers.
 *
 * Usage: npx tsx scripts/verify.ts [file] [from] [to]
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
// The app under test (answers only):
import { aggregate, loadText } from '../src/lib/loadData';
import { computeTable } from '../src/lib/table';
import { METRICS } from '../src/lib/metrics';

const file = process.argv[2] ?? 'data/demo-data.csv';
const text = readFileSync(file, 'utf8');

// ---------- independent implementation ----------
type Sums = { v: number; o: number; r: number; rf: number; ra: number };

function independentSums(csv: string, from?: string, to?: string): Map<string, Sums> {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const head = lines[0]!.split(',').map((h) => h.trim().toLowerCase());
  const col = (n: string) => head.indexOf(n);
  const [ci, cv, cvis, co, cr, crf, cra] = ['date', 'variant', 'visitors', 'orders', 'revenue', 'refunds', 'refund_amount'].map(col);
  const out = new Map<string, Sums>();
  for (const line of lines.slice(1)) {
    const c = line.split(',');
    const date = ci! >= 0 ? c[ci!]!.trim() : '';
    if (from && date < from) continue;
    if (to && date > to) continue;
    const name = c[cv!]!.trim().toLowerCase();
    const s = out.get(name) ?? { v: 0, o: 0, r: 0, rf: 0, ra: 0 };
    s.v += parseFloat(c[cvis!]!);
    s.o += parseFloat(c[co!]!);
    s.r += parseFloat(c[cr!]!);
    s.rf += crf! >= 0 ? parseFloat(c[crf!]!) : 0;
    s.ra += cra! >= 0 ? parseFloat(c[cra!]!) : 0;
    out.set(name, s);
  }
  return out;
}

const div = (a: number, b: number) => (b === 0 ? null : a / b);
const formulas: Record<string, (s: Sums) => number | null> = {
  visitors: (s) => s.v,
  orders: (s) => s.o,
  conversion_rate: (s) => div(s.o, s.v),
  revenue: (s) => s.r,
  aov: (s) => div(s.r, s.o),
  revenue_per_visitor: (s) => div(s.r, s.v),
  refund_rate: (s) => div(s.rf, s.o),
  net_revenue: (s) => s.r - s.ra,
  net_revenue_per_visitor: (s) => div(s.r - s.ra, s.v),
};

// Independent normal CDF via numerical integration (Simpson's rule), not erf.
function phi(z: number): number {
  const n = 2000;
  const a = 0;
  const b = Math.abs(z);
  const h = (b - a) / n;
  const f = (x: number) => Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
  let sum = f(a) + f(b);
  for (let i = 1; i < n; i++) sum += f(a + i * h) * (i % 2 ? 4 : 2);
  const area = (sum * h) / 3;
  return z >= 0 ? 0.5 + area : 0.5 - area;
}
function pValue(x1: number, n1: number, x2: number, n2: number): number | null {
  if (n1 < 100 || n2 < 100 || x1 < 5 || x2 < 5) return null;
  const p = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (se === 0) return null;
  const z = (x2 / n2 - x1 / n1) / se;
  return 2 * (1 - phi(Math.abs(z)));
}

// ---------- compare ----------
function close(a: number | null, b: number | null, tol: number): boolean {
  if (a === null || b === null) return a === b;
  return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

let pass = 0;
let fail = 0;
function check(label: string, appVal: number | null, indep: number | null, tol = 1e-9) {
  const ok = close(appVal, indep, tol);
  ok ? pass++ : fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label.padEnd(58)} app=${String(appVal).padEnd(22)} independent=${indep}`);
}

function run(from?: string, to?: string) {
  console.log(`\n=== ${basename(file)}  range: ${from ?? 'start'} .. ${to ?? 'end'} ===`);
  const app = loadText(text, basename(file));
  if (app.fatal) throw new Error(app.fatal);
  const totals = aggregate(app.rows, app.presentFields, { from, to });
  const baseline = totals[0]!.variant;
  const table = computeTable(totals, baseline, METRICS);
  const sums = independentSums(text, from, to);

  const names = [...sums.keys()];
  check('variant count', table.columns.length, names.length, 0);
  const base = sums.get(baseline)!;
  for (const row of table.rows) {
    const f = formulas[row.metric.id];
    if (!f) {
      fail++;
      console.log(`FAIL  no independent formula for metric "${row.metric.id}"`);
      continue;
    }
    table.columns.forEach((col, i) => {
      const s = sums.get(col.variant)!;
      check(`${row.metric.id} / ${col.variant}`, row.values[i] ?? null, f(s));
      if (i > 0) {
        const bv = f(base);
        const vv = f(s);
        const indepLift = bv === null || vv === null || bv === 0 ? null : (vv - bv) / Math.abs(bv);
        check(`${row.metric.id} / ${col.variant} lift vs ${baseline}`, row.lifts[i] ?? null, indepLift);
      }
      if (row.significance && i > 0)
        // erf approximation vs numeric integration: agree to ~1e-6
        check(`${row.metric.id} / ${col.variant} p-value`, row.significance[i]?.pValue ?? null, pValue(base.o, base.v, s.o, s.v), 1e-6);
    });
  }
}

// Full range, plus two sub-ranges derived from the file's own dates (an inner
// slice and a single day), so date filtering is checked on any data set.
const csvLines = text.split(/\r?\n/);
const dateCol = csvLines[0]!.split(',').map((h) => h.trim().toLowerCase()).indexOf('date');
const allDates =
  dateCol < 0
    ? []
    : [...new Set(csvLines.slice(1).map((l) => (l.split(',')[dateCol] ?? '').trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
run();
if (allDates.length >= 3) {
  const q = Math.floor(allDates.length / 4);
  run(allDates[q], allDates[allDates.length - 1 - q]);
  run(allDates[Math.floor(allDates.length / 2)], allDates[Math.floor(allDates.length / 2)]);
}
// Small files: also check every single day (catches zero-order / zero-refund days).
if (allDates.length <= 31) for (const d of allDates) run(d, d);
console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'}: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
