import type Database from 'better-sqlite3-multiple-ciphers'
import { SELECT, linkedWith, listEntries, near, similarity, filterSql, searchEntries, type Filter } from './entries.ts'
import { listLinks } from './links.ts'
import { today } from '../shared/validate.ts'

type DB = Database.Database

export type Kind = 'location' | 'formation' | 'appointment'

// Shift a YYYY-MM-DD date by n days (UTC maths, so no DST surprises).
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)

// FROM/JOIN, key and name for counting entries by one dimension.
const DIM: Record<Kind, { from: string; key: string; name: string }> = {
  location: { from: 'entry e JOIN location x ON x.id = e.location_id', key: 'e.location_id', name: 'x.name' },
  formation: { from: 'entry e JOIN formation x ON x.id = e.formation_id', key: 'e.formation_id', name: 'x.name' },
  appointment: { from: 'entry e JOIN entry_appointment ea ON ea.entry_id = e.id JOIN appointment x ON x.id = ea.appointment_id', key: 'x.id', name: 'x.name' }
}
const CATEGORY = { from: 'entry e JOIN category x ON x.id = e.category_id', key: 'e.category_id', name: 'x.name' }

// "XIV Corps / 3 Div / 102 Bde" for every formation.
export function formationPaths(db: DB) {
  const all = db.prepare('SELECT id, name, parent_id FROM formation').all() as { id: number; name: string; parent_id: number | null }[]
  const by = new Map(all.map((f) => [f.id, f]))
  const path = (id: number): string => { const f = by.get(id)!; return f.parent_id ? `${path(f.parent_id)} / ${f.name}` : f.name }
  return new Map(all.map((f) => [f.id, path(f.id)]))
}

// Pairs within ±1 day, near (≤ 1 km) and 80%+ alike, dated by the newer entry; same test as findDuplicates.
function duplicateDates(db: DB, from: string, to: string) {
  const rows = db.prepare(`SELECT e.date, e.input, e.location_id, l.lat, l.lon FROM entry e LEFT JOIN location l ON l.id = e.location_id
    WHERE e.deleted_at IS NULL AND e.date BETWEEN ? AND ? ORDER BY e.date`).all(addDays(from, -1), to) as { date: string; input: string; location_id: number; lat: number | null; lon: number | null }[]
  const out: string[] = []
  for (let i = 0; i < rows.length; i++) {
    const last = addDays(rows[i].date, 1)
    for (let j = i + 1; j < rows.length && rows[j].date <= last; j++) {
      if (rows[j].date >= from && near(rows[i], rows[j]) && similarity(rows[i].input, rows[j].input) >= 0.8) out.push(rows[j].date)
    }
  }
  return out
}

export function dashboard(db: DB, o: { now?: string; top?: number; quietDays?: number } = {}) {
  const now = o.now ?? today(), top = o.top ?? 8, w0 = addDays(now, -6), l0 = addDays(now, -13), live = 'e.deleted_at IS NULL'
  const one = (sql: string, ...a: unknown[]) => (db.prepare(sql).get(...a) as { n: number }).n
  const count = (from: string, to: string) => one(`SELECT count(*) n FROM entry e WHERE ${live} AND e.date BETWEEN ? AND ?`, from, to)

  // Links waiting: pairs still 'possible', dated by their newer entry.
  const pend = `SELECT max(ea.date, eb.date) d FROM link k JOIN entry ea ON ea.id = k.a_id JOIN entry eb ON eb.id = k.b_id
    WHERE k.status = 'possible' AND ea.deleted_at IS NULL AND eb.deleted_at IS NULL GROUP BY k.a_id, k.b_id`
  const dup = duplicateDates(db, l0, now)
  const stats = {
    entries: { total: one(`SELECT count(*) n FROM entry e WHERE ${live}`), week: count(w0, now), last_week: count(l0, addDays(w0, -1)) },
    links: { total: one(`SELECT count(*) n FROM (${pend})`), week: one(`SELECT count(*) n FROM (${pend}) WHERE d >= ?`, w0), last_week: one(`SELECT count(*) n FROM (${pend}) WHERE d BETWEEN ? AND ?`, l0, addDays(w0, -1)) },
    duplicates: { week: dup.filter((d) => d >= w0).length, last_week: dup.filter((d) => d < w0).length }
  }

  // Most reported: all time, plus this week's count beside it.
  const paths = formationPaths(db)
  const most = (k: Kind) => (db.prepare(`SELECT ${DIM[k].key} id, ${DIM[k].name} name, count(*) total, sum(e.date >= ?) week FROM ${DIM[k].from}
    WHERE ${live} GROUP BY 1 ORDER BY total DESC, name LIMIT ?`).all(w0, top) as { id: number; name: string; total: number; week: number }[])
    .map((r) => k === 'formation' ? { ...r, name: paths.get(r.id)! } : r)

  // Rising: this week above the weekly average of the 4 weeks before it (and at least 3), with 35 daily counts for a sparkline.
  const d35 = addDays(now, -34)
  const rising = (['location', 'formation', 'appointment'] as Kind[]).flatMap((k) =>
    (db.prepare(`SELECT ${DIM[k].key} id, ${DIM[k].name} name, sum(e.date >= ?) week, sum(e.date < ?) / 4.0 avg FROM ${DIM[k].from}
      WHERE ${live} AND e.date >= ? GROUP BY 1 HAVING week >= 3 AND week > avg`).all(w0, w0, d35) as { id: number; name: string; week: number; avg: number }[])
      .map((r) => ({ kind: k, ...r, name: k === 'formation' ? paths.get(r.id)! : r.name, pct: r.avg ? Math.round((r.week / r.avg - 1) * 100) : null })))
    .sort((a, b) => (b.pct ?? Infinity) - (a.pct ?? Infinity) || b.week - a.week).slice(0, 6)
    .map((r) => {
      const byDay = new Map((db.prepare(`SELECT e.date d, count(*) n FROM ${DIM[r.kind].from} WHERE ${live} AND ${DIM[r.kind].key} = ? AND e.date >= ? GROUP BY e.date`).all(r.id, d35) as { d: string; n: number }[]).map((x) => [x.d, x.n]))
      return { ...r, daily: Array.from({ length: 35 }, (_, i) => byDay.get(addDays(d35, i)) ?? 0) }
    })

  // Gone quiet: locations averaging 1+ input a week in the 4 weeks before the gap, and none in the last quietDays.
  const qd = o.quietDays ?? 3, gap = addDays(now, -(qd - 1)), q0 = addDays(gap, -28)
  const quiet = (db.prepare(`SELECT e.location_id id, x.name name, sum(e.date < ?) / 4.0 avg, max(e.date) last FROM ${DIM.location.from}
    WHERE ${live} AND e.date >= ? GROUP BY 1 HAVING avg >= 1 AND last < ? ORDER BY avg DESC LIMIT ?`).all(gap, q0, gap, top) as { id: number; name: string; avg: number; last: string }[])
    .map((r) => ({ ...r, days: Math.round((Date.parse(now) - Date.parse(r.last)) / 864e5) }))

  const hp = `${live} AND e.priority = 'High' AND NOT ${linkedWith('confirmed')}`
  return {
    now, stats, latest: listEntries(db, top),
    most: { location: most('location'), formation: most('formation'), appointment: most('appointment') },
    rising, quiet,
    high_unlinked: { count: one(`SELECT count(*) n FROM entry e WHERE ${hp}`), entries: db.prepare(`${SELECT} AND ${hp} ORDER BY e.date DESC, e.id DESC LIMIT 6`).all() },
    last_backup: (db.prepare(`SELECT value FROM setting WHERE key = 'last_backup'`).get() as { value: string } | undefined)?.value ?? null
  }
}

