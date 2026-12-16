import type Database from 'better-sqlite3-multiple-ciphers'
import { km } from './entries.ts'

type DB = Database.Database

export const RULES = ['location', 'formation', 'arm', 'appointment', 'words', 'tags', 'source'] as const
export type Rule = (typeof RULES)[number]

const STOP = new Set('with from near along towards that this have been were area seen approx about into over sent first light pers between'.split(' '))
const words = (s: string | null) => new Set((s ?? '').toLowerCase().match(/\p{L}{4,}/gu)?.filter((w) => !STOP.has(w)))
const tagSet = (s: string | null) => new Set((s ?? '').split(/[,;]/).map((t) => t.trim().toLowerCase()).filter(Boolean))
const days = (a: string, b: string) => Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 864e5)
export const apart = (d: number) => d === 0 ? 'same day' : `${d} day${d > 1 ? 's' : ''} apart`

type Cand = {
  id: number; sno: string; date: string; location_id: number; loc: string; lat: number | null; lon: number | null
  formation_id: number; arm_id: number; arm: string; source: string | null; tags: string | null; input: string; appts: string
}

const CAND = `SELECT e.id, e.sno, e.date, e.location_id, l.name loc, l.lat, l.lon, e.formation_id, e.arm_id, ar.name arm, e.source, e.tags, e.input,
    (SELECT json_group_array(ap.name) FROM entry_appointment ea JOIN appointment ap ON ap.id = ea.appointment_id WHERE ea.entry_id = e.id) appts
  FROM entry e LEFT JOIN location l ON l.id = e.location_id LEFT JOIN arm ar ON ar.id = e.arm_id
  WHERE e.deleted_at IS NULL`

export function linkSettings(db: DB) {
  const s = Object.fromEntries((db.prepare(`SELECT key, value FROM setting WHERE key LIKE 'link_%'`).all() as { key: string; value: string }[]).map((r) => [r.key, r.value]))
  return { km: Number(s.link_km), days: Number(s.link_days), rules: new Set(s.link_rules.split(',')) }
}

export type Found = { id: number; sno: string; rules: Rule[]; reasons: string[]; why: string }

