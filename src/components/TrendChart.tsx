import { useState } from 'react';
import { formatValue } from '../lib/format';
import { safeDiv } from '../lib/metrics';

interface Props {
  variants: string[];
  dates: string[];
  daily: Map<string, Map<string, { visitors: number; orders: number }>>;
}

const W = 720;
const H = 260;
const PAD = { l: 52, r: 16, t: 16, b: 34 };
const COLORS = ['#3b4a5e', '#1f6fd1', '#c2410c', '#0f8a5f', '#7c3aed', '#b4235a', '#6b7280', '#a16207'];
const DASHES = ['', '6 4', '2 3', '10 3 2 3', '1 0', '6 4', '2 3', '10 3 2 3'];
/** Above this many days, point markers are dropped (lines only) to keep the SVG light. */
const MAX_MARKERS = 120;
/** Max rows rendered in the chart's data table. */
const MAX_TABLE_ROWS = 400;
/** Above this many days, days are grouped into equal buckets (sums, then ratio). */
const MAX_POINTS = 180;

/** Daily conversion rate per variant. Days with 0 visitors are gaps, not 0%. */
export default function TrendChart({ variants, dates: allDates, daily }: Props) {
  const [showData, setShowData] = useState(false);
  if (allDates.length < 2) return null;
  const bucket = Math.ceil(allDates.length / MAX_POINTS);
  // Bucket labels are the first day of each bucket.
  const dates = allDates.filter((_, i) => i % bucket === 0);
  const series = variants.map((v) =>
    dates.map((_, bi) => {
      let orders = 0;
      let visitors = 0;
      for (const d of allDates.slice(bi * bucket, (bi + 1) * bucket)) {
        const t = daily.get(v)?.get(d);
        if (t) {
          orders += t.orders;
          visitors += t.visitors;
        }
      }
      return safeDiv(orders, visitors); // sum first, then divide
    }),
  );
  const max = Math.max(0.001, ...series.flat().filter((x): x is number => x !== null));
  const yMax = Math.ceil((max * 1.1) * 200) / 200; // round up to 0.5%
  const x = (i: number) => PAD.l + (i * (W - PAD.l - PAD.r)) / (dates.length - 1);
  const y = (v: number) => PAD.t + (1 - v / yMax) * (H - PAD.t - PAD.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yMax);
  const step = Math.ceil(dates.length / 7);

  const paths = series.map((vals) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  });

  return (
    <section className="panel" aria-labelledby="trend-title">
      <h2 id="trend-title">Conversion rate by day</h2>
      {bucket > 1 && <p className="muted small">{allDates.length.toLocaleString('en-US')} days: grouped into {bucket}-day buckets (orders and visitors summed per bucket).</p>}
      <ul className="legend">
        {variants.map((v, i) => (
          <li key={v}>
            <svg width="28" height="10" aria-hidden="true">
              <line x1="0" y1="5" x2="28" y2="5" stroke={COLORS[i % COLORS.length]} strokeWidth="2.5" strokeDasharray={DASHES[i % DASHES.length]} />
            </svg>
            {v}
          </li>
        ))}
      </ul>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img"
        aria-label={`Line chart of daily conversion rate for ${variants.join(', ')} from ${dates[0]} to ${dates[dates.length - 1]}. Data table below.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" className="axis">{formatValue(t, 'percent')}</text>
          </g>
        ))}
        {dates.map((d, i) =>
          i % step === 0 || i === dates.length - 1 ? (
            <text key={d} x={x(i)} y={H - 10} textAnchor="middle" className="axis">{d.slice(5)}</text>
          ) : null,
        )}
        {paths.map((d, i) => (
          <path key={variants[i]} d={d} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="2.25"
            strokeDasharray={DASHES[i % DASHES.length]} strokeLinejoin="round" />
        ))}
        {dates.length <= MAX_MARKERS && series.map((vals, si) =>
          vals.map((v, i) => v !== null && (
            <circle key={`${si}-${i}`} cx={x(i)} cy={y(v)} r="2.5" fill={COLORS[si % COLORS.length]}>
              <title>{`${variants[si]} · ${dates[i]} · ${formatValue(v, 'percent')}`}</title>
            </circle>
          )),
        )}
      </svg>
      <details className="chart-data" onToggle={(e) => setShowData(e.currentTarget.open)}>
        <summary>Show chart data</summary>
        {showData && (<div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th scope="col">{bucket > 1 ? `${bucket}-day bucket from` : 'Date'}</th>{variants.map((v) => <th scope="col" key={v}>{v}</th>)}</tr>
            </thead>
            <tbody>
              {dates.slice(0, MAX_TABLE_ROWS).map((d, i) => (
                <tr key={d}>
                  <th scope="row">{d}</th>
                  {series.map((s, si) => <td key={variants[si]}>{formatValue(s[i], 'percent')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {dates.length > MAX_TABLE_ROWS && <p className="muted small">First {MAX_TABLE_ROWS} of {dates.length} days shown. Narrow the date range to see more.</p>}
        </div>)}
      </details>
    </section>
  );
}