// A profile is the search filter for one location, formation (with sub-formations) or appointment.
export const profileFilter = (kind: Kind, id: number): Filter => ({ [`${kind}_id`]: id })

export function profile(db: DB, kind: Kind, id: number) {
  if (!(kind in DIM)) throw new Error('Unknown profile type.')
  const f = profileFilter(kind, id), { sql, args } = filterSql(f), live = `e.deleted_at IS NULL${sql}`
  const paths = formationPaths(db)
  const name = kind === 'formation' ? paths.get(id) : (db.prepare(`SELECT name FROM ${kind} WHERE id = ?`).get(id) as { name: string } | undefined)?.name
  if (!name) throw new Error('Not found.')
  const head = db.prepare(`SELECT count(*) total, min(e.date) first, max(e.date) last, round(avg(e.strength), 1) avg_strength,
    coalesce(sum(e.priority = 'High'), 0) high, coalesce(sum(${linkedWith('confirmed')}), 0) linked FROM entry e WHERE ${live}`).get(...args) as { total: number; first: string | null; last: string | null; avg_strength: number | null; high: number; linked: number }
  const by = (d: { from: string; key: string; name: string }, k?: Kind) => (db.prepare(`SELECT ${d.key} id, ${d.name} name, count(*) n FROM ${d.from}
    WHERE ${live} GROUP BY 1 ORDER BY n DESC, name`).all(...args) as { id: number; name: string; n: number }[]).map((r) => k === 'formation' ? { ...r, name: paths.get(r.id)! } : r)
  const ids = (db.prepare(`SELECT e.id FROM entry e WHERE ${live}`).all(...args) as { id: number }[]).map((r) => r.id)
  return {
    kind, id, name, ...head,
    by_category: by(CATEGORY), by_location: by(DIM.location), by_formation: by(DIM.formation, 'formation'), by_appointment: by(DIM.appointment),
    entries: searchEntries(db, f),
    links: listLinks(db, { status: 'confirmed', entry_ids: ids })
  }
}

// Entries for a filter (or a profile's filter), newest day first; each entry with its confirmed and possible links.
export function timeline(db: DB, f: Filter = {}) {
  const entries = (searchEntries(db, f) as { id: number; date: string }[]).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const ids = entries.map((e) => e.id), byEntry = new Map<number, { id: number; sno: string; status: string; why: string }[]>()
  for (const status of ['confirmed', 'possible'] as const) {
    for (const p of listLinks(db, { status, entry_ids: ids, limit: 5000 })) {
      for (const [me, other] of [[p.a, p.b], [p.b, p.a]]) byEntry.set(me.id, [...(byEntry.get(me.id) ?? []), { id: other.id, sno: other.sno, status: p.status, why: p.why }])
    }
  }
  const days: { date: string; entries: (typeof entries[number] & { links: NonNullable<ReturnType<typeof byEntry.get>> })[] }[] = []
  for (const e of entries) {
    if (days.at(-1)?.date !== e.date) days.push({ date: e.date, entries: [] })
    days.at(-1)!.entries.push({ ...e, links: byEntry.get(e.id) ?? [] })
  }
  return days
}
