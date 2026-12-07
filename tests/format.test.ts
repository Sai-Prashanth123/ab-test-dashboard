import { describe, expect, it } from 'vitest';
import { EMPTY, formatLift, formatPValue, formatValue } from '../src/lib/format';

describe('formatter', () => {
  it('percent: fraction shown as percent (0.034 -> 3.40%)', () => {
    expect(formatValue(0.034, 'percent')).toBe('3.40%');
    expect(formatValue(0.1, 'percent')).toBe('10.00%');
  });
  it('currency, integer, decimal', () => {
    expect(formatValue(4000, 'currency')).toBe('$4,000.00');
    expect(formatValue(4.355, 'currency')).toBe('$4.36');
    expect(formatValue(12345, 'integer')).toBe('12,345');
    expect(formatValue(1.5, 'decimal')).toBe('1.50');
  });
  it('null / NaN / Infinity render as —, never 0', () => {
    for (const v of [null, undefined, NaN, Infinity, -Infinity])
      for (const f of ['integer', 'percent', 'currency', 'decimal'] as const) expect(formatValue(v, f)).toBe(EMPTY);
    expect(formatLift(null)).toBe(EMPTY);
    expect(formatLift(NaN)).toBe(EMPTY);
    expect(formatPValue(null)).toBe(EMPTY);
  });
  it('real zero still shows as zero', () => {
    expect(formatValue(0, 'currency')).toBe('$0.00');
    expect(formatValue(0, 'percent')).toBe('0.00%');
  });
  it('lift is signed', () => {
    expect(formatLift(0.2)).toBe('+20.0%');
    expect(formatLift(-0.0625)).toBe('-6.3%');
    expect(formatLift(0)).toBe('0.0%');
  });
  it('p-value', () => {
    expect(formatPValue(0.0004)).toBe('p < 0.001');
    expect(formatPValue(0.3267)).toBe('p = 0.327');
  });
});
