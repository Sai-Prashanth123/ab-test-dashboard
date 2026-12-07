/** Writes a 100,000-row CSV for the performance test (to .perf/, not deployed). */
import { mkdirSync, writeFileSync } from 'node:fs';
import { mulberry32 } from '../src/lib/demoData';

const ROWS = Number(process.argv[2] ?? 100_000);
const VARIANTS = ['control', 'variant_a', 'variant_b', 'variant_c', 'variant_d'];
const rand = mulberry32(7);
const lines = ['date,variant,visitors,add_to_carts,checkouts,orders,revenue,refunds,refund_amount,rebills'];
const start = Date.UTC(2020, 0, 1);
for (let i = 0; i < ROWS; i++) {
  const day = Math.floor(i / VARIANTS.length);
  const date = new Date(start + day * 86_400_000).toISOString().slice(0, 10);
  const visitors = 2000 + Math.floor(rand() * 4000);
  const orders = Math.round(visitors * (0.015 + rand() * 0.025));
  const revenue = Math.round(orders * (40 + rand() * 50) * 100) / 100;
  const refunds = Math.round(orders * (0.02 + rand() * 0.06));
  const refundAmount = Math.round(refunds * 60 * 100) / 100;
  lines.push(`${date},${VARIANTS[i % VARIANTS.length]},${visitors},${orders * 6},${orders * 2},${orders},${revenue},${refunds},${refundAmount},${Math.round(orders * 0.1)}`);
}
mkdirSync('.perf', { recursive: true });
writeFileSync('.perf/large.csv', lines.join('\n') + '\n');
console.log(`Wrote .perf/large.csv with ${ROWS.toLocaleString()} rows`);
