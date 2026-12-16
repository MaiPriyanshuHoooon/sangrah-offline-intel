import type Database from 'better-sqlite3-multiple-ciphers'
import { audit } from './db.ts'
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


const nextSno = (db: DB) => 'SGR' + String(((db.prepare('SELECT MAX(id) m FROM entry').get() as { m: number | null }).m ?? 0) + 1).padStart(4, '0')

const COLS = ['date', 'location_id', 'formation_id', 'arm_id', 'category_id', 'input', 'strength', 'strength_approx',
  'source', 'collected_on', 'tags', 'grid_ref', 'remarks', 'priority'] as const

const row = (d: Draft) => COLS.map((c) => c === 'strength_approx' ? (d.strength_approx ? 1 : 0) : c === 'input' ? d.input.trim() : (d[c as keyof Draft] ?? null))

function setAppointments(db: DB, id: number, ids: number[] = []) {
  db.prepare('DELETE FROM entry_appointment WHERE entry_id = ?').run(id)
  const ins = db.prepare('INSERT INTO entry_appointment (entry_id, appointment_id) VALUES (?, ?)')
  for (const a of new Set(ids)) ins.run(id, a)
}

export function createEntry(db: DB, d: Draft) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  return db.transaction(() => {
    const sno = nextSno(db)
    const r = db.prepare(`INSERT INTO entry (sno, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})`).run(sno, ...row(d))
    const id = Number(r.lastInsertRowid)
    setAppointments(db, id, d.appointment_ids)
    audit(db, 'entry_add', 'entry', id, { sno })
    return { ok: true as const, id, sno }
  })()
}

export function updateEntry(db: DB, id: number, d: Draft) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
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

const SELECT = `
  SELECT e.*, l.name location, f.name formation, a.name arm, c.name category,
    (SELECT group_concat(ap.name, ', ') FROM entry_appointment ea JOIN appointment ap ON ap.id = ea.appointment_id WHERE ea.entry_id = e.id) appointments,
    (SELECT json_group_array(ea.appointment_id) FROM entry_appointment ea WHERE ea.entry_id = e.id) appointment_ids_json,
    (SELECT count(*) FROM attachment t WHERE t.entry_id = e.id) attachment_count
  FROM entry e
  LEFT JOIN location l ON l.id = e.location_id LEFT JOIN formation f ON f.id = e.formation_id
  LEFT JOIN arm a ON a.id = e.arm_id LEFT JOIN category c ON c.id = e.category_id
  WHERE e.deleted_at IS NULL`

export const listEntries = (db: DB, limit = 200) => db.prepare(`${SELECT} ORDER BY e.id DESC LIMIT ?`).all(limit)
export const getEntry = (db: DB, id: number) => db.prepare(`${SELECT} AND e.id = ?`).get(id)
