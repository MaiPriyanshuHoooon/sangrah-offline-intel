import type Database from 'better-sqlite3-multiple-ciphers'
import { audit } from '../main/db.ts'
import { IN_FILES, withFileHits } from '../main/attachments.ts'
import { findDuplicates, ftsQuery, linkedWith, nextSno, deleteEntry, undeleteEntry } from '../main/entries.ts'
import { PROTECTED, EXTRA, keyOf, validate, type Action, type EntRef, type EntityKind, type NewAction, type PDraft, type PEntry, type PLists } from './shared.ts'
import { today } from '../shared/validate.ts'

type DB = Database.Database
export { deleteEntry, undeleteEntry }

// List kind → its table, and the query that counts where an item is used.
const LISTS = {
  station: ['station', 'SELECT count(*) n FROM entry WHERE station_id = ?'], location: ['location', 'SELECT count(*) n FROM entry WHERE location_id = ?'],
  gang: ['entity', 'SELECT count(*) n FROM entry_entity WHERE entity_id = ?'], category: ['category', 'SELECT count(*) n FROM entry WHERE category_id = ?'],
  mo: ['mo', 'SELECT count(*) n FROM entry WHERE mo_id = ?'], source: ['source_type', 'SELECT count(*) n FROM entry WHERE source_type_id = ?'],
  team: ['team', 'SELECT count(*) n FROM action WHERE team_id = ?']
} as const
export type ListKind = keyof typeof LISTS

export function getLists(db: DB) {
  const all = (t: string) => db.prepare(`SELECT id, name FROM ${t} ORDER BY name`).all()
  return {
    stations: db.prepare('SELECT id, name, parent_id, boundary FROM station ORDER BY name').all(),
    locations: db.prepare('SELECT id, name, lat, lon FROM location ORDER BY name').all(),
    categories: db.prepare('SELECT id, name FROM category ORDER BY id').all(), mos: all('mo'), sources: all('source_type'), teams: all('team'),
    gangs: db.prepare(`SELECT id, name FROM entity WHERE kind = 'gang' ORDER BY name`).all(),
    demo: !!db.prepare(`SELECT 1 FROM setting WHERE key = 'demo'`).get()
  } as PLists
}

export function addListItem(db: DB, kind: ListKind, item: { name: string; parent_id?: number; lat?: number; lon?: number }) {
  const name = item.name?.trim()
  if (!name || name.length > 120 || !(kind in LISTS)) throw new Error('Enter a name.')
  const r = kind === 'station' ? db.prepare('INSERT INTO station (name, parent_id) VALUES (?, ?)').run(name, item.parent_id ?? null)
    : kind === 'location' ? db.prepare('INSERT INTO location (name, lat, lon) VALUES (?, ?, ?)').run(name, item.lat ?? null, item.lon ?? null)
      : kind === 'gang' ? db.prepare(`INSERT INTO entity (kind, name, key) VALUES ('gang', ?, ?)`).run(name, keyOf('gang', name))
        : db.prepare(`INSERT INTO ${LISTS[kind][0]} (name) VALUES (?)`).run(name)
  audit(db, 'list_add', kind, Number(r.lastInsertRowid), { name })
  return Number(r.lastInsertRowid)
}

// Only unused items can go, so old entries still read correctly.
export function removeListItem(db: DB, kind: ListKind, id: number) {
  if (!(kind in LISTS)) throw new Error('Unknown list.')
  const [table, usage] = LISTS[kind], n = (sql: string) => (db.prepare(sql).get(id) as { n: number }).n
  const used = n(usage)
  if (used) return { ok: false as const, error: `Used ${used} time${used > 1 ? 's' : ''}, so it can't be removed.` }
  if (kind === 'station' && n('SELECT count(*) n FROM station WHERE parent_id = ?')) return { ok: false as const, error: 'Remove its police stations first.' }
  const row = db.prepare(`SELECT name FROM ${table} WHERE id = ?`).get(id) as { name: string } | undefined
  if (!row) return { ok: false as const, error: 'Already removed.' }
  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id)
  audit(db, 'list_remove', kind, id, { name: row.name })
  return { ok: true as const }
}

