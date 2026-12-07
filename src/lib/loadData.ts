import type { DataRow, LoadResult, NumericField, OptionalField, VariantTotals } from './types';

/**
 * Column mapping. The ONLY place that knows how source column names map to
 * canonical fields. Header matching is case-insensitive and ignores spaces,
 * dashes and underscores ("Add To Carts" == "add_to_carts").
 */
export const COLUMN_MAP: Record<string, string[]> = {
  variant: ['variant', 'variation', 'group', 'arm', 'bucket'],
  date: ['date', 'day'],
  visitors: ['visitors', 'users', 'unique_visitors', 'sessions'],
  add_to_carts: ['add_to_carts', 'add_to_cart', 'atc', 'carts'],
  checkouts: ['checkouts', 'checkout', 'initiated_checkouts'],
  orders: ['orders', 'purchases', 'conversions', 'transactions'],
  revenue: ['revenue', 'gross_revenue', 'sales'],
  refunds: ['refunds', 'refunded_orders', 'refund_count'],
  refund_amount: ['refund_amount', 'refunded_amount', 'refund_value'],
  rebills: ['rebills', 'rebill_count'],
};

export const REQUIRED_FIELDS = ['variant', 'visitors', 'orders', 'revenue'] as const;
const OPTIONAL_NUMERIC: NumericField[] = ['add_to_carts', 'checkouts', 'refunds', 'refund_amount', 'rebills'];
/** Count fields must be whole numbers. Money fields may have decimals. */
const INTEGER_FIELDS = new Set<NumericField>(['visitors', 'orders', 'add_to_carts', 'checkouts', 'refunds', 'rebills']);

const canon = (s: string) => s.trim().toLowerCase().replace(/[\s\-_]+/g, '');

/** Trim, lowercase and collapse inner whitespace: " Control " -> "control". */
export function normalizeVariant(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Map file headers to canonical fields. */
export function mapHeaders(headers: string[]): { mapping: Map<string, number>; ignored: string[] } {
  const lookup = new Map<string, string>();
  for (const [field, aliases] of Object.entries(COLUMN_MAP)) for (const a of aliases) lookup.set(canon(a), field);
  const mapping = new Map<string, number>();
  const ignored: string[] = [];
  headers.forEach((h, i) => {
    const field = lookup.get(canon(h));
    if (field && !mapping.has(field)) mapping.set(field, i);
    else if (h.trim() !== '') ignored.push(h.trim());
  });
  return { mapping, ignored };
}

/**
 * RFC-4180-style CSV parser: quoted fields, escaped quotes (""), commas and
 * newlines inside quotes, CRLF or LF line endings. Returns rows with the
 * 1-based line number each row started on.
 */
export function parseCsv(text: string): { cells: string[]; line: number }[] {
  const out: { cells: string[]; line: number }[] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let rowStart = 1;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // strip BOM
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else {
        if (ch === '\n') line++;
        field += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      out.push({ cells: row, line: rowStart });
      row = [];
      field = '';
      line++;
      rowStart = line;
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    out.push({ cells: row, line: rowStart });
  }
  // Fully blank lines are not data rows.
  return out.filter((r) => !(r.cells.length === 1 && r.cells[0]!.trim() === ''));
}

const NUMBER_RE = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;
const PLAIN_RE = /^-?\d+(\.\d+)?$/;

/** Parse a numeric cell. Accepts "1234", "1,234.50", "-5". Rejects "", "abc", "1e5", "$5". */
export function parseNumber(raw: string): number | null {
  if (PLAIN_RE.test(raw)) return Number(raw); // fast path: the common case
  const s = raw.trim();
  if (!NUMBER_RE.test(s)) return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Validate an ISO calendar date (YYYY-MM-DD) and reject impossible dates like 2026-02-30. */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return s;
}

type Cell = string | number | null | undefined;

const cellText = (v: Cell): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v));

/**
 * Validate records (already split into header-indexed cells) into DataRows.
 * Never silently drops a row: every dropped row gets at least one error issue.
 */
