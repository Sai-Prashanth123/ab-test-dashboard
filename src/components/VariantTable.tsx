import { formatValue } from '../lib/format';
import type { ComparisonTable } from '../lib/table';
import LiftBadge from './LiftBadge';
import SigBadge from './SigBadge';

/** Rows = metrics, columns = variants (baseline first). Generated entirely from the registry. */
export default function VariantTable({ table }: { table: ComparisonTable }) {
  const { columns, rows } = table;
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Variant comparison table (scrolls horizontally)">
      <table className="variant-table">
        <caption>
          Every variant side by side. Lift is relative to <strong>{columns[0]?.variant}</strong> (baseline).{' '}
          <span className="best-key">★ Best</span> marks the best value per row.
        </caption>
        <thead>
          <tr>
            <th scope="col">Metric</th>
            {columns.map((c, i) => (
              <th scope="col" key={c.variant}>
                {c.variant}
                {i === 0 && <span className="col-tag">baseline</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1} className="muted">No metrics selected.</td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={row.metric.id}>
              <th scope="row" title={row.metric.description}>
                <span className="metric-name">{row.metric.label}</span>
                <span className="metric-desc">{row.metric.description}</span>
                {!row.significance && row.metric.noSignificanceReason && (
                  <span className="no-sig" title={row.metric.noSignificanceReason}>
                    No significance test <span aria-hidden="true">ⓘ</span>
                    <span className="visually-hidden">: {row.metric.noSignificanceReason}</span>
                  </span>
                )}
              </th>
              {columns.map((c, i) => {
                const best = row.best.has(i);
                return (
                  <td key={c.variant} className={best ? 'best' : undefined}>
                    <span className="value">
                      {formatValue(row.values[i], row.metric.format)}
                      {best && (
                        <span className="best-mark" title="Best value in this row">
                          {' '}★<span className="visually-hidden"> best</span>
                        </span>
                      )}
                    </span>
                    {i > 0 && <LiftBadge lift={row.lifts[i] ?? null} verdict={row.verdicts[i] ?? null} />}
                    {i > 0 && row.significance?.[i] && <SigBadge result={row.significance[i]!} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