const COLS = ['date', 'occurred_on', 'category_id', 'input', 'location_id', 'station_id', 'mo_id', 'persons', 'persons_approx', 'source_type_id', 'source_code', 'grading',
  'verification', 'priority', 'fir_no', 'act_section', 'case_stage', 'seized', 'expires_on', 'review_on', 'shared_with', 'tags', 'remarks', 'extra', 'extra_text', 'draft'] as const

function row(db: DB, d: PDraft) {
  // Keep only the fields the chosen category has.
  const cat = (db.prepare('SELECT name FROM category WHERE id = ?').get(d.category_id ?? null) as { name: string } | undefined)?.name ?? ''
  const extra = Object.fromEntries((EXTRA[cat] ?? []).flatMap(([k]) => { const v = String(d.extra?.[k] ?? '').trim(); return v ? [[k, v]] : [] }))
  const v: Record<string, unknown> = {
    ...d, input: (d.input ?? '').trim(), persons_approx: d.persons_approx ? 1 : 0, draft: d.draft ? 1 : 0, verification: d.verification || 'Unverified',
    source_code: d.source_code?.trim().toUpperCase() || null, extra: Object.keys(extra).length ? JSON.stringify(extra) : null, extra_text: Object.values(extra).join(' ; ') || null
  }
  return COLS.map((c) => (v[c] === '' || v[c] === undefined ? null : v[c]) ?? (c === 'input' ? '' : null))
}

const aliases = (s?: string | null) => (s ?? '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)

// Finds the person, phone, vehicle… by id or by its normal form, or adds it.
export function entityId(db: DB, r: EntRef) {
  const key = keyOf(r.kind, r.name)
  const have = (r.id ? db.prepare('SELECT id, alias FROM entity WHERE id = ? AND kind = ?').get(r.id, r.kind) : undefined) ?? db.prepare('SELECT id, alias FROM entity WHERE kind = ? AND key = ?').get(r.kind, key)
  const x = have as { id: number; alias: string | null } | undefined
  const id = x?.id ?? Number(db.prepare('INSERT INTO entity (kind, name, key) VALUES (?, ?, ?)').run(r.kind, ['person', 'gang', 'idno'].includes(r.kind) ? r.name.trim().replace(/\s+/g, ' ') : key, key).lastInsertRowid)
  const all = [...new Map([...aliases(x?.alias), ...aliases(r.alias)].map((a) => [a.toLowerCase(), a])).values()].join(', ')
  if (all !== (x?.alias ?? '')) db.prepare('UPDATE entity SET alias = ? WHERE id = ?').run(all || null, id)
  if (r.role && PROTECTED.includes(r.role)) db.prepare('UPDATE entity SET protect = 1 WHERE id = ?').run(id)
  return id
}

function setEntities(db: DB, entry: number, refs: EntRef[] = []) {
  const before = (db.prepare('SELECT entity_id id FROM entry_entity WHERE entry_id = ?').all(entry) as { id: number }[]).map((r) => r.id)
  db.prepare('DELETE FROM entry_entity WHERE entry_id = ?').run(entry)
  const ins = db.prepare('INSERT OR REPLACE INTO entry_entity (entry_id, entity_id, role, alias) VALUES (?, ?, ?, ?)')
  for (const r of refs) ins.run(entry, entityId(db, r), r.role || null, aliases(r.alias).join(', ') || null)
  // A mistyped name taken off its only entry leaves nothing behind.
  const gone = db.prepare(`DELETE FROM entity WHERE id = ? AND kind != 'gang' AND status IS NULL AND notes IS NULL AND previous_cases IS NULL AND NOT EXISTS (SELECT 1 FROM entry_entity WHERE entity_id = entity.id)`)
  for (const id of before) gone.run(id)
}

export function addAction(db: DB, entry_id: number, a: NewAction) {
  const task = a.task?.trim(), e = validate({ date: '2000-01-01', draft: true, action: a })
  if (!task || e.action) throw new Error(e.action ?? 'Say what is to be done.')
  const id = Number(db.prepare('INSERT INTO action (entry_id, task, team_id, due) VALUES (?, ?, ?, ?)').run(entry_id, task, a.team_id ?? null, a.due || null).lastInsertRowid)
  audit(db, 'action_add', 'entry', entry_id, { name: task })
  return id
}

export function createEntry(db: DB, d: PDraft, force = false) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  const duplicates = force || d.draft ? [] : findDuplicates(db, d)
  if (duplicates.length) return { ok: false as const, errors, duplicates }
  return db.transaction(() => {
    const sno = nextSno(db, d.draft ? null : d.category_id) // a draft gets its number when it is saved to the register
    const id = Number(db.prepare(`INSERT INTO entry (sno, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})`).run(sno, ...row(db, d)).lastInsertRowid)
    setEntities(db, id, d.entities)
    audit(db, d.draft ? 'entry_draft' : 'entry_add', 'entry', id, { sno })
    if (d.action?.task?.trim()) addAction(db, id, d.action)
    return { ok: true as const, id, sno }
  })()
}

