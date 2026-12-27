// NFR-03 check: seed N entries into a temp encrypted DB and time the main queries. Usage: npm run perf [-- 100000]
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDb } from '../src/main/db.ts'
import { MIGRATIONS } from '../src/army/schema.ts'
import { createEntry, searchEntries } from '../src/main/entries.ts'
import { dashboard, profile, timeline, addDays } from '../src/main/insight.ts'
import { linkEntry, listLinks } from '../src/main/links.ts'
import { reportData, reportHtml, excelBuffer } from '../src/main/reports.ts'
import { backup } from '../src/main/backup.ts'

const N = Number(process.argv[2] ?? 100_000), DAYS = 730, now = '2026-12-16'
const dir = mkdtempSync(join(tmpdir(), 'sangrah-perf-'))
const db = openDb(join(dir, 'sangrah.db'), 'ab'.repeat(32), MIGRATIONS)

// Fixed seed so runs compare.
let s = 42
// mulberry32: a plain LCG's low bits repeat, which skewed the spread.
const rnd = (n: number) => {
  s = (s + 0x6d2b79f5) | 0
  let x = Math.imul(s ^ (s >>> 15), 1 | s)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return (((x ^ (x >>> 14)) >>> 0) % n)
}
// A few common words and many rare ones, closer to real inputs than a tiny word list.
const COMMON = 'movement vehicles patrol seen towards ridge'.split(' ')
const RARE = Array.from({ length: 600 }, (_, i) => 'abcdefghijklmnopqrstuvwxyz'[i % 26] + 'kortanilemu'[i % 11] + 'drashpvn'[i % 8] + 'aeiou'[i % 5] + String.fromCharCode(97 + (i * 7) % 26) + 'ma')
const word = () => rnd(3) ? RARE[rnd(RARE.length)] : COMMON[rnd(COMMON.length)]
const count = (t: string) => (db.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n
const nForm = count('formation'), nLoc = count('location'), nArm = count('arm'), nCat = count('category'), nAppt = count('appointment')

let t = performance.now()
const ins = db.prepare(`INSERT INTO entry (sno, date, location_id, formation_id, arm_id, category_id, input, strength, priority, tags, source) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
const ap = db.prepare('INSERT OR IGNORE INTO entry_appointment VALUES (?, ?)')
db.transaction(() => {
  for (let i = 1; i <= N; i++) {
    const words = Array.from({ length: 6 + rnd(6) }, word).join(' ')
    ins.run('SGR' + String(i).padStart(4, '0'), addDays(now, -rnd(DAYS)), 1 + rnd(nLoc), 1 + rnd(nForm), 1 + rnd(nArm), 1 + rnd(nCat),
      `Seen ${words}`, rnd(200), rnd(10) ? null : 'High', rnd(4) ? null : RARE[rnd(40)], rnd(3) ? null : `SRC-${rnd(50)}`)
    if (rnd(2)) ap.run(i, 1 + rnd(nAppt))
  }
})()
const seedMs = performance.now() - t
console.error('seeded', seedMs.toFixed(0))

const rows: [string, number, string][] = []
const time = (name: string, fn: () => unknown, runs = 5) => {
  fn() // warm the page cache
  const ms: number[] = []
  let out: unknown
  for (let i = 0; i < runs; i++) { const a = performance.now(); out = fn(); ms.push(performance.now() - a) }
  ms.sort((x, y) => x - y)
  console.error(name, ms[Math.floor(runs / 2)].toFixed(1)) // progress
  rows.push([name, ms[Math.floor(runs / 2)], Array.isArray(out) ? `${out.length} rows` : ''])
}

const draft = { date: now, location_id: 2, formation_id: 3, arm_id: 1, category_id: 1, input: 'Seen convoy trucks near bridge', appointment_ids: [5] }
time('search: no filter (newest 500)', () => searchEntries(db, {}))
time('search: words "movement ridge"', () => searchEntries(db, { text: 'movement ridge' }))
time('search: formation tree (Northern Command)', () => searchEntries(db, { formation_id: 1 }))
time('search: location + date range (90 days)', () => searchEntries(db, { location_id: 2, from: addDays(now, -90), to: now }))
time('search: words + formation + dates', () => searchEntries(db, { text: 'patrol', formation_id: 2, from: addDays(now, -365), to: now }))
time('save entry (validate + duplicate check)', () => createEntry(db, draft, true), 3)
const last = (db.prepare('SELECT max(id) id FROM entry').get() as { id: number }).id
time('link rules for one saved entry', () => linkEntry(db, last))
// Give the review queue some volume: run the rules for the 200 newest entries.
t = performance.now()
for (const r of db.prepare('SELECT id FROM entry ORDER BY date DESC, id DESC LIMIT 200').all() as { id: number }[]) linkEntry(db, r.id)
rows.push(['link rules for 200 newest entries (total)', performance.now() - t, `${count('link')} link rows`])
time('links: review queue (200 pairs)', () => listLinks(db))
time('dashboard', () => dashboard(db, { now }))
time('profile: location', () => profile(db, 'location', 2))
time('profile: formation (Northern Command tree)', () => profile(db, 'formation', 1))
time('timeline: location', () => timeline(db, { location_id: 2 }))
const ro = { template: 'consolidated' as const, classification: 'SECRET', scope: 'Leh', from: addDays(now, -30), to: now, filter: { location_id: 1 }, file_no: '1/GS(Int)/26',
  header: { lines: ['HQ'] }, addressees: ['HQ'], parts: { summary: true, table: true, cats: true, timeline: true }, signatory: { name: 'X', rank: 'Maj', appt: 'GSO 2' } }
time('report: data + HTML (1 location, 30 days)', () => reportHtml(reportData(db, ro)))
time('report: Excel (same)', () => excelBuffer(reportData(db, ro)))
let k = 0 // each backup gets its own minute stamp
time('backup (VACUUM INTO)', () => backup(db, dir, join(dir, 'drive'), new Date(2026, 0, 1, 0, k++)), 1)

console.log(`\n${N.toLocaleString('en-IN')} entries seeded in ${(seedMs / 1000).toFixed(1)} s · Node ${process.version}\n`)
console.log('| Operation | Median ms | Result |\n|---|---:|---|')
for (const [n, ms, r] of rows) console.log(`| ${n} | ${ms.toFixed(1)} | ${r} |`)
db.close()
rmSync(dir, { recursive: true, force: true })
