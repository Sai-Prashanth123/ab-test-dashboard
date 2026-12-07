import type { Metric, VariantTotals } from './types';

/** Division that returns null instead of NaN / Infinity. */
export function safeDiv(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null) return null;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  return numerator / denominator;
}

/** Subtraction that propagates null (e.g. missing refund_amount column). */
function safeSub(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null;
  return a - b;
}

const netRevenue = (t: VariantTotals) => safeSub(t.revenue, t.refund_amount);

const NO_REVENUE_SIG =
  'No significance test: revenue is not a yes/no outcome and per-visitor revenue data (needed for its variance) is not available.';

/**
 * Metric registry. Every table row, summary card and metric checkbox is
 * generated from this list. To add a metric, add one object here.
 * All ratios are computed from per-variant SUMS (never averaged daily ratios).
 */
export const METRICS: Metric[] = [
  {
    id: 'visitors',
    label: 'Visitors',
    description: 'Sum of unique visitors who saw the variant.',
    compute: (t) => t.visitors,
    format: 'integer',
    higherIsBetter: true,
    neutral: true,
    noSignificanceReason: 'Traffic split, not an outcome: no significance test and no "best".',
  },
  {
    id: 'orders',
    label: 'Orders',
    description: 'Sum of completed purchases.',
    compute: (t) => t.orders,
    format: 'integer',
    higherIsBetter: true,
    noSignificanceReason: 'Raw count: see conversion rate for the significance test.',
  },
  {
    id: 'conversion_rate',
    label: 'Conversion rate',
    description: 'Orders ÷ visitors. Tested with a two-sided, pooled two-proportion z-test.',
    compute: (t) => safeDiv(t.orders, t.visitors),
    format: 'percent',
    higherIsBetter: true,
    proportion: { successes: (t) => t.orders, trials: (t) => t.visitors },
  },
  {
    id: 'revenue',
    label: 'Revenue',
    description: 'Sum of gross revenue.',
    compute: (t) => t.revenue,
    format: 'currency',
    higherIsBetter: true,
    noSignificanceReason: NO_REVENUE_SIG,
  },
  {
    id: 'aov',
    label: 'Average order value',
    description: 'Revenue ÷ orders.',
    compute: (t) => safeDiv(t.revenue, t.orders),
    format: 'currency',
    higherIsBetter: true,
    noSignificanceReason: NO_REVENUE_SIG,
  },
  {
    id: 'revenue_per_visitor',
    label: 'Revenue per visitor',
    description: 'Revenue ÷ visitors.',
    compute: (t) => safeDiv(t.revenue, t.visitors),
    format: 'currency',
    higherIsBetter: true,
    noSignificanceReason: NO_REVENUE_SIG,
  },
  {
    id: 'refund_rate',
    label: 'Refund rate',
    description: 'Refunded orders ÷ orders. Lower is better.',
    compute: (t) => safeDiv(t.refunds, t.orders),
    format: 'percent',
    higherIsBetter: false,
    noSignificanceReason: 'Not tested: refunds are counted per order, not per visitor, and the sample is small.',
  },
  {
    id: 'net_revenue',
    label: 'Net revenue',
    description: 'Revenue − refund amount.',
    compute: netRevenue,
    format: 'currency',
    higherIsBetter: true,
    noSignificanceReason: NO_REVENUE_SIG,
  },
  {
    id: 'net_revenue_per_visitor',
    label: 'Net revenue per visitor',
    description: 'Net revenue ÷ visitors.',
    compute: (t) => safeDiv(netRevenue(t), t.visitors),
    format: 'currency',
    higherIsBetter: true,
    noSignificanceReason: NO_REVENUE_SIG,
  },
];

/** Metrics shown as summary cards at the top (ids from the registry). */
export const SUMMARY_METRIC_IDS = ['conversion_rate', 'revenue_per_visitor', 'net_revenue'];

export function getMetric(id: string): Metric | undefined {
  return METRICS.find((m) => m.id === id);
}