function validateRecords(
  fileName: string,
  headers: string[],
  records: { cells: Cell[]; line: number }[],
): LoadResult {
  const { mapping, ignored } = mapHeaders(headers);
  const base: LoadResult = {
    fileName,
    totalRows: records.length,
    rows: [],
    issues: [],
    droppedRows: 0,
    presentFields: new Set(),
    ignoredColumns: ignored,
    fatal: null,
  };
  const missing = REQUIRED_FIELDS.filter((f) => !mapping.has(f));
  if (missing.length > 0) {
    base.fatal = `Missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Found columns: ${
      headers.map((h) => h.trim()).filter(Boolean).join(', ') || '(none)'
    }.`;
    base.droppedRows = records.length;
    return base;
  }
  for (const f of ['date', ...OPTIONAL_NUMERIC] as OptionalField[]) if (mapping.has(f)) base.presentFields.add(f);

  const seen = new Map<string, number>();
  const dateCache = new Map<string, string | null>();
  const headerCount = headers.length;
  // Resolve column indices once (not per row). -1 = column absent.
  const col = (f: string) => mapping.get(f) ?? -1;
  const variantIdx = col('variant');
  const dateIdx = col('date');
  const numericCols: { field: NumericField; idx: number; required: boolean; integer: boolean }[] = [
    ...(['visitors', 'orders', 'revenue'] as NumericField[]).map((f) => ({ field: f, idx: col(f), required: true, integer: INTEGER_FIELDS.has(f) })),
    ...OPTIONAL_NUMERIC.map((f) => ({ field: f, idx: col(f), required: false, integer: INTEGER_FIELDS.has(f) })),
  ];
  const issues = base.issues;

  for (let r = 0; r < records.length; r++) {
    const { cells, line } = records[r]!;
    const variant = normalizeVariant(cellText(cells[variantIdx]));
    const v = variant || undefined;
    const before = issues.length;
    let errorCount = 0;
    const err = (code: string, message: string) => {
      errorCount++;
      issues.push({ line, severity: 'error', code, message, variant: v });
    };
    const warn = (code: string, message: string) => issues.push({ line, severity: 'warning', code, message, variant: v });

    if (cells.length !== headerCount && cells.length > 0)
      warn('column_count', `Row has ${cells.length} cells but the header has ${headerCount}.`);
    if (!variant) err('missing_variant', 'Variant name is empty.');

    let date: string | null = null;
    if (dateIdx >= 0) {
      const raw = cellText(cells[dateIdx]).trim();
      if (raw === '') err('missing_value', 'Date is empty.');
      else {
        let parsed = dateCache.get(raw);
        if (parsed === undefined) dateCache.set(raw, (parsed = parseDate(raw)));
        if (parsed === null) err('bad_date', `Date "${raw}" is not a valid YYYY-MM-DD date.`);
        date = parsed;
      }
    }

    const nums = { visitors: 0, orders: 0, revenue: 0, add_to_carts: 0, checkouts: 0, refunds: 0, refund_amount: 0, rebills: 0 };
    const ok: Record<NumericField, boolean> = { visitors: false, orders: false, revenue: false, add_to_carts: false, checkouts: false, refunds: false, refund_amount: false, rebills: false };
    for (const c of numericCols) {
      if (c.idx < 0) {
        ok[c.field] = true; // column absent: value 0 here, totals report null (see aggregate)
        continue;
      }
      const raw = cellText(cells[c.idx]);
      if (raw.trim() === '') {
        if (c.required) err('missing_value', `${c.field} is empty.`);
        else {
          ok[c.field] = true;
          warn('empty_optional', `${c.field} is empty; counted as 0.`);
        }
        continue;
      }
      const n = parseNumber(raw);
      if (n === null) err('non_numeric', `${c.field} "${raw.trim()}" is not a number.`);
      else if (n < 0) err('negative', `${c.field} is negative (${n}).`);
      else if (c.integer && !Number.isInteger(n)) err('non_integer', `${c.field} must be a whole number (got ${n}).`);
      else {
        nums[c.field] = n;
        ok[c.field] = true;
      }
    }

    if (ok.visitors && ok.orders && nums.orders > nums.visitors)
      err('orders_gt_visitors', `orders (${nums.orders}) is greater than visitors (${nums.visitors}).`);
    if (ok.orders && ok.refunds && nums.refunds > nums.orders)
      err('refunds_gt_orders', `refunds (${nums.refunds}) is greater than orders (${nums.orders}).`);
    if (ok.revenue && ok.refund_amount && nums.refund_amount > nums.revenue)
      warn('refund_amount_gt_revenue', `refund_amount (${nums.refund_amount}) is greater than revenue (${nums.revenue}).`);
    if (ok.orders && ok.revenue && nums.orders === 0 && nums.revenue > 0)
      warn('revenue_without_orders', `revenue is ${nums.revenue} but orders is 0.`);

    if (errorCount === 0) {
      const key = date === null ? variant : `${variant}|${date}`;
      const prev = seen.get(key);
      if (prev !== undefined)
        warn('duplicate', `Duplicate ${date ? 'variant + date' : 'variant'} (also on line ${prev}); values are summed.`);
      else seen.set(key, line);
    }

    if (errorCount > 0) {
      // Errors first, then warnings, for this row.
      const rowIssues = issues.splice(before);
      issues.push(...rowIssues.filter((i) => i.severity === 'error'), ...rowIssues.filter((i) => i.severity === 'warning'));
      base.droppedRows++;
      continue;
    }
    base.rows.push({ line, variant, date, ...nums });
  }
  return base;
}

export function loadCsv(text: string, fileName: string): LoadResult {
  const parsed = parseCsv(text);
  if (parsed.length === 0) return emptyResult(fileName, 'The file is empty.');
  const [header, ...rest] = parsed;
  return validateRecords(fileName, header!.cells, rest);
}

