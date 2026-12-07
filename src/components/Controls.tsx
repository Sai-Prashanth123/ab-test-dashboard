import { METRICS } from '../lib/metrics';

interface Props {
  selected: Set<string>;
  onToggleMetric: (id: string) => void;
  onAllMetrics: (all: boolean) => void;
  variants: string[];
  baseline: string;
  onBaseline: (v: string) => void;
  dates: string[];
  from: string | null;
  to: string | null;
  onRange: (from: string | null, to: string | null) => void;
}

export default function Controls(p: Props) {
  const hasDates = p.dates.length > 0;
  const minDate = p.dates[0];
  const maxDate = p.dates[p.dates.length - 1];
  return (
    <section className="controls" aria-label="Dashboard controls">
      <div className="control">
        <label htmlFor="baseline">Baseline variant</label>
        <select id="baseline" value={p.baseline} onChange={(e) => p.onBaseline(e.target.value)} disabled={p.variants.length < 2}>
          {p.variants.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
      </div>

      {hasDates && (
        <div className="control control-dates">
          <span className="control-label" id="range-label">Date range (inclusive)</span>
          <div className="date-row" role="group" aria-labelledby="range-label">
            <label className="visually-hidden" htmlFor="from">From</label>
            <input
              id="from" type="date" min={minDate} max={maxDate} value={p.from ?? ''}
              onChange={(e) => {
                const f = e.target.value || null;
                p.onRange(f, f && p.to && f > p.to ? f : p.to);
              }}
            />
            <span aria-hidden="true">→</span>
            <label className="visually-hidden" htmlFor="to">To</label>
            <input
              id="to" type="date" min={minDate} max={maxDate} value={p.to ?? ''}
              onChange={(e) => {
                const t = e.target.value || null;
                p.onRange(t && p.from && t < p.from ? t : p.from, t);
              }}
            />
            <button type="button" className="btn btn-link" onClick={() => p.onRange(minDate ?? null, maxDate ?? null)}>
              All dates
            </button>
          </div>
        </div>
      )}

      <fieldset className="control control-metrics">
        <legend>Metrics shown</legend>
        <div className="metric-checks">
          {METRICS.map((m) => (
            <label key={m.id} title={m.description} className="check">
              <input type="checkbox" checked={p.selected.has(m.id)} onChange={() => p.onToggleMetric(m.id)} />
              {m.label}
            </label>
          ))}
        </div>
        <div className="metric-bulk">
          <button type="button" className="btn btn-link" onClick={() => p.onAllMetrics(true)}>All</button>
          <button type="button" className="btn btn-link" onClick={() => p.onAllMetrics(false)}>None</button>
        </div>
      </fieldset>
    </section>
  );
}
