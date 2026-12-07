/**
 * Seeded demo data generator. Fixed seed => identical output every run.
 * Used ONLY when no real data is available; the UI labels it "DEMO DATA".
 */

/** mulberry32 PRNG: small, fast, deterministic. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_SEED = 20261208;
export const DEMO_START = '2026-11-01';
export const DEMO_DAYS = 14;

interface VariantProfile {
  name: string;
  cr: number; // base conversion rate
  aov: number; // base average order value
  refundRate: number; // base share of orders refunded
}

const PROFILES: VariantProfile[] = [
  { name: 'control', cr: 0.025, aov: 62, refundRate: 0.05 },
  { name: 'variant_a', cr: 0.029, aov: 60, refundRate: 0.045 },
  { name: 'variant_b', cr: 0.024, aov: 71, refundRate: 0.03 },
  { name: 'variant_c', cr: 0.027, aov: 58, refundRate: 0.065 },
];

/** Edge cases the spec asks for, so divide-by-zero handling is exercised. */
const ZERO_REFUND_DAYS = new Set([2, 5, 9, 12]); // variant_b: no refunds on these day indexes
const ZERO_ORDER_DAY = { variant: 'variant_c', day: 6 }; // one day with zero orders

const round2 = (x: number) => Math.round(x * 100) / 100;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface DemoRow {
  date: string;
  variant: string;
  visitors: number;
  add_to_carts: number;
  checkouts: number;
  orders: number;
  revenue: number;
  refunds: number;
  refund_amount: number;
  rebills: number;
}

export function generateDemoRows(seed = DEMO_SEED): DemoRow[] {
  const rand = mulberry32(seed);
  const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
  const rows: DemoRow[] = [];
  for (let day = 0; day < DEMO_DAYS; day++) {
    const date = addDays(DEMO_START, day);
    for (const p of PROFILES) {
      const visitors = Math.round(between(2000, 6000));
      const cr = clamp(p.cr * between(0.85, 1.15), 0.015, 0.04);
      let orders = Math.round(visitors * cr);
      if (p.name === ZERO_ORDER_DAY.variant && day === ZERO_ORDER_DAY.day) orders = 0;
      const aov = clamp(p.aov * between(0.9, 1.1), 40, 90);
      const revenue = round2(orders * aov);
      let refunds = Math.round(orders * clamp(p.refundRate * between(0.7, 1.3), 0.02, 0.08));
      if (p.name === 'variant_b' && ZERO_REFUND_DAYS.has(day)) refunds = 0;
      const refund_amount = round2(refunds * aov * between(0.8, 1));
      const checkouts = Math.round(orders * between(1.4, 1.9));
      const add_to_carts = Math.round(checkouts * between(2, 3));
      const rebills = Math.round(orders * between(0.1, 0.2));
      rows.push({ date, variant: p.name, visitors, add_to_carts, checkouts, orders, revenue, refunds, refund_amount, rebills });
    }
  }
  return rows;
}

export const CSV_COLUMNS: (keyof DemoRow)[] = [
  'date', 'variant', 'visitors', 'add_to_carts', 'checkouts', 'orders', 'revenue', 'refunds', 'refund_amount', 'rebills',
];

export function toCsv(rows: DemoRow[]): string {
  const lines = [CSV_COLUMNS.join(',')];
  for (const r of rows) lines.push(CSV_COLUMNS.map((c) => (typeof r[c] === 'number' ? String(r[c]) : r[c])).join(','));
  return lines.join('\n') + '\n';
}