export function updateEntry(db: DB, id: number, d: PDraft, force = false) {
  const old = db.prepare('SELECT draft, sno FROM entry WHERE id = ? AND deleted_at IS NULL').get(id) as { draft: number; sno: string } | undefined
  if (!old) return { ok: false as const, errors: { input: 'This entry was deleted.' } }
  const n = { ...d, draft: !!old.draft && !!d.draft } // a saved entry never goes back to a draft
  const errors = validate(n)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  const duplicates = force || n.draft ? [] : findDuplicates(db, n, id)
  if (duplicates.length) return { ok: false as const, errors, duplicates }
  return db.transaction(() => {
    const sno = old.draft && !n.draft ? nextSno(db, n.category_id) : old.sno
    db.prepare(`UPDATE entry SET sno = ?, ${COLS.map((c) => `${c} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(sno, ...row(db, n), id)
    setEntities(db, id, n.entities)
    audit(db, old.draft && !n.draft ? 'entry_add' : 'entry_edit', 'entry', id)
    if (n.action?.task?.trim()) addAction(db, id, n.action)
    return { ok: true as const, id, sno }
  })()
}

export const LIVE = 'e.deleted_at IS NULL AND e.draft = 0'
const FIELDS = `e.*, l.name location, l.lat lat, l.lon lon, s.name station, p.name district, c.name category, m.name mo, t.name source_type,
    (SELECT json_group_array(json_object('id', x.id, 'kind', x.kind, 'name', x.name, 'alias', coalesce(ee.alias, x.alias), 'role', ee.role, 'protect', x.protect)) FROM entry_entity ee JOIN entity x ON x.id = ee.entity_id WHERE ee.entry_id = e.id) entities_json,
    (SELECT count(*) FROM attachment y WHERE y.entry_id = e.id) attachment_count,
    (SELECT count(*) FROM action y WHERE y.entry_id = e.id AND y.closed_on IS NULL) open_actions,
    CASE WHEN ${linkedWith('confirmed')} THEN 'linked' WHEN ${linkedWith('possible')} THEN 'pending' ELSE 'none' END link
  FROM entry e LEFT JOIN location l ON l.id = e.location_id LEFT JOIN station s ON s.id = e.station_id LEFT JOIN station p ON p.id = s.parent_id
  LEFT JOIN category c ON c.id = e.category_id LEFT JOIN mo m ON m.id = e.mo_id LEFT JOIN source_type t ON t.id = e.source_type_id`
export const SELECT = `SELECT ${FIELDS} WHERE ${LIVE}`

export const listEntries = (db: DB, limit = 200) => db.prepare(`${SELECT} ORDER BY e.date DESC, e.id DESC LIMIT ?`).all(limit) as PEntry[]
export const getEntry = (db: DB, id: number) => db.prepare(`SELECT ${FIELDS} WHERE e.deleted_at IS NULL AND e.id = ?`).get(id) as PEntry

export type Filter = {
  text?: string; from?: string; to?: string; location_id?: number; station_id?: number; category_id?: number; category_ids?: number[]; mo_id?: number; source_type_id?: number
  verification?: string; priority?: string; entity_id?: number
  drafts?: boolean; review?: boolean // instead of the normal register: drafts, or entries due for review
}

// Part of a name, an alias, or a phone / vehicle number typed with or without spaces.
const likeEntity = `(x.name LIKE ? OR x.alias LIKE ? OR ee.alias LIKE ? OR x.key LIKE ?)`
const likeArgs = (v: string) => { const t = v.trim(), k = t.toLowerCase().replace(/[\s-]/g, ''); return [`%${t}%`, `%${t}%`, `%${t}%`, `%${k}%`] }

// Filter → extra `AND …` clauses for a query over `entry e`.
export function filterSql(f: Filter) {
  const w: string[] = [], a: unknown[] = []
  const add = (sql: string, ...v: unknown[]) => { w.push(sql); a.push(...v) }
  // Every field is searched. Commas separate terms that must all match: "Person A, narcotics".
  for (const t of (f.text ?? '').split(',').map((x) => x.trim())) {
    const q = t && ftsQuery(t); if (!q) continue
    const has = `%${t}%`, name = (tbl: string, col: string) => `e.${col} IN (SELECT id FROM ${tbl} WHERE name LIKE ?)`
    add(`(e.id IN (SELECT rowid FROM entry_fts WHERE entry_fts MATCH ?) OR ${IN_FILES} OR e.sno LIKE ? OR replace(e.sno, '-', '') LIKE ? OR e.date LIKE ? OR e.occurred_on LIKE ?
      OR e.grading = upper(?) OR e.priority LIKE ? OR e.verification LIKE ? OR e.case_stage LIKE ? OR e.shared_with LIKE ? OR CAST(e.persons AS TEXT) = ?
      OR ${name('location', 'location_id')} OR ${name('category', 'category_id')} OR ${name('mo', 'mo_id')} OR ${name('source_type', 'source_type_id')}
      OR e.station_id IN (SELECT s.id FROM station s LEFT JOIN station d ON d.id = s.parent_id WHERE s.name LIKE ? OR d.name LIKE ?)
      OR e.id IN (SELECT ac.entry_id FROM action ac LEFT JOIN team tm ON tm.id = ac.team_id WHERE ac.task LIKE ? OR ac.outcome LIKE ? OR ac.result LIKE ? OR tm.name LIKE ?)
      OR e.id IN (SELECT ee.entry_id FROM entry_entity ee JOIN entity x ON x.id = ee.entity_id WHERE ${likeEntity} OR ee.role LIKE ? OR x.status LIKE ? OR x.notes LIKE ?))`,
      q, q, `${t}%`, `${t}%`, `${t}%`, `${t}%`, t, t, `${t}%`, has, has, t, has, has, has, has, has, has, has, has, has, has, ...likeArgs(t), t, has, has)
  }
  if (f.from) add('e.date >= ?', f.from)
  if (f.to) add('e.date <= ?', f.to)
  for (const k of ['location_id', 'category_id', 'mo_id', 'source_type_id', 'verification', 'priority'] as const) if (f[k]) add(`e.${k} = ?`, f[k])
  if (f.station_id) add('e.station_id IN (SELECT id FROM station WHERE id = ? OR parent_id = ?)', f.station_id, f.station_id) // a district covers its stations
  if (f.category_ids?.length) add('e.category_id IN (SELECT value FROM json_each(?))', JSON.stringify(f.category_ids))
  if (f.entity_id) add('e.id IN (SELECT entry_id FROM entry_entity WHERE entity_id = ?)', f.entity_id)
  if (f.review) add('(e.review_on <= ? OR e.expires_on <= ?)', today(), today())
  return { sql: w.map((x) => ` AND ${x}`).join(''), args: a }
}

export function searchEntries(db: DB, f: Filter = {}, limit = 500) {
  const { sql, args } = filterSql(f)
  const rows = db.prepare(`SELECT ${FIELDS} WHERE e.deleted_at IS NULL AND e.draft = ${f.drafts ? 1 : 0}${sql} ORDER BY e.date DESC, e.id DESC LIMIT ?`).all(...args, limit) as PEntry[]
  return withFileHits(db, rows, ftsQuery((f.text ?? '').split(',')[0]))
}

// Names already in the register, for the form's suggestions and the profile picker; most used first.
export function listEntities(db: DB, kind: EntityKind, text = '', limit = 8) {
  const w = text.trim() ? `AND ${likeEntity.replace('ee.alias', 'x.alias')}` : ''
  return db.prepare(`SELECT x.id, x.kind, x.name, x.alias, (SELECT count(*) FROM entry_entity ee JOIN entry e ON e.id = ee.entry_id WHERE ee.entity_id = x.id AND ${LIVE}) n
    FROM entity x WHERE x.kind = ? ${w} ORDER BY n DESC, x.name LIMIT ?`).all(kind, ...(w ? likeArgs(text) : []), limit) as { id: number; kind: EntityKind; name: string; alias: string | null; n: number }[]
}

export type EntityEdit = { alias?: string | null; status?: string | null; previous_cases?: number | null; review_on?: string | null; notes?: string | null; protect?: boolean }
export function updateEntity(db: DB, id: number, e: EntityEdit) {
  if ([e.alias, e.status, e.notes].some((v) => (v?.length ?? 0) > 500) || (e.previous_cases != null && !(Number.isInteger(e.previous_cases) && e.previous_cases >= 0)) || (e.review_on && !/^\d{4}-\d{2}-\d{2}$/.test(e.review_on))) throw new Error('Check the details.')
  db.prepare('UPDATE entity SET alias = ?, status = ?, previous_cases = ?, review_on = ?, notes = ?, protect = ? WHERE id = ?')
    .run(aliases(e.alias).join(', ') || null, e.status || null, e.previous_cases ?? null, e.review_on || null, e.notes?.trim() || null, e.protect ? 1 : 0, id)
  audit(db, 'entity_edit', 'entity', id, db.prepare('SELECT name FROM entity WHERE id = ?').get(id))
}

export type ActionQuery = { state?: 'open' | 'overdue' | 'closed'; team_id?: number; entry_id?: number; entry_ids?: number[]; limit?: number }
// Open actions first, the most overdue at the top.
export function listActions(db: DB, o: ActionQuery = {}, now = today()) {
  const w = [LIVE], a: unknown[] = [now]
  if (o.state) w.push(o.state === 'closed' ? 'a.closed_on IS NOT NULL' : 'a.closed_on IS NULL')
  if (o.state === 'overdue') { w.push('a.due < ?'); a.push(now) }
  if (o.team_id) { w.push('a.team_id = ?'); a.push(o.team_id) }
  if (o.entry_id) { w[0] = 'e.deleted_at IS NULL'; w.push('a.entry_id = ?'); a.push(o.entry_id) }
  if (o.entry_ids) { w.push('a.entry_id IN (SELECT value FROM json_each(?))'); a.push(JSON.stringify(o.entry_ids)) }
  return db.prepare(`SELECT a.id, a.entry_id, e.sno, e.input, a.task, a.team_id, t.name team, a.due, a.result, a.outcome, a.closed_on,
      CASE WHEN a.closed_on IS NOT NULL THEN 'Closed' WHEN a.due < ? THEN 'Overdue' ELSE 'Pending' END state
    FROM action a JOIN entry e ON e.id = a.entry_id LEFT JOIN team t ON t.id = a.team_id WHERE ${w.join(' AND ')}
    ORDER BY a.closed_on IS NOT NULL, a.closed_on DESC, coalesce(a.due, '9999'), a.id LIMIT ?`).all(...a, o.limit ?? 500) as Action[]
}

// result = close with that result; null = open it again.
export function closeAction(db: DB, id: number, result: string | null, outcome = '') {
  const a = db.prepare('SELECT entry_id, task FROM action WHERE id = ?').get(id) as { entry_id: number; task: string } | undefined
  if (!a) throw new Error('No such action.')
  db.prepare('UPDATE action SET result = ?, outcome = ?, closed_on = ? WHERE id = ?').run(result, outcome.trim().slice(0, 500) || null, result ? today() : null, id)
  audit(db, result ? 'action_close' : 'action_reopen', 'entry', a.entry_id, { name: result ? `${a.task}: ${result}` : a.task })
}
