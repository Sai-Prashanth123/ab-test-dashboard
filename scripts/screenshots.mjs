/**
 * Captures full-page screenshots of the running app for the README.
 * Uses headless Chrome over the DevTools protocol (no extra dependencies).
 * Usage: node scripts/screenshots.mjs [baseUrl]   (default http://localhost:4173)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:4173';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const shots = [
  { name: '01-dashboard-desktop', path: '/', width: 1280 },
  { name: '02-baseline-and-date-filter', path: '/', width: 1280, script: `
      const set = (el, v) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event('input', {bubbles:true})); el.dispatchEvent(new Event('change', {bubbles:true})); };
      set(document.getElementById('baseline'), 'variant_b');
      set(document.getElementById('from'), '2026-11-07');
      set(document.getElementById('to'), '2026-11-07');` },
  { name: '03-metric-picker', path: '/', width: 1280, script: `
      [...document.querySelectorAll('.check input')].slice(0, 2).concat([...document.querySelectorAll('.check input')].slice(3, 5)).forEach(c => c.click());` },
  { name: '04-validation-malformed-rows', path: '/?file=samples/malformed.csv', width: 1280 },
  { name: '05-single-variant', path: '/?file=samples/single-variant.csv', width: 1280 },
  { name: '06-missing-required-columns', path: '/?file=samples/missing-columns.csv', width: 1280 },
  { name: '07-missing-file', path: '/?file=does-not-exist.csv', width: 1280 },
  { name: '08-no-dates-and-zero-visitors', path: '/?file=samples/no-dates.json', width: 1280 },
  { name: '09-mobile', path: '/', width: 390, mobile: true },
];

const port = 9333;
const profile = mkdtempSync(join(tmpdir(), 'ab-shots-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
  } catch { /* not up yet */ }
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = ++id;
  pending.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
  ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

await send('Page.enable');
for (const s of shots) {
  await send('Emulation.setDeviceMetricsOverride', { width: s.width, height: 900, deviceScaleFactor: s.mobile ? 2 : 1, mobile: false });
  await send('Page.navigate', { url: BASE + s.path });
  for (let i = 0; i < 50; i++) {
    await sleep(150);
    if (await evaluate(`document.readyState === 'complete' && !document.querySelector('.loading')`)) break;
  }
  if (s.script) { await evaluate(`(() => { ${s.script} })()`); await sleep(300); }
  await sleep(300);
  const height = await evaluate("Math.ceil(document.querySelector('main').getBoundingClientRect().bottom + window.scrollY + 8)");
  await send('Emulation.setDeviceMetricsOverride', { width: s.width, height, deviceScaleFactor: s.mobile ? 2 : 1, mobile: false });
  await sleep(200);
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(join(OUT, `${s.name}.png`), Buffer.from(data, 'base64'));
  console.log(`saved ${OUT}/${s.name}.png (${s.width}x${height})`);
}
ws.close();
chrome.kill();
