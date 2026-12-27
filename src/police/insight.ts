import type Database from 'better-sqlite3-multiple-ciphers'
import { listLinks } from '../main/links.ts'
import { timelineOf } from '../main/insight.ts'
import { addDays, today } from '../shared/validate.ts'
import { LIVE, filterSql, listActions, listEntries, searchEntries, type Filter } from './entries.ts'
import { profileFilter, type PKind } from './profiles.ts'
import { ENTITY_KINDS, entitiesOf, type EntityKind, type PEntry } from './shared.ts'

type DB = Database.Database
export type Kind = PKind
type Count = { id: number; name: string; n: number }

export function dashboard(db: DB, o: { now?: string; quietDays?: number } = {}) {
  const now = o.now ?? today(), w0 = addDays(now, -6), l0 = addDays(now, -13), m0 = now.slice(0, 8) + '01', d35 = addDays(now, -34)
  const one = (sql: string, ...a: unknown[]) => (db.prepare(sql).get(...a) as { n: number }).n
  const count = (cond: string, ...a: unknown[]) => one(`SELECT count(*) n FROM entry e WHERE ${LIVE} AND ${cond}`, ...a)
  const act = (cond: string, ...a: unknown[]) => one(`SELECT count(*) n FROM action a JOIN entry e ON e.id = a.entry_id WHERE ${LIVE} AND ${cond}`, ...a)
  const group = (sql: string, ...a: unknown[]) => db.prepare(sql).all(...a) as { name: string; n: number }[]
  const top = (k: Kind) => (k === 'location'
    ? db.prepare(`SELECT x.id, x.name, count(*) n FROM entry e JOIN location x ON x.id = e.location_id WHERE ${LIVE} AND e.date >= ? GROUP BY 1 ORDER BY n DESC, 2 LIMIT 1`).get(m0)
    : db.prepare(`SELECT x.id, x.name, count(*) n FROM entry e JOIN entry_entity ee ON ee.entry_id = e.id JOIN entity x ON x.id = ee.entity_id WHERE ${LIVE} AND x.kind = ? AND e.date >= ? GROUP BY 1 ORDER BY n DESC, 2 LIMIT 1`).get(k, m0)) as Count | undefined
  // Rising: 2 or more entries this week, above the weekly average of the 4 weeks before; w0–w4 = entries per week, oldest first.
  const weeks = [0, 1, 2, 3, 4].map((i) => `sum(e.date BETWEEN '${addDays(d35, i * 7)}' AND '${addDays(d35, i * 7 + 6)}') w${i}`).join(', ')
  type Rise = { kind: Kind; id: number; name: string; w0: number; w1: number; w2: number; w3: number; w4: number }
  const rising = (db.prepare(`SELECT x.kind, x.id, x.name, ${weeks} FROM entry e JOIN entry_entity ee ON ee.entry_id = e.id JOIN entity x ON x.id = ee.entity_id WHERE ${LIVE} AND e.date BETWEEN ? AND ? GROUP BY x.id HAVING w4 >= 2
    UNION ALL SELECT 'location', x.id, x.name, ${weeks} FROM entry e JOIN location x ON x.id = e.location_id WHERE ${LIVE} AND e.date BETWEEN ? AND ? GROUP BY x.id HAVING w4 >= 2`).all(d35, now, d35, now) as Rise[])
    .map((r) => { const weekly = [r.w0, r.w1, r.w2, r.w3, r.w4], avg = (r.w0 + r.w1 + r.w2 + r.w3) / 4; return { kind: r.kind, id: r.id, name: r.name, week: r.w4, avg, weekly, pct: avg ? Math.round((r.w4 / avg - 1) * 100) : null } })
    .filter((r) => r.week > r.avg).sort((a, b) => b.week - b.avg - (a.week - a.avg) || a.name.localeCompare(b.name)).slice(0, 8)
  // One person, gang or number recorded under two or more police stations: no single station would see it.
  const across = db.prepare(`SELECT x.kind, x.id, x.name, count(DISTINCT e.station_id) stations, count(*) n, max(e.date) last, group_concat(DISTINCT s.name) names FROM entry e JOIN entry_entity ee ON ee.entry_id = e.id JOIN entity x ON x.id = ee.entity_id JOIN station s ON s.id = e.station_id
    WHERE ${LIVE} GROUP BY x.id HAVING stations >= 2 ORDER BY stations DESC, n DESC, last DESC LIMIT 8`).all() as { kind: EntityKind; id: number; name: string; stations: number; n: number; last: string; names: string }[]
  const oldest = one(`SELECT coalesce(max(julianday(?) - julianday(a.due)), 0) n FROM action a JOIN entry e ON e.id = a.entry_id WHERE ${LIVE} AND a.closed_on IS NULL AND a.due < ?`, now, now)
  return {
    now,
    stats: {
      total: count('1'), today: count('e.date = ?', now), week: count('e.date BETWEEN ? AND ?', w0, now), last_week: count('e.date BETWEEN ? AND ?', l0, addDays(w0, -1)),
      links: one(`SELECT count(*) n FROM (SELECT 1 FROM link k JOIN entry ea ON ea.id = k.a_id JOIN entry eb ON eb.id = k.b_id WHERE k.status = 'possible' AND ea.deleted_at IS NULL AND eb.deleted_at IS NULL GROUP BY k.a_id, k.b_id)`),
      month: count('e.date >= ?', m0), unverified: count(`e.date >= ? AND e.verification = 'Unverified'`, m0), fir: count(`e.date >= ? AND e.fir_no IS NOT NULL`, m0),
      drafts: one('SELECT count(*) n FROM entry WHERE deleted_at IS NULL AND draft = 1'), review: count('(e.review_on <= ? OR e.expires_on <= ?)', now, now)
    },
    actions: {
      open: act('a.closed_on IS NULL'), due_week: act('a.closed_on IS NULL AND a.due BETWEEN ? AND ?', now, addDays(now, 6)), overdue: act('a.closed_on IS NULL AND a.due < ?', now), oldest: Math.round(oldest),
      closed_month: act('a.closed_on >= ?', m0), closed_result: act(`a.closed_on >= ? AND a.result != 'No result'`, m0),
      by_team: group(`SELECT coalesce(t.name, 'Not assigned') name, count(*) n FROM action a JOIN entry e ON e.id = a.entry_id LEFT JOIN team t ON t.id = a.team_id WHERE ${LIVE} AND a.closed_on IS NULL GROUP BY 1 ORDER BY n DESC, 1`),
      by_result: group(`SELECT a.result name, count(*) n FROM action a JOIN entry e ON e.id = a.entry_id WHERE ${LIVE} AND a.closed_on >= ? GROUP BY 1 ORDER BY n DESC, 1`, m0),
      next: listActions(db, { state: 'open', limit: 8 }, now)
    },
    rising, across,
    by_category: group(`SELECT c.name name, count(*) n FROM entry e JOIN category c ON c.id = e.category_id WHERE ${LIVE} AND e.date >= ? GROUP BY 1 ORDER BY n DESC, 1`, m0),
    by_verification: group(`SELECT e.verification name, count(*) n FROM entry e WHERE ${LIVE} AND e.date >= ? GROUP BY 1`, m0),
    most: ([...ENTITY_KINDS, 'location'] as Kind[]).flatMap((k) => { const t = top(k); return t ? [{ kind: k, ...t }] : [] }),
    latest: listEntries(db, 8), recent: searchEntries(db, { from: w0 }),
    last_backup: (db.prepare(`SELECT value FROM setting WHERE key = 'last_backup'`).get() as { value: string } | undefined)?.value ?? null
  }
}