/**
 * JSON: either an array of row objects or { rows: [...] } / { data: [...] }.
 * "Line" numbers for JSON are 1-based array positions (row 1 = first object).
 */
export function loadJson(text: string, fileName: string): LoadResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return emptyResult(fileName, `The file is not valid JSON: ${(e as Error).message}`);
  }
  const arr = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((data as Record<string, unknown>).rows ?? (data as Record<string, unknown>).data)
      : undefined;
  if (!Array.isArray(arr)) return emptyResult(fileName, 'JSON must be an array of rows, or an object with a "rows" array.');
  if (arr.length === 0) return emptyResult(fileName, 'The file has no rows.');
  const headers: string[] = [];
  const index = new Map<string, number>();
  for (const obj of arr)
    if (obj && typeof obj === 'object')
      for (const k of Object.keys(obj)) if (!index.has(k)) index.set(k, headers.push(k) - 1);
  const records = arr.map((obj, i) => {
    const cells: Cell[] = headers.map(() => null);
    if (obj && typeof obj === 'object')
      for (const [k, v] of Object.entries(obj as Record<string, unknown>))
        cells[index.get(k)!] = typeof v === 'number' || typeof v === 'string' ? v : v === null ? null : JSON.stringify(v);
    return { cells, line: i + 1 };
  });
  return validateRecords(fileName, headers, records);
}

/** Pick a parser by file extension (falls back to sniffing the first character). */
export function loadText(text: string, fileName: string): LoadResult {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) return loadJson(text, fileName);
  if (lower.endsWith('.csv')) return loadCsv(text, fileName);
  const first = text.trimStart()[0];
  return first === '[' || first === '{' ? loadJson(text, fileName) : loadCsv(text, fileName);
}

function emptyResult(fileName: string, fatal: string): LoadResult {
  return { fileName, totalRows: 0, rows: [], issues: [], droppedRows: 0, presentFields: new Set(), ignoredColumns: [], fatal };
}

/** Variants in display order: "control" first if present, then order of first appearance. */
export function variantOrder(rows: DataRow[]): string[] {
  const order: string[] = [];
  const seen = new Set<string>();
  for (const r of rows)
    if (!seen.has(r.variant)) {
      seen.add(r.variant);
      order.push(r.variant);
    }
  const ci = order.indexOf('control');
  if (ci > 0) order.unshift(...order.splice(ci, 1));
  return order;
}

/** Sorted unique dates (ISO strings sort chronologically). */
export function dateRange(rows: DataRow[]): string[] {
  return [...new Set(rows.map((r) => r.date).filter((d): d is string => d !== null))].sort();
}

/**
 * Sum rows per variant within an inclusive date range [from, to].
 * Metrics are computed from these SUMS, never from averaged daily ratios.
 */
export function aggregate(
  rows: DataRow[],
  presentFields: Set<OptionalField>,
  range?: { from?: string | null; to?: string | null },
  variants: string[] = variantOrder(rows),
): VariantTotals[] {
  const from = range?.from ?? null;
  const to = range?.to ?? null;
  const totals = new Map<string, VariantTotals>();
  for (const v of variants)
    totals.set(v, { variant: v, rows: 0, visitors: 0, orders: 0, revenue: 0, add_to_carts: 0, checkouts: 0, refunds: 0, refund_amount: 0, rebills: 0 });
  for (const r of rows) {
    // Inclusive on both ends. ISO YYYY-MM-DD strings compare correctly as strings.
    if (r.date !== null && ((from !== null && r.date < from) || (to !== null && r.date > to))) continue;
    const t = totals.get(r.variant);
    if (!t) continue;
    t.rows++;
    t.visitors += r.visitors;
    t.orders += r.orders;
    t.revenue += r.revenue;
    t.add_to_carts! += r.add_to_carts;
    t.checkouts! += r.checkouts;
    t.refunds! += r.refunds;
    t.refund_amount! += r.refund_amount;
    t.rebills! += r.rebills;
  }
  const result = [...totals.values()];
  for (const t of result)
    for (const f of OPTIONAL_NUMERIC) if (!presentFields.has(f as OptionalField)) (t as unknown as Record<string, number | null>)[f] = null;
  return result;
}

/** Per-day sums per variant (for the trend chart). */
export function dailyTotals(rows: DataRow[]): Map<string, Map<string, { visitors: number; orders: number }>> {
  const out = new Map<string, Map<string, { visitors: number; orders: number }>>();
  for (const r of rows) {
    if (r.date === null) continue;
    let byDate = out.get(r.variant);
    if (!byDate) out.set(r.variant, (byDate = new Map()));
    const d = byDate.get(r.date) ?? { visitors: 0, orders: 0 };
    d.visitors += r.visitors;
    d.orders += r.orders;
    byDate.set(r.date, d);
  }
  return out;
}
