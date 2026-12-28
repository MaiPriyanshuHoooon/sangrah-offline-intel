import type Database from 'better-sqlite3-multiple-ciphers'
import { audit } from './db.ts'
import { IN_FILES, withFileHits } from './attachments.ts'
import { validate, type Draft } from '../shared/validate.ts'

export type { Draft }

type DB = Database.Database


const LIST_TABLES = { formation: 'formation', arm: 'arm', category: 'category', appointment: 'appointment', location: 'location' } as const
export type ListKind = keyof typeof LIST_TABLES

export function getLists(db: DB) {
  return {
    formations: db.prepare('SELECT id, name, parent_id FROM formation ORDER BY id').all(),
    arms: db.prepare('SELECT id, name FROM arm ORDER BY name').all(),
    categories: db.prepare('SELECT id, name FROM category ORDER BY name').all(),
    appointments: db.prepare('SELECT id, name FROM appointment ORDER BY id').all(),
    locations: db.prepare('SELECT id, name, lat, lon, grid_ref FROM location ORDER BY name').all()
  }
}

export function addListItem(db: DB, kind: ListKind, item: { name: string; parent_id?: number; lat?: number; lon?: number; grid_ref?: string }) {
  const name = item.name?.trim()
  if (!name || !(kind in LIST_TABLES)) throw new Error('Enter a name.')
  const r = kind === 'formation'
    ? db.prepare('INSERT INTO formation (name, parent_id) VALUES (?, ?)').run(name, item.parent_id ?? null)
    : kind === 'location'
      ? db.prepare('INSERT INTO location (name, lat, lon, grid_ref) VALUES (?, ?, ?, ?)').run(name, item.lat ?? null, item.lon ?? null, item.grid_ref ?? null)
      : db.prepare(`INSERT INTO ${LIST_TABLES[kind]} (name) VALUES (?)`).run(name)
  audit(db, 'list_add', kind, Number(r.lastInsertRowid), { name })
  return Number(r.lastInsertRowid)
}

// Only unused items can go: entries keep their lists intact, so old records still read correctly.
export function removeListItem(db: DB, kind: ListKind, id: number) {
  if (!(kind in LIST_TABLES)) throw new Error('Unknown list.')
  const n = (sql: string) => (db.prepare(sql).get(id) as { n: number }).n
  const used = kind === 'appointment' ? n('SELECT count(*) n FROM entry_appointment WHERE appointment_id = ?') : n(`SELECT count(*) n FROM entry WHERE ${kind}_id = ?`)
  if (used) return { ok: false as const, error: `Used by ${used} entr${used > 1 ? 'ies' : 'y'}, so it can't be removed.` }
  if (kind === 'formation' && n('SELECT count(*) n FROM formation WHERE parent_id = ?')) return { ok: false as const, error: 'Remove its sub-formations first.' }
  const row = db.prepare(`SELECT name FROM ${LIST_TABLES[kind]} WHERE id = ?`).get(id) as { name: string } | undefined
  if (!row) return { ok: false as const, error: 'Already removed.' }
  db.prepare(`DELETE FROM ${LIST_TABLES[kind]} WHERE id = ?`).run(id)
  audit(db, 'list_remove', kind, id, { name: row.name })
  return { ok: true as const }
}

// S No = first three letters of the category + that code's own count: Narcotics → NAR-0001. Never reused: deleted entries still count.
export function nextSno(db: DB, categoryId?: number | null) {
  const name = categoryId ? (db.prepare('SELECT name FROM category WHERE id = ?').get(categoryId) as { name: string } | undefined)?.name : 'Draft'
  const code = (name ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X') // XXX: a name with no English letters
  // The range '-' to '.' covers every "NAR-…", and lets the unique index answer.
  const last = db.prepare('SELECT max(CAST(substr(sno, 5) AS INTEGER)) n FROM entry WHERE sno >= ? AND sno < ?').get(`${code}-`, `${code}.`) as { n: number | null }
  return `${code}-${String((last.n ?? 0) + 1).padStart(4, '0')}`
}

const COLS = ['date', 'location_id', 'formation_id', 'arm_id', 'category_id', 'input', 'strength', 'strength_approx',
  'source', 'collected_on', 'tags', 'grid_ref', 'remarks', 'priority', 'grading'] as const

const row = (d: Draft) => COLS.map((c) => c === 'strength_approx' ? (d.strength_approx ? 1 : 0) : c === 'input' ? d.input.trim() : (d[c as keyof Draft] ?? null))

function setAppointments(db: DB, id: number, ids: number[] = []) {
  db.prepare('DELETE FROM entry_appointment WHERE entry_id = ?').run(id)
  const ins = db.prepare('INSERT INTO entry_appointment (entry_id, appointment_id) VALUES (?, ?)')
  for (const a of new Set(ids)) ins.run(id, a)
}

export function createEntry(db: DB, d: Draft, force = false) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  const duplicates = force ? [] : findDuplicates(db, d)
  if (duplicates.length) return { ok: false as const, errors, duplicates }
  return db.transaction(() => {
    const sno = nextSno(db, d.category_id)
    const r = db.prepare(`INSERT INTO entry (sno, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})`).run(sno, ...row(d))
    const id = Number(r.lastInsertRowid)
    setAppointments(db, id, d.appointment_ids)
    audit(db, 'entry_add', 'entry', id, { sno })
    return { ok: true as const, id, sno }
  })()
}