type EntityRow = { id: number; kind: EntityKind; name: string; alias: string | null; status: string | null; previous_cases: number | null; review_on: string | null; notes: string | null; protect: number }

// Everything recorded about one person, group, phone, vehicle, account, place or police station.
export function profile(db: DB, kind: Kind, id: number) {
  const f = profileFilter(kind, id), { sql, args } = filterSql(f), isEntity = (ENTITY_KINDS as string[]).includes(kind)
  const x = (isEntity ? db.prepare('SELECT * FROM entity WHERE id = ? AND kind = ?').get(id, kind) : kind === 'location' || kind === 'station' ? db.prepare(`SELECT id, name FROM ${kind} WHERE id = ?`).get(id) : undefined) as { id: number; name: string } | undefined
  if (!x) throw new Error('Not found.')
  const entries = searchEntries(db, f), ids = entries.map((e) => e.id)
  const head = db.prepare(`SELECT count(*) total, min(e.date) first, max(e.date) last FROM entry e WHERE ${LIVE}${sql}`).get(...args) as { total: number; first: string | null; last: string | null }
  // Seen with: every other shared detail on these entries, most often first.
  const seen = new Map<number, { id: number; kind: EntityKind; name: string; n: number }>()
  for (const e of entries) for (const y of entitiesOf(e)) if (!(isEntity && y.id === id)) seen.set(y.id, { id: y.id, kind: y.kind, name: y.name, n: (seen.get(y.id)?.n ?? 0) + 1 })
  const roles = [...new Set(entries.flatMap((e) => entitiesOf(e).filter((y) => y.id === id && y.role).map((y) => y.role!)))]
  const tally = (g: (e: PEntry) => string | null) => { const m = new Map<string, number>(); for (const e of entries) { const k = g(e); if (k) m.set(k, (m.get(k) ?? 0) + 1) } return [...m].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) }
  return {
    kind, id, name: x.name, entity: isEntity ? (x as EntityRow) : null, ...head, roles,
    seen: [...seen.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)), by_category: tally((e) => e.category), by_location: tally((e) => e.location),
    entries, links: listLinks(db, { status: 'confirmed', entry_ids: ids }), open_actions: ids.length ? listActions(db, { state: 'open', entry_ids: ids }).length : 0
  }
}

export const timeline = (db: DB, f: Filter = {}) => timelineOf(db, searchEntries(db, f))
