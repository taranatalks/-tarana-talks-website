/** Writes supabase/seed.sql from src/content/seed.json, to load the starter catalogue. */
import { readFile, writeFile } from 'node:fs/promises'
import { collections } from '../src/content/model.js'
import { toRow } from '../src/content/repositories/rows.js'

const seed = JSON.parse(await readFile(new URL('../src/content/seed.json', import.meta.url)))
const quote = (s) => `'${String(s).replace(/'/g, "''")}'`
const value = (v) =>
  v === null ? 'null'
    : Array.isArray(v) ? `array[${v.map(quote).join(', ')}]::text[]`
      : typeof v === 'object' ? `${quote(JSON.stringify(v))}::jsonb`
        : typeof v === 'string' ? quote(v) : String(v)

const order = ['media', 'categories', 'instructors', 'ebooks', 'courses', 'liveClasses', 'batches', 'pages']
let sql = '-- Starter catalogue. Made by `npm run seed:sql`. Run after schema.sql.\n'
for (const name of order) {
  for (const record of seed[name]) {
    const row = { ...toRow(name, record), created_at: record.createdAt }
    sql += `insert into public.${collections[name].table} (${Object.keys(row).join(', ')}) values (${Object.values(row).map(value).join(', ')}) on conflict do nothing;\n`
  }
}
await writeFile(new URL('../supabase/seed.sql', import.meta.url), sql)
console.log('Wrote supabase/seed.sql')
