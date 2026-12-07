import { describe, expect, it } from 'vitest';
import { METRICS, getMetric, safeDiv } from '../src/lib/metrics';
import { aggregate, loadCsv } from '../src/lib/loadData';
import { computeTable } from '../src/lib/table';
import type { VariantTotals } from '../src/lib/types';
import { FIXTURE_CSV } from './fixtures';

const loaded = loadCsv(FIXTURE_CSV, 'fixture.csv');
const totals = aggregate(loaded.rows, loaded.presentFields);
const control = totals.find((t) => t.variant === 'control')!;
const variantA = totals.find((t) => t.variant === 'variant_a')!;
const m = (id: string) => getMetric(id)!;

describe('aggregation', () => {
  it('loads every fixture row with no issues', () => {
    expect(loaded.fatal).toBeNull();
    expect(loaded.rows).toHaveLength(4);
    expect(loaded.issues).toHaveLength(0);
  });

  it('sums each variant across days', () => {
    expect(control).toMatchObject({ visitors: 1000, orders: 50, revenue: 4000, refunds: 5, refund_amount: 400 });
    expect(variantA).toMatchObject({ visitors: 1000, orders: 60, revenue: 4500, refunds: 2, refund_amount: 150 });
  });

  it('computes conversion rate from sums, not the mean of daily ratios', () => {
    // Hand calc: 60 / 1000 = 0.06. Mean of daily ratios would be (0.05 + 0.10) / 2 = 0.075.
    expect(m('conversion_rate').compute(variantA)).toBe(0.06);
    expect(m('conversion_rate').compute(variantA)).not.toBe(0.075);
  });

  it('control first, then order of appearance', () => {
    expect(totals.map((t) => t.variant)).toEqual(['control', 'variant_a']);
  });
});

describe('every default metric matches the hand calculation', () => {
  // Paper calculations:
  // control:   CR 50/1000=0.05, AOV 4000/50=80, RPV 4000/1000=4, refund rate 5/50=0.1,
  //            net 4000-400=3600, net RPV 3600/1000=3.6
  // variant_a: CR 60/1000=0.06, AOV 4500/60=75, RPV 4500/1000=4.5, refund rate 2/60=0.0333..,
  //            net 4500-150=4350, net RPV 4350/1000=4.35
  const expected: Record<string, [number, number]> = {
    visitors: [1000, 1000],
    orders: [50, 60],
    conversion_rate: [0.05, 0.06],
    revenue: [4000, 4500],
    aov: [80, 75],
    revenue_per_visitor: [4, 4.5],
    refund_rate: [0.1, 1 / 30],
    net_revenue: [3600, 4350],
    net_revenue_per_visitor: [3.6, 4.35],
  };

  it('covers every registry metric', () => {
    expect(Object.keys(expected).sort()).toEqual(METRICS.map((x) => x.id).sort());
  });

  for (const [id, [c, v]] of Object.entries(expected)) {
    it(id, () => {
      expect(m(id).compute(control)).toBeCloseTo(c, 12);
      expect(m(id).compute(variantA)).toBeCloseTo(v, 12);
    });
  }
});

describe('division by zero', () => {
  const zero: VariantTotals = {
    variant: 'empty', rows: 1, visitors: 0, orders: 0, revenue: 0,
    add_to_carts: 0, checkouts: 0, refunds: 0, refund_amount: 0, rebills: 0,
  };

  it('safeDiv returns null, never NaN or Infinity', () => {
    expect(safeDiv(5, 0)).toBeNull();
    expect(safeDiv(0, 0)).toBeNull();
    expect(safeDiv(null, 5)).toBeNull();
    expect(safeDiv(5, null)).toBeNull();
    expect(safeDiv(1, 4)).toBe(0.25);
  });

  it('ratio metrics are null for a variant with zero visitors and orders', () => {
    for (const id of ['conversion_rate', 'aov', 'revenue_per_visitor', 'refund_rate', 'net_revenue_per_visitor'])
      expect(m(id).compute(zero)).toBeNull();
  });

  it('no metric returns NaN or Infinity for an all-zero variant', () => {
    for (const metric of METRICS) {
      const v = metric.compute(zero);
      expect(v === null || Number.isFinite(v)).toBe(true);
    }
  });

  it('metrics needing an absent column are null, not 0', () => {
    const noRefundCols = loadCsv('variant,visitors,orders,revenue\ncontrol,100,5,500\n', 'x.csv');
    const [t] = aggregate(noRefundCols.rows, noRefundCols.presentFields);
    expect(t!.refunds).toBeNull();
    expect(m('refund_rate').compute(t!)).toBeNull();
    expect(m('net_revenue').compute(t!)).toBeNull();
    expect(m('conversion_rate').compute(t!)).toBe(0.05);
  });
});

