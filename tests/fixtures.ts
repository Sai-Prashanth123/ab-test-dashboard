/**
 * Tiny hand-checkable fixture: 2 variants x 2 days, round numbers.
 *
 *            day         visitors orders revenue refunds refund_amount
 * control    2026-01-01    600     30     2400      3        240
 * control    2026-01-02    400     20     1600      2        160
 * variant_a  2026-01-01    800     40     3000      2        150
 * variant_a  2026-01-02    200     20     1500      0          0
 *
 * Totals (computed on paper):
 *   control:   visitors 1000, orders 50, revenue 4000, refunds 5, refund_amount 400
 *   variant_a: visitors 1000, orders 60, revenue 4500, refunds 2, refund_amount 150
 *
 * Note variant_a's daily conversion rates are 40/800 = 5% and 20/200 = 10%.
 * Averaging those gives 7.5%, which is WRONG. Summing first gives 60/1000 = 6%.
 */
export const FIXTURE_CSV = `date,variant,visitors,orders,revenue,refunds,refund_amount
2026-01-01,control,600,30,2400,3,240
2026-01-02,control,400,20,1600,2,160
2026-01-01,variant_a,800,40,3000,2,150
2026-01-02,variant_a,200,20,1500,0,0
`;
