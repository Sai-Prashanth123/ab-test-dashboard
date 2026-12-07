import { useCallback, useMemo, useState } from 'react';
import type { Dataset } from '../App';
import { aggregate, dailyTotals, dateRange, variantOrder } from '../lib/loadData';
import { METRICS } from '../lib/metrics';
import { computeTable } from '../lib/table';
import Controls from './Controls';
import EmptyState from './EmptyState';
import Header from './Header';
import SummaryCards from './SummaryCards';
import TrendChart from './TrendChart';
import ValidationSummary from './ValidationSummary';
import VariantTable from './VariantTable';

interface Props {
  data: Dataset;
  onFile: (f: File) => void;
}

export default function Dashboard({ data, onFile }: Props) {
  const { result } = data;
  // Derived once per dataset (parse + validate already happened once in App).
  const variants = useMemo(() => variantOrder(result.rows), [result]);
  const dates = useMemo(() => dateRange(result.rows), [result]);

  // Key the stateful view by file so a new upload resets controls.
  if (result.fatal || result.rows.length === 0) {
    return (
      <EmptyState
        title={result.fatal ? 'Could not read this file' : 'No valid rows'}
        message={result.fatal ?? `All ${result.totalRows} rows in ${result.fileName} failed validation. See the details below.`}
        onFile={onFile}
      >
        <ValidationSummary result={result} open />
      </EmptyState>
    );
  }
  return <DashboardView key={result.fileName + result.totalRows} data={data} onFile={onFile} variants={variants} dates={dates} />;
}

function DashboardView({ data, onFile, variants, dates }: Props & { variants: string[]; dates: string[] }) {
  const { result, isDemo } = data;
  const [selected, setSelected] = useState<Set<string>>(() => new Set(METRICS.map((m) => m.id)));
  const [baseline, setBaseline] = useState(variants[0]!);
  const [from, setFrom] = useState<string | null>(dates[0] ?? null);
  const [to, setTo] = useState<string | null>(dates[dates.length - 1] ?? null);

  const daily = useMemo(() => dailyTotals(result.rows), [result]);
  const totals = useMemo(
    () => aggregate(result.rows, result.presentFields, { from, to }, variants),
    [result, from, to, variants],
  );
  const fullTable = useMemo(() => computeTable(totals, baseline, METRICS), [totals, baseline]);
  const shownTable = useMemo(
    () => ({ ...fullTable, rows: fullTable.rows.filter((r) => selected.has(r.metric.id)) }),
    [fullTable, selected],
  );
  const shownDates = useMemo(() => dates.filter((d) => (!from || d >= from) && (!to || d <= to)), [dates, from, to]);
  const emptyRange = totals.every((t) => t.rows === 0);

  const toggle = useCallback((id: string) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  return (
    <main className="page">
      <Header fileName={result.fileName} isDemo={isDemo} dates={dates} onFile={onFile} />
      <ValidationSummary result={result} />
      <Controls
        selected={selected}
        onToggleMetric={toggle}
        onAllMetrics={(all) => setSelected(new Set(all ? METRICS.map((m) => m.id) : []))}
        variants={variants}
        baseline={baseline}
        onBaseline={setBaseline}
        dates={dates}
        from={from}
        to={to}
        onRange={(f, t) => {
          setFrom(f);
          setTo(t);
        }}
      />
      {variants.length < 2 && (
        <p className="notice" role="status">
          Only one variant (<strong>{variants[0]}</strong>) is in this data, so there is nothing to compare: lift and significance are not shown.
        </p>
      )}
      {emptyRange ? (
        <p className="notice" role="status">No rows fall inside the selected date range.</p>
      ) : (
        <>
          <SummaryCards table={fullTable} />
          <section className="panel" aria-labelledby="table-title">
            <h2 id="table-title">Side-by-side comparison</h2>
            <VariantTable table={shownTable} />
          </section>
          <TrendChart variants={fullTable.columns.map((c) => c.variant)} dates={shownDates} daily={daily} />
        </>
      )}
      <footer className="footer">
        All ratios are computed from summed totals per variant, never by averaging daily ratios.
        Significance is shown only for conversion rate (two-sided pooled z-test, α = 0.05).
      </footer>
    </main>
  );
}
