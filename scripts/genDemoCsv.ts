import { writeFileSync } from 'node:fs';
import { generateDemoRows, toCsv } from '../src/lib/demoData';

const rows = generateDemoRows();
writeFileSync('data/demo-data.csv', toCsv(rows));
console.log(`Wrote data/demo-data.csv (${rows.length} rows)`);
