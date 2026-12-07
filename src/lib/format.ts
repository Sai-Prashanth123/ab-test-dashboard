import type { MetricFormat } from './types';

/** The single placeholder for undefined values. Never NaN, Infinity or 0. */
export const EMPTY = '—';

/** Currency for display. Assumption: the data is in USD (see ASSUMPTIONS.md). */
export const CURRENCY = 'USD';

const integerFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const decimalFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: CURRENCY, minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Intl percent multiplies by 100: 0.034 -> "3.40%". Values are stored as fractions.
const percentFmt = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signedPercentFmt = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export function isUsable(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Format a metric value. Anything null / NaN / ±Infinity renders as "—". */
export function formatValue(value: number | null | undefined, format: MetricFormat): string {
  if (!isUsable(value)) return EMPTY;
  switch (format) {
    case 'integer':
      return integerFmt.format(value);
    case 'percent':
      return percentFmt.format(value);
    case 'currency':
      return currencyFmt.format(value);
    case 'decimal':
      return decimalFmt.format(value);
  }
}

/** Format a lift fraction as a signed percent: 0.2 -> "+20.0%". */
export function formatLift(lift: number | null | undefined): string {
  if (!isUsable(lift)) return EMPTY;
  return signedPercentFmt.format(lift);
}

export function formatPValue(p: number | null | undefined): string {
  if (!isUsable(p)) return EMPTY;
  if (p < 0.001) return 'p < 0.001';
  return `p = ${p.toFixed(3)}`;
}
