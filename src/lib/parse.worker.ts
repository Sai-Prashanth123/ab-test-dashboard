/// <reference lib="webworker" />
import { loadText } from './loadData';

/** Parses + validates off the main thread so big files never freeze the UI. */
self.onmessage = (e: MessageEvent<{ id: number; text: string; fileName: string }>) => {
  const { id, text, fileName } = e.data;
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, result: loadText(text, fileName) });
};
