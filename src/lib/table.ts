import type { Metric, VariantTotals } from './types';
import { bestIndices, lift, liftVerdict, twoProportionZTest, type LiftVerdict, type ZTestResult } from './stats';

export interface TableRow {
  metric: Metric;
  /** One value per column (columns = variants, baseline first). */
  values: (number | null)[];
  /** Lift vs baseline per column; null for the baseline column itself. */
  lifts: (number | null)[];
  verdicts: (LiftVerdict | 'neutral' | null)[];
  best: Set<number>;
  /** z-test per column for proportion metrics; null for baseline / non-proportion. */
  significance: (ZTestResult | null)[] | null;
}

export interface ComparisonTable {
  columns: VariantTotals[];
  baseline: string;
  rows: TableRow[];
}

/** Put the baseline first and keep the remaining order. */
export function orderColumns(totals: VariantTotals[], baseline: string): VariantTotals[] {
  const b = totals.find((t) => t.variant === baseline);
  return b ? [b, ...totals.filter((t) => t !== b)] : totals;
}

/** Build the full comparison table. Pure: used by the UI and by scripts/verify.ts. */
export function computeTable(totals: VariantTotals[], baseline: string, metrics: Metric[]): ComparisonTable {
  const columns = orderColumns(totals, baseline);
  const base = columns[0];
  const rows = metrics.map((metric): TableRow => {
    const values = columns.map((c) => metric.compute(c));
    const lifts = values.map((v, i) => (i === 0 ? null : lift(v, values[0] ?? null)));
    const verdicts = lifts.map((l) => (metric.neutral && l !== null ? 'neutral' : liftVerdict(l, metric.higherIsBetter)));
    const prop = metric.proportion;
    const significance =
      prop && base
        ? columns.map((c, i) =>
            i === 0
              ? null
              : twoProportionZTest(
                  { successes: prop.successes(base), trials: prop.trials(base) },
                  { successes: prop.successes(c), trials: prop.trials(c) },
                ),
          )
        : null;
    return { metric, values, lifts, verdicts, best: metric.neutral ? new Set<number>() : bestIndices(values, metric.higherIsBetter), significance };
  });
  return { columns, baseline: base?.variant ?? baseline, rows };
}
