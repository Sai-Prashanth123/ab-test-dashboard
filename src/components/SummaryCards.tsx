import { SUMMARY_METRIC_IDS } from '../lib/metrics';
import type { ComparisonTable } from '../lib/table';
import MetricCard from './MetricCard';

export default function SummaryCards({ table }: { table: ComparisonTable }) {
  const rows = SUMMARY_METRIC_IDS.map((id) => table.rows.find((r) => r.metric.id === id)).filter((r) => r !== undefined);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="cards-title">
      <h2 id="cards-title" className="visually-hidden">Key metrics</h2>
      <div className="cards">
      {rows.map((row) => (
        <MetricCard key={row.metric.id} row={row} columns={table.columns} />
      ))}
      </div>
    </section>
  );
}
