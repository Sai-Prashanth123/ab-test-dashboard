import { describe, expect, it } from 'vitest';
import { aggregate, loadCsv, loadJson, loadText, normalizeVariant, parseCsv, parseDate, parseNumber } from '../src/lib/loadData';

const HEADER = 'date,variant,visitors,orders,revenue,refunds,refund_amount';

describe('CSV parsing', () => {
  it('quoted fields, escaped quotes, CRLF', () => {
    const rows = parseCsv('a,b\r\n"x, y","say ""hi"""\r\n');
    expect(rows).toEqual([
      { cells: ['a', 'b'], line: 1 },
      { cells: ['x, y', 'say "hi"'], line: 2 },
    ]);
  });
  it('skips blank lines but keeps true line numbers', () => {
    const rows = parseCsv('a\n\n1\n');
    expect(rows).toEqual([{ cells: ['a'], line: 1 }, { cells: ['1'], line: 3 }]);
  });
  it('numbers and dates', () => {
    expect(parseNumber(' 1,234.50 ')).toBe(1234.5);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('1e5')).toBeNull();
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('2026-02-28')).toBe('2026-02-28');
  });
});

describe('normalisation', () => {
  it('"Control", "control " and " CONTROL" are the same variant', () => {
    expect(normalizeVariant(' Control ')).toBe('control');
    const r = loadCsv(`${HEADER}\n2026-01-01,Control,100,5,500,0,0\n2026-01-02,control ,100,5,500,0,0\n2026-01-03, CONTROL,100,5,500,0,0\n`, 'x.csv');
    const totals = aggregate(r.rows, r.presentFields);
    expect(totals).toHaveLength(1);
    expect(totals[0]!.visitors).toBe(300);
  });
  it('header aliases and case are mapped', () => {
    const r = loadCsv('Variant , Users,Purchases,Gross Revenue\nA,100,5,500\n', 'x.csv');
    expect(r.fatal).toBeNull();
    expect(r.rows[0]).toMatchObject({ variant: 'a', visitors: 100, orders: 5, revenue: 500 });
  });
});

describe('validation: never silently drop rows', () => {
  const csv = [
    HEADER,
    '2026-01-01,control,1000,50,4000,5,400', // line 2 ok
    '2026-01-01,variant_a,abc,50,4000,5,400', // line 3 non-numeric
    '2026-01-01,variant_a,1000,-1,4000,0,0', // line 4 negative
    '2026-01-01,variant_a,10,50,4000,5,400', // line 5 orders > visitors
    '2026-01-01,variant_a,1000,50,4000,60,400', // line 6 refunds > orders
    '2026-13-01,variant_a,1000,50,4000,5,400', // line 7 bad date
    '2026-01-01,,1000,50,4000,5,400', // line 8 missing variant
    '2026-01-02,variant_a,1000,50,,5,400', // line 9 missing required value
    '2026-01-02,variant_a,1000,50,4000,,', // line 10 ok, optional blanks -> warning
  ].join('\n');
  const r = loadCsv(csv, 'bad.csv');
  const errorCodes = (line: number) => r.issues.filter((i) => i.line === line && i.severity === 'error').map((i) => i.code);

  it('counts dropped rows', () => {
    expect(r.totalRows).toBe(9);
    expect(r.rows).toHaveLength(2);
    expect(r.droppedRows).toBe(7);
    expect(r.rows.length + r.droppedRows).toBe(r.totalRows);
  });
  it('reports which row and why', () => {
    expect(errorCodes(3)).toEqual(['non_numeric']);
    expect(errorCodes(4)).toEqual(['negative']);
    expect(errorCodes(5)).toEqual(['orders_gt_visitors']);
    expect(errorCodes(6)).toEqual(['refunds_gt_orders']);
    expect(errorCodes(7)).toEqual(['bad_date']);
    expect(errorCodes(8)).toEqual(['missing_variant']);
    expect(errorCodes(9)).toEqual(['missing_value']);
    expect(r.issues.filter((i) => i.line === 10).map((i) => i.code)).toEqual(['empty_optional', 'empty_optional']);
  });
  it('missing required column is fatal with a clear message', () => {
    const bad = loadCsv('variant,visitors\ncontrol,100\n', 'x.csv');
    expect(bad.fatal).toMatch(/Missing required columns: orders, revenue/);
    expect(bad.rows).toHaveLength(0);
  });
  it('duplicate variant+date is summed and flagged', () => {
    const dup = loadCsv(`${HEADER}\n2026-01-01,control,100,5,500,0,0\n2026-01-01,control,100,5,500,0,0\n`, 'x.csv');
    expect(dup.rows).toHaveLength(2);
    expect(dup.issues.map((i) => i.code)).toEqual(['duplicate']);
  });
  it('non-integer counts are rejected', () => {
    const r2 = loadCsv('variant,visitors,orders,revenue\ncontrol,100.5,5,500\n', 'x.csv');
    expect(r2.issues[0]!.code).toBe('non_integer');
  });
});

describe('JSON and empty files', () => {
  it('array of objects', () => {
    const r = loadJson(JSON.stringify([{ variant: 'control', visitors: 100, orders: 5, revenue: 500 }]), 'x.json');
    expect(r.fatal).toBeNull();
    expect(r.rows[0]).toMatchObject({ variant: 'control', visitors: 100, line: 1 });
  });
  it('{ rows: [...] } wrapper', () => {
    const r = loadText(JSON.stringify({ rows: [{ variant: 'b', visitors: 10, orders: 1, revenue: 5 }] }), 'x.json');
    expect(r.rows).toHaveLength(1);
  });
  it('invalid JSON / empty file give a fatal message', () => {
    expect(loadJson('{oops', 'x.json').fatal).toMatch(/not valid JSON/);
    expect(loadCsv('', 'x.csv').fatal).toBe('The file is empty.');
  });
});
