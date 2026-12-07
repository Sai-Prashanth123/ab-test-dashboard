import { useCallback, useEffect, useState } from 'react';
import { DATA_SOURCE } from './config';
import { parseAsync } from './lib/parseAsync';
import type { LoadResult } from './lib/types';
import Dashboard from './components/Dashboard';
import EmptyState from './components/EmptyState';

/**
 * Data file to load: ?file=samples/x.csv (relative path inside ./data/ only),
 * otherwise the configured default.
 */
function pickFile(): string {
  const requested = new URLSearchParams(window.location.search).get('file');
  if (requested && /^[\w-]+(\/[\w-]+)*\.(csv|json)$/i.test(requested)) return requested;
  return DATA_SOURCE.file;
}

export interface Dataset {
  result: LoadResult;
  isDemo: boolean;
}

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Dataset };

export default function App() {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const file = pickFile();
    const url = `${import.meta.env.BASE_URL}${file}`;
    fetch(url)
      .then(async (res) => {
        const type = res.headers.get('content-type') ?? '';
        // SPA hosts may answer a missing file with index.html; treat that as missing too.
        if (!res.ok || type.includes('text/html'))
          throw new Error(`Could not load data file "${file}" (${res.ok ? 'not found' : `HTTP ${res.status}`}).`);
        const text = await res.text();
        if (cancelled) return;
        const isDemo = DATA_SOURCE.isDemo && file === DATA_SOURCE.file;
        const result = await parseAsync(text, file);
        if (!cancelled) setState({ status: 'ready', data: { result, isDemo } });
      })
      .catch((e: unknown) => {
        if (!cancelled) setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onFile = useCallback(async (file: File) => {
    setState({ status: 'loading' });
    const text = await file.text();
    const result = await parseAsync(text, file.name);
    setState({ status: 'ready', data: { result, isDemo: false } });
  }, []);

  if (state.status === 'loading')
    return (
      <main className="page">
        <p className="loading" role="status">Loading data…</p>
      </main>
    );
  if (state.status === 'error')
    return <EmptyState title="Data file missing" message={state.message} onFile={onFile} />;
  return <Dashboard data={state.data} onFile={onFile} />;
}