export function updateEntry(db: DB, id: number, d: Draft, force = false) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  const duplicates = force ? [] : findDuplicates(db, d, id)
  if (duplicates.length) return { ok: false as const, errors, duplicates }
  db.transaction(() => {
    db.prepare(`UPDATE entry SET ${COLS.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ? AND deleted_at IS NULL`).run(...row(d), id)
    setAppointments(db, id, d.appointment_ids)
    audit(db, 'entry_edit', 'entry', id)
  })()
  return { ok: true as const, id }
}

export function deleteEntry(db: DB, id: number) {
  db.prepare(`UPDATE entry SET deleted_at = datetime('now') WHERE id = ? AND deleted_at IS NULL`).run(id)
  audit(db, 'entry_delete', 'entry', id)
}

// Undo a delete (toast Undo); the audit keeps both actions.
export function undeleteEntry(db: DB, id: number) {
  db.prepare(`UPDATE entry SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL`).run(id)
  audit(db, 'entry_restore', 'entry', id)
}

// Two EXISTS so each side uses its index (a_id is the PK prefix, b_id has link_b).
export const linkedWith = (status: string) => `(EXISTS (SELECT 1 FROM link k WHERE k.a_id = e.id AND k.status = '${status}') OR EXISTS (SELECT 1 FROM link k WHERE k.b_id = e.id AND k.status = '${status}'))`

export const SELECT = `
  SELECT e.*, l.name location, l.lat lat, l.lon lon, f.name formation, a.name arm, c.name category,
    (SELECT group_concat(ap.name, ', ') FROM entry_appointment ea JOIN appointment ap ON ap.id = ea.appointment_id WHERE ea.entry_id = e.id) appointments,
    (SELECT json_group_array(ea.appointment_id) FROM entry_appointment ea WHERE ea.entry_id = e.id) appointment_ids_json,
    (SELECT count(*) FROM attachment t WHERE t.entry_id = e.id) attachment_count,
    CASE WHEN ${linkedWith('confirmed')} THEN 'linked' WHEN ${linkedWith('possible')} THEN 'pending' ELSE 'none' END link
  FROM entry e
  LEFT JOIN location l ON l.id = e.location_id LEFT JOIN formation f ON f.id = e.formation_id
  LEFT JOIN arm a ON a.id = e.arm_id LEFT JOIN category c ON c.id = e.category_id
  WHERE e.deleted_at IS NULL`

export const listEntries = (db: DB, limit = 200) => db.prepare(`${SELECT} ORDER BY e.id DESC LIMIT ?`).all(limit)
export const getEntry = (db: DB, id: number) => db.prepare(`${SELECT} AND e.id = ?`).get(id)

export type Filter = {
  text?: string; from?: string; to?: string; location_id?: number; formation_id?: number
  arm_id?: number; category_id?: number; appointment_id?: number; priority?: string
  category_ids?: number[] // any of these categories (report scope)
}

// Each word becomes a quoted prefix term, so typed text can never break FTS5 syntax.
export const ftsQuery = (t: string) => t.match(/[\p{L}\p{N}]+/gu)?.map((w) => `"${w}"*`).join(' ')