// Runs every enabled rule for one entry against live entries within ±link_days; stores one row per rule.
export function linkEntry(db: DB, id: number): Found[] {
  const cfg = linkSettings(db)
  const me = db.prepare(`${CAND} AND e.id = ?`).get(id) as Cand | undefined
  if (!me) return []
  const win = [me.date, `-${cfg.days} days`, me.date, `+${cfg.days} days`]
  const others = db.prepare(`${CAND} AND e.id != ? AND e.date BETWEEN date(?, ?) AND date(?, ?)`).all(id, ...win) as Cand[]
  const hits = new Map<number, { o: Cand; rules: Rule[]; reasons: string[] }>()
  const hit = (o: Cand, rule: Rule, reason: string) => {
    const h = hits.get(o.id) ?? { o, rules: [], reasons: [] }
    h.rules.push(rule); h.reasons.push(reason); hits.set(o.id, h)
  }
  const on = (r: Rule) => cfg.rules.has(r)

  // Formations above and below this one count as the same tree.
  const down = new Set((db.prepare(`WITH RECURSIVE d(id) AS (SELECT ? UNION ALL SELECT x.id FROM formation x JOIN d ON x.parent_id = d.id) SELECT id FROM d`).all(me.formation_id) as { id: number }[]).map((r) => r.id))
  const up = new Set((db.prepare(`WITH RECURSIVE u(id, p) AS (SELECT id, parent_id FROM formation WHERE id = ? UNION ALL SELECT f.id, f.parent_id FROM formation f JOIN u ON f.id = u.p) SELECT id FROM u`).all(me.formation_id) as { id: number }[]).map((r) => r.id))
  const fname = new Map((db.prepare('SELECT id, name FROM formation').all() as { id: number; name: string }[]).map((f) => [f.id, f.name]))
  const myAppts: string[] = JSON.parse(me.appts), myTags = tagSet(me.tags), myWords = words(me.input)

  // Words: FTS5 finds entries in the window that share any word, then keep those sharing 2+.
  const wordIds = new Set<number>()
  if (on('words') && myWords.size) {
    const q = `input : (${[...myWords].map((w) => `"${w}"`).join(' OR ')})`
    for (const r of db.prepare(`SELECT e.id FROM entry_fts JOIN entry e ON e.id = entry_fts.rowid WHERE entry_fts MATCH ? AND e.id != ? AND e.deleted_at IS NULL AND e.date BETWEEN date(?, ?) AND date(?, ?)`).all(q, id, ...win) as { id: number }[]) wordIds.add(r.id)
  }

  for (const o of others) {
    if (on('location')) {
      if (o.location_id === me.location_id) hit(o, 'location', `same location (${me.loc})`)
      else if (me.lat != null && me.lon != null && o.lat != null && o.lon != null) {
        const d = km(me as never, o as never)
        if (d <= cfg.km) hit(o, 'location', `within ${d.toFixed(1)} km (${me.loc} – ${o.loc})`)
      }
    }
    if (on('formation')) {
      if (o.formation_id === me.formation_id) hit(o, 'formation', `same formation (${fname.get(me.formation_id)})`)
      else if (down.has(o.formation_id)) hit(o, 'formation', `same formation tree (${fname.get(me.formation_id)} › ${fname.get(o.formation_id)})`)
      else if (up.has(o.formation_id)) hit(o, 'formation', `same formation tree (${fname.get(o.formation_id)} › ${fname.get(me.formation_id)})`)
    }
    if (on('arm') && o.arm_id === me.arm_id) hit(o, 'arm', `same arms (${me.arm})`)
    if (on('appointment')) {
      const shared = (JSON.parse(o.appts) as string[]).filter((a) => myAppts.includes(a))
      if (shared.length) hit(o, 'appointment', `both identify ${shared.join(', ')}`)
    }
    if (wordIds.has(o.id)) {
      const shared = [...words(o.input)].filter((w) => myWords.has(w)).sort((x, y) => y.length - x.length)
      if (shared.length >= 2) hit(o, 'words', `both mention ${shared.slice(0, 3).map((w) => `‘${w}’`).join(', ')}`)
    }
    if (on('tags')) {
      const shared = [...tagSet(o.tags)].filter((t) => myTags.has(t))
      if (shared.length) hit(o, 'tags', `shared tag ${shared.map((t) => `‘${t}’`).join(', ')}`)
    }
    if (on('source') && me.source?.trim() && o.source?.trim().toLowerCase() === me.source.trim().toLowerCase()) hit(o, 'source', `same source (${me.source.trim()})`)
  }

  // A new rule row takes the pair's earlier decision, if there is one.
  const ins = db.prepare(`INSERT OR IGNORE INTO link (a_id, b_id, rule, reason, status, decided_at)
    SELECT ?, ?, ?, ?, coalesce(max(status), 'possible'), max(decided_at) FROM link WHERE a_id = ? AND b_id = ? AND status != 'possible'`)
  db.transaction(() => {
    // Undecided rows are re-made, so an edit re-runs the rules.
    db.prepare(`DELETE FROM link WHERE status = 'possible' AND ? IN (a_id, b_id)`).run(id)
    for (const { o, rules, reasons } of hits.values()) {
      const [a, b] = id < o.id ? [id, o.id] : [o.id, id]
      rules.forEach((r, i) => ins.run(a, b, r, reasons[i], a, b))
    }
  })()
  // Strongest first: the pair matching the most rules.
  return [...hits.values()].sort((x, y) => y.rules.length - x.rules.length || x.o.id - y.o.id).map(({ o, rules, reasons }) => ({ id: o.id, sno: o.sno, rules, reasons, why: [...reasons, apart(days(me.date, o.date))].join(' · ') }))
}
