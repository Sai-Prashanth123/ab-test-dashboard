import { describe, expect, it } from 'vitest';
import { bestIndices, erf, lift, liftVerdict, normalCdf, twoProportionZTest } from '../src/lib/stats';

describe('normal CDF (checked against standard normal tables)', () => {
  it.each([
    [0, 0.5],
    [1.96, 0.975],
    [-1.96, 0.025],
    [1, 0.8413],
    [-1, 0.1587],
    [1.645, 0.95],
    [2.576, 0.995],
    [3, 0.99865],
  ])('Φ(%s) ≈ %s', (z, expected) => {
    expect(normalCdf(z)).toBeCloseTo(expected, 4);
  });

  it('erf is odd and bounded', () => {
    expect(erf(0)).toBeCloseTo(0, 7);
    expect(erf(0.5)).toBeCloseTo(-erf(-0.5), 12);
    expect(erf(6)).toBeCloseTo(1, 7);
  });
});

describe('lift', () => {
  it('(variant - control) / control', () => {
    expect(lift(6, 5)).toBeCloseTo(0.2, 12);
    expect(lift(4, 5)).toBeCloseTo(-0.2, 12);
    expect(lift(5, 5)).toBe(0);
  });
  it('null when control is 0 or null', () => {
    expect(lift(5, 0)).toBeNull();
    expect(lift(5, null)).toBeNull();
    expect(lift(null, 5)).toBeNull();
  });
  it('negative baseline: increase is still a positive lift', () => {
    expect(lift(-50, -100)).toBeCloseTo(0.5, 12);
  });
  it('verdict respects higherIsBetter', () => {
    expect(liftVerdict(0.1, true)).toBe('better');
    expect(liftVerdict(0.1, false)).toBe('worse');
    expect(liftVerdict(-0.1, false)).toBe('better');
    expect(liftVerdict(0, true)).toBe('same');
    expect(liftVerdict(null, true)).toBeNull();
  });
});

describe('two-proportion z-test', () => {
  it('textbook example: 200/1000 vs 250/1000', () => {
    // p1 = 0.20, p2 = 0.25, pooled p = 450/2000 = 0.225
    // SE = sqrt(0.225 * 0.775 * (1/1000 + 1/1000)) = sqrt(0.00034875) = 0.0186748
    // z  = 0.05 / 0.0186748 = 2.6774;  two-sided p = 2(1 - Φ(2.6774)) = 0.00742
    const r = twoProportionZTest({ successes: 200, trials: 1000 }, { successes: 250, trials: 1000 });
    expect(r.z).toBeCloseTo(2.6774, 3);
    expect(r.pValue).toBeCloseTo(0.00742, 4);
    expect(r.label).toBe('Significant (95%)');
  });

  it('fixture: 50/1000 vs 60/1000 is not significant', () => {
    // pooled 0.055; SE = sqrt(0.055*0.945*0.002) = 0.0101956; z = 0.01/0.0101956 = 0.9808; p = 0.3267
    const r = twoProportionZTest({ successes: 50, trials: 1000 }, { successes: 60, trials: 1000 });
    expect(r.z).toBeCloseTo(0.9808, 3);
    expect(r.pValue).toBeCloseTo(0.3267, 3);
    expect(r.label).toBe('Not significant');
  });

  it('sign of z follows the direction of the change', () => {
    const r = twoProportionZTest({ successes: 250, trials: 1000 }, { successes: 200, trials: 1000 });
    expect(r.z).toBeCloseTo(-2.6774, 3);
    expect(r.label).toBe('Significant (95%)');
  });

  it('z = 1.96 boundary gives p ≈ 0.05', () => {
    expect(2 * (1 - normalCdf(1.96))).toBeCloseTo(0.05, 4);
  });

  it('"Not enough data" below 100 visitors or 5 orders', () => {
    expect(twoProportionZTest({ successes: 5, trials: 99 }, { successes: 50, trials: 1000 }).label).toBe('Not enough data');
    expect(twoProportionZTest({ successes: 4, trials: 1000 }, { successes: 50, trials: 1000 }).label).toBe('Not enough data');
    expect(twoProportionZTest({ successes: 50, trials: 1000 }, { successes: 4, trials: 1000 }).label).toBe('Not enough data');
    expect(twoProportionZTest({ successes: 5, trials: 100 }, { successes: 5, trials: 100 }).label).toBe('Not significant');
  });

  it('no NaN when every visitor converted', () => {
    const r = twoProportionZTest({ successes: 100, trials: 100 }, { successes: 100, trials: 100 });
    expect(r.label).toBe('Not enough data');
    expect(r.pValue).toBeNull();
  });
});

describe('bestIndices', () => {
  it('max / min by direction, ties included, nulls ignored', () => {
    expect([...bestIndices([1, 3, 2], true)]).toEqual([1]);
    expect([...bestIndices([1, 3, 2], false)]).toEqual([0]);
    expect([...bestIndices([3, 1, 3], true)]).toEqual([0, 2]);
    expect([...bestIndices([null, 2, 1], true)]).toEqual([1]);
  });
  it('nothing highlighted with fewer than 2 values or all equal', () => {
    expect(bestIndices([5], true).size).toBe(0);
    expect(bestIndices([5, null], true).size).toBe(0);
    expect(bestIndices([2, 2], true).size).toBe(0);
  });
});