// Filter → extra `AND …` clauses for a query over `entry e`, plus the FTS query (if any) for ranking.
export function filterSql(f: Filter) {
  const w: string[] = [], a: unknown[] = []
  const add = (sql: string, ...v: unknown[]) => { w.push(sql); a.push(...v) }
  const q = f.text ? ftsQuery(f.text) : undefined
  // Typed text matches the input words (FTS) or any other field: S No, date, grid ref, priority, or the name of the place, formation, arm, category or an appointment.
  if (q) {
    const t = f.text!.trim(), has = `%${t}%`, name = (tbl: string, col: string) => `e.${col} IN (SELECT id FROM ${tbl} WHERE name LIKE ?)`
    add(`(e.id IN (SELECT rowid FROM entry_fts WHERE entry_fts MATCH ?) OR ${IN_FILES} OR e.sno LIKE ? OR replace(e.sno, '-', '') LIKE ? OR e.date LIKE ? OR e.grid_ref LIKE ? OR e.priority LIKE ?
      OR ${name('location', 'location_id')} OR ${name('formation', 'formation_id')} OR ${name('arm', 'arm_id')} OR ${name('category', 'category_id')}
      OR e.id IN (SELECT entry_id FROM entry_appointment WHERE appointment_id IN (SELECT id FROM appointment WHERE name LIKE ?)))`,
      q, q, `${t}%`, `${t}%`, `${t}%`, has, t, has, has, has, has, has)
  }
  if (f.from) add('e.date >= ?', f.from)
  if (f.to) add('e.date <= ?', f.to)
  for (const k of ['location_id', 'arm_id', 'category_id', 'priority'] as const) if (f[k]) add(`e.${k} = ?`, f[k])
  // A formation matches itself and everything under it.
  if (f.formation_id) add(`e.formation_id IN (WITH RECURSIVE sub(id) AS (SELECT ? UNION ALL SELECT x.id FROM formation x JOIN sub ON x.parent_id = sub.id) SELECT id FROM sub)`, f.formation_id)
  if (f.appointment_id) add('e.id IN (SELECT entry_id FROM entry_appointment WHERE appointment_id = ?)', f.appointment_id)
  if (f.category_ids?.length) add('e.category_id IN (SELECT value FROM json_each(?))', JSON.stringify(f.category_ids))
  return { sql: w.map((x) => ` AND ${x}`).join(''), args: a, q }
}

export function searchEntries(db: DB, f: Filter = {}) {
  const { sql, args, q } = filterSql(f)
  if (!q) return db.prepare(`${SELECT}${sql} ORDER BY e.date DESC, e.id DESC LIMIT 500`).all(...args)
  // Rank in one FTS pass (joined), not one FTS query per row.
  // LEFT JOIN keeps S No / place hits; their null rank sorts them first.
  // MATERIALIZED: ask the word index once, not again for every row.
  const ranked = 'WITH f AS MATERIALIZED (SELECT rowid fid, rank frank FROM entry_fts WHERE entry_fts MATCH ?) ' + SELECT.replace('FROM entry e', 'FROM entry e LEFT JOIN f ON f.fid = e.id')
  return withFileHits(db, db.prepare(`${ranked}${sql} ORDER BY f.frank, e.date DESC, e.id DESC LIMIT 500`).all(q, ...args) as { id: number; attachment_count: number }[], q)
}

const trigrams = (s: string) => {
  const t = ` ${s.toLowerCase().replace(/\s+/g, ' ').trim()} `, r = new Set<string>()
  for (let i = 0; i < t.length - 2; i++) r.add(t.slice(i, i + 3))
  return r
}

// Jaccard similarity of character trigrams: 1 = same text, 0 = nothing shared.
export function similarity(x: string, y: string) {
  const A = trigrams(x), B = trigrams(y)
  let n = 0
  for (const g of A) if (B.has(g)) n++
  return n / (A.size + B.size - n || 1)
}

export const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

type Place = { location_id: number; lat?: number | null; lon?: number | null }
// Same location, or both have coordinates and are within maxKm.
export const near = (x: Place, y: Place, maxKm = 1) => x.location_id === y.location_id ||
  (x.lat != null && x.lon != null && y.lat != null && y.lon != null && km(x as never, y as never) <= maxKm)

type Cand = { id: number; sno: string; date: string; input: string; location_id: number; location: string; lat: number | null; lon: number | null }

// Duplicate = date within 1 day AND same place (or within 1 km) AND input text 80%+ alike.
export function findDuplicates(db: DB, d: Pick<Draft, 'date' | 'location_id' | 'input'>, excludeId = 0) {
  const here = db.prepare('SELECT lat, lon FROM location WHERE id = ?').get(d.location_id) as { lat: number | null; lon: number | null } | undefined
  const rows = db.prepare(`SELECT e.id, e.sno, e.date, e.input, e.location_id, l.name location, l.lat, l.lon FROM entry e
    LEFT JOIN location l ON l.id = e.location_id
    WHERE e.deleted_at IS NULL AND e.id != ? AND e.date BETWEEN date(?, '-1 day') AND date(?, '+1 day')`).all(excludeId, d.date, d.date) as Cand[]
  return rows.filter((r) => near({ ...here, location_id: d.location_id }, r) && similarity(r.input, d.input) >= 0.8)
    .map((r) => ({ id: r.id, sno: r.sno, date: r.date, location: r.location, input: r.input, score: Math.round(similarity(r.input, d.input) * 100) }))
}
