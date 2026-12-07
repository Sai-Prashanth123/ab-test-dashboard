/**
 * Statistics helpers. Pure functions, no dependencies.
 */

/**
 * Error function, Abramowitz & Stegun formula 7.1.26 (max abs error 1.5e-7).
 */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * ax);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
  return sign * y;
}

/** Standard normal CDF: Φ(z) = ½(1 + erf(z/√2)). */
export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/**
 * Relative lift of `value` over `baseline`: (v − c) / |c|.
 * Null when either value is missing or the baseline is 0.
 * |c| keeps the sign meaningful ("went up" = positive) if a baseline is
 * negative (possible for net revenue when refunds exceed revenue).
 */
export function lift(value: number | null, baseline: number | null): number | null {
  if (value === null || baseline === null) return null;
  if (!Number.isFinite(value) || !Number.isFinite(baseline) || baseline === 0) return null;
  return (value - baseline) / Math.abs(baseline);
}

export type LiftVerdict = 'better' | 'worse' | 'same';

/** Whether a lift is good news, respecting higherIsBetter. */
export function liftVerdict(l: number | null, higherIsBetter: boolean): LiftVerdict | null {
  if (l === null || !Number.isFinite(l)) return null;
  if (l === 0) return 'same';
  return (l > 0) === higherIsBetter ? 'better' : 'worse';
}

export const MIN_VISITORS = 100;
export const MIN_CONVERSIONS = 5;
export const ALPHA = 0.05;

export type SignificanceLabel = 'Significant (95%)' | 'Not significant' | 'Not enough data';

export interface ZTestResult {
  z: number | null;
  pValue: number | null;
  label: SignificanceLabel;
}

export interface ProportionSample {
  successes: number | null;
  trials: number | null;
}

/**
 * Two-sided two-proportion z-test with pooled variance.
 *   p1 = x1/n1, p2 = x2/n2, p = (x1+x2)/(n1+n2)
 *   z  = (p2 − p1) / sqrt(p(1−p)(1/n1 + 1/n2))
 *   pValue = 2(1 − Φ(|z|))
 * "Not enough data" when either sample has < 100 trials or < 5 successes.
 */
export function twoProportionZTest(control: ProportionSample, variant: ProportionSample): ZTestResult {
  const notEnough: ZTestResult = { z: null, pValue: null, label: 'Not enough data' };
  const { successes: x1, trials: n1 } = control;
  const { successes: x2, trials: n2 } = variant;
  if (x1 === null || n1 === null || x2 === null || n2 === null) return notEnough;
  if (n1 < MIN_VISITORS || n2 < MIN_VISITORS || x1 < MIN_CONVERSIONS || x2 < MIN_CONVERSIONS) return notEnough;

  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const pooled = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  if (!Number.isFinite(se) || se === 0) return notEnough; // e.g. every visitor converted

  const z = (p2 - p1) / se;
  const pValue = Math.min(1, Math.max(0, 2 * (1 - normalCdf(Math.abs(z)))));
  return { z, pValue, label: pValue < ALPHA ? 'Significant (95%)' : 'Not significant' };
}

/**
 * Indices of the best value(s) in a row, respecting higherIsBetter.
 * Ties are all returned. Empty when fewer than two values are comparable,
 * because "best of one" means nothing.
 */
export function bestIndices(values: (number | null)[], higherIsBetter: boolean): Set<number> {
  const usable = values
    .map((v, i) => ({ v, i }))
    .filter((e): e is { v: number; i: number } => e.v !== null && Number.isFinite(e.v));
  if (usable.length < 2) return new Set();
  const target = higherIsBetter ? Math.max(...usable.map((e) => e.v)) : Math.min(...usable.map((e) => e.v));
  // If every value is equal, nothing is "best".
  if (usable.every((e) => e.v === target)) return new Set();
  return new Set(usable.filter((e) => e.v === target).map((e) => e.i));
}
