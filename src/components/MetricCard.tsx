import { formatValue } from '../lib/format';
import type { TableRow } from '../lib/table';
import type { VariantTotals } from '../lib/types';
import LiftBadge from './LiftBadge';
import SigBadge from './SigBadge';

/** Summary card: which variant leads on this metric, and by how much vs baseline. */
export default function MetricCard({ row, columns }: { row: TableRow; columns: VariantTotals[] }) {
  const { metric } = row;
  const leaders = [...row.best];
  const lead = leaders.length === 1 ? leaders[0]! : null;
  return (
    <article className="card" title={metric.description}>
      <h3>{metric.label}</h3>
      {lead === null ? (
        <>
          <p className="card-value">{columns.length < 2 ? formatValue(row.values[0], metric.format) : 'No clear leader'}</p>
          <p className="card-sub">{columns.length < 2
              ? 'Only one variant'
              : leaders.length > 1
                ? 'Tie between variants'
                : row.values.every((v) => v === null)
                  ? 'Not available: this data lacks a field it needs'
                  : 'Not enough data to compare'}</p>
        </>
      ) : (
        <>
          <p className="card-value">{formatValue(row.values[lead], metric.format)}</p>
          <p className="card-sub">
            Leader: <strong>{columns[lead]!.variant}</strong>
            {lead === 0 ? ' (baseline)' : ''}
          </p>
          {lead > 0 && (
            <p className="card-lift">
              <LiftBadge lift={row.lifts[lead] ?? null} verdict={row.verdicts[lead] ?? null} /> vs {columns[0]!.variant}
            </p>
          )}
          {lead > 0 && row.significance?.[lead] && (
            <p className="card-lift">
              <SigBadge result={row.significance[lead]!} />
            </p>
          )}
        </>
      )}
    </article>
  );
}