describe('comparison table', () => {
  const table = computeTable(totals, 'control', METRICS);
  const row = (id: string) => table.rows.find((r) => r.metric.id === id)!;

  it('baseline column first, no lift for baseline', () => {
    expect(table.columns.map((c) => c.variant)).toEqual(['control', 'variant_a']);
    expect(row('conversion_rate').lifts[0]).toBeNull();
  });

  it('lifts match hand calculations', () => {
    // CR: (0.06-0.05)/0.05 = +0.2; AOV: (75-80)/80 = -0.0625; RPV: (4.5-4)/4 = +0.125
    // refund rate: (1/30 - 0.1)/0.1 = -2/3; net revenue: (4350-3600)/3600 = 0.208333..
    expect(row('conversion_rate').lifts[1]).toBeCloseTo(0.2, 12);
    expect(row('aov').lifts[1]).toBeCloseTo(-0.0625, 12);
    expect(row('revenue_per_visitor').lifts[1]).toBeCloseTo(0.125, 12);
    expect(row('refund_rate').lifts[1]).toBeCloseTo(-2 / 3, 12);
    expect(row('net_revenue').lifts[1]).toBeCloseTo(750 / 3600, 12);
    expect(row('visitors').lifts[1]).toBe(0);
  });

  it('verdicts respect higherIsBetter (refund rate down = better)', () => {
    expect(row('conversion_rate').verdicts[1]).toBe('better');
    expect(row('aov').verdicts[1]).toBe('worse');
    expect(row('refund_rate').verdicts[1]).toBe('better');
    expect(row('orders').verdicts[1]).toBe('better');
    expect(row('visitors').verdicts[1]).toBe('neutral'); // traffic split: never better/worse
  });

  it('best value: max when higher is better, min when lower is better', () => {
    expect([...row('conversion_rate').best]).toEqual([1]);
    expect([...row('aov').best]).toEqual([0]);
    expect([...row('refund_rate').best]).toEqual([1]); // 3.3% beats 10%
    expect([...row('visitors').best]).toEqual([]); // neutral metric: nothing highlighted
  });

  it('ties are not highlighted', () => {
    const tie = computeTable([control, { ...variantA, orders: 50, revenue: 4000 }], 'control', METRICS);
    expect(tie.rows.find((r) => r.metric.id === 'conversion_rate')!.best.size).toBe(0);
  });

  it('switching the baseline flips the lift sign', () => {
    const flipped = computeTable(totals, 'variant_a', METRICS);
    const cr = flipped.rows.find((r) => r.metric.id === 'conversion_rate')!;
    expect(flipped.columns[0]!.variant).toBe('variant_a');
    // (0.05-0.06)/0.06 = -1/6
    expect(cr.lifts[1]).toBeCloseTo(-1 / 6, 12);
    expect(cr.verdicts[1]).toBe('worse');
  });

  it('significance only on the conversion-rate row', () => {
    expect(row('conversion_rate').significance).not.toBeNull();
    expect(row('revenue').significance).toBeNull();
    expect(row('conversion_rate').significance![0]).toBeNull();
  });

  it('single-variant data: no lift, no best, no significance', () => {
    const one = computeTable([control], 'control', METRICS);
    for (const r of one.rows) {
      expect(r.best.size).toBe(0);
      expect(r.lifts).toEqual([null]);
    }
  });

  it('date range filter is inclusive on both ends', () => {
    const day1 = aggregate(loaded.rows, loaded.presentFields, { from: '2026-01-01', to: '2026-01-01' });
    expect(day1.find((t) => t.variant === 'control')!.visitors).toBe(600);
    const both = aggregate(loaded.rows, loaded.presentFields, { from: '2026-01-01', to: '2026-01-02' });
    expect(both.find((t) => t.variant === 'control')!.visitors).toBe(1000);
    const day2 = aggregate(loaded.rows, loaded.presentFields, { from: '2026-01-02', to: null });
    expect(day2.find((t) => t.variant === 'variant_a')!.orders).toBe(20);
  });
});
