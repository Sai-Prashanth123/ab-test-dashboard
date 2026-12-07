import type { LoadResult } from '../lib/types';

const MAX_LISTED = 100;

/** Shows how many rows were read, kept and dropped, grouped by reason, with row numbers. */
export default function ValidationSummary({ result, open }: { result: LoadResult; open?: boolean }) {
  const errors = result.issues.filter((i) => i.severity === 'error');
  const warnings = result.issues.filter((i) => i.severity === 'warning');
  const byCode = new Map<string, { severity: string; count: number; example: string }>();
  for (const i of result.issues) {
    const e = byCode.get(i.code);
    if (e) e.count++;
    else byCode.set(i.code, { severity: i.severity, count: 1, example: i.message });
  }
  const clean = result.issues.length === 0 && !result.fatal && result.ignoredColumns.length === 0;
  const isJson = result.fileName.toLowerCase().endsWith('.json');

  return (
    <details className={`validation ${errors.length || result.fatal ? 'has-errors' : ''}`} open={open || errors.length > 0 || !!result.fatal}>
      <summary>
        <strong>Data validation:</strong> {result.totalRows.toLocaleString('en-US')} rows read ·{' '}
        {result.rows.length.toLocaleString('en-US')} used ·{' '}
        <span className={result.droppedRows ? 'text-bad' : undefined}>{result.droppedRows.toLocaleString('en-US')} dropped</span> ·{' '}
        {warnings.length.toLocaleString('en-US')} warnings {clean && <span className="text-good">✓ all rows valid</span>}
      </summary>
      {result.fatal && <p className="text-bad"><strong>File rejected:</strong> {result.fatal}</p>}
      {result.ignoredColumns.length > 0 && (
        <p className="muted">Ignored columns (not mapped to a known field): {result.ignoredColumns.join(', ')}</p>
      )}
      {byCode.size > 0 && (
        <table className="issue-table">
          <caption className="visually-hidden">Issues by reason</caption>
          <thead>
            <tr><th scope="col">Reason</th><th scope="col">Type</th><th scope="col">Rows</th><th scope="col">Example</th></tr>
          </thead>
          <tbody>
            {[...byCode.entries()].map(([code, e]) => (
              <tr key={code}>
                <td><code>{code}</code></td>
                <td>{e.severity === 'error' ? 'Dropped' : 'Kept (warning)'}</td>
                <td>{e.count}</td>
                <td>{e.example}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {result.issues.length > 0 && (
        <>
          <p className="issue-head"><strong>Row details {result.issues.length > MAX_LISTED && `(first ${MAX_LISTED} of ${result.issues.length})`}</strong></p>
          <p className="muted small">{isJson ? 'Row = position in the JSON array (1 = first).' : 'Row = line number in the file (line 1 is the header).'}</p>
          <ul className="issue-list">
            {result.issues.slice(0, MAX_LISTED).map((i, k) => (
              <li key={k} className={i.severity === 'error' ? 'text-bad' : undefined}>
                <span className="issue-line">Row {i.line}</span> {i.severity === 'error' ? 'dropped' : 'warning'}
                {i.variant ? ` (${i.variant})` : ''}: {i.message}
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
