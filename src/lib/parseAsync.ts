import { loadText } from './loadData';
import type { LoadResult } from './types';

let worker: Worker | null = null;
let nextId = 0;

/**
 * Parse + validate in a Web Worker (falls back to the main thread if workers
 * are unavailable). Records a performance measure "ab:parse" for reporting.
 */
export function parseAsync(text: string, fileName: string): Promise<LoadResult> {
  const start = performance.now();
  const done = (r: LoadResult) => {
    performance.measure('ab:parse', { start, end: performance.now(), detail: { rows: r.totalRows } });
    return r;
  };
  if (typeof Worker === 'undefined') return Promise.resolve(done(loadText(text, fileName)));
  worker ??= new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' });
  const id = ++nextId;
  const w = worker;
  return new Promise((resolve) => {
    const onMessage = (e: MessageEvent<{ id: number; result: LoadResult }>) => {
      if (e.data.id !== id) return;
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
      resolve(done(e.data.result));
    };
    const onError = () => {
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
      worker = null;
      resolve(done(loadText(text, fileName))); // fallback: still correct, just on the main thread
    };
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    w.postMessage({ id, text, fileName });
  });
}
