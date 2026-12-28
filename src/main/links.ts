import type Database from 'better-sqlite3-multiple-ciphers'
import { km } from './entries.ts'
import { audit } from './db.ts'

type DB = Database.Database

// Order = order of the reasons shown. The first five are the police edition's shared details.
export const RULES = ['person', 'phone', 'vehicle', 'account', 'idno', 'gang', 'location', 'formation', 'arm', 'appointment', 'words', 'mo', 'tags', 'source', 'manual'] as const
export type Rule = (typeof RULES)[number]

const STOP = new Set('with from near along towards that this have been were area seen approx about into over sent first light pers between'.split(' '))
export const words = (s: string | null) => new Set((s ?? '').toLowerCase().match(/\p{L}{4,}/gu)?.filter((w) => !STOP.has(w)))
export const tagSet = (s: string | null) => new Set((s ?? '').split(/[,;]/).map((t) => t.trim().toLowerCase()).filter(Boolean))
export const days = (a: string, b: string) => Math.round(Math.abs(Date.parse(a) - Date.parse(b)) / 864e5)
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
  return { km: Number(s.link_km), days: Number(s.link_days), min: Number(s.link_min ?? 1), rules: new Set(s.link_rules.split(',')) }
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
  const myAppts = new Set<string>(JSON.parse(me.appts)), myTags = tagSet(me.tags), myWords = words(me.input)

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
      const shared = (JSON.parse(o.appts) as string[]).filter((a) => myAppts.has(a))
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

  // One shared fact alone (say, same arms) is too weak: a pair needs link_min rules.
  for (const [k, h] of hits) if (h.rules.length < cfg.min) hits.delete(k)

  return saveHits(db, id, me.date, hits)
}

// Stores one row per rule for every hit, and returns them strongest first.
export function saveHits(db: DB, id: number, date: string, hits: Map<number, { o: { id: number; sno: string; date: string }; rules: Rule[]; reasons: string[] }>): Found[] {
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
  return [...hits.values()].sort((x, y) => y.rules.length - x.rules.length || x.o.id - y.o.id).map(({ o, rules, reasons }) => ({ id: o.id, sno: o.sno, rules, reasons, why: [...reasons, apart(days(date, o.date))].join(' · ') }))
}

export const STATUSES = ['possible', 'confirmed', 'rejected', 'later'] as const
export type Status = (typeof STATUSES)[number]

// Operator links a picked set: every pair is confirmed, with a 'manual' row so pairs no rule found still have one.
export function linkSelected(db: DB, ids: number[]) {
  const up = db.prepare(`INSERT INTO link (a_id, b_id, rule, reason, status, decided_at) VALUES (?, ?, 'manual', 'linked by operator', 'confirmed', datetime('now'))
    ON CONFLICT DO UPDATE SET status = 'confirmed', decided_at = datetime('now')`)
  const rest = db.prepare(`UPDATE link SET status = 'confirmed', decided_at = datetime('now') WHERE a_id = ? AND b_id = ?`)
  const u = [...new Set(ids)].sort((x, y) => x - y)
  db.transaction(() => {
    for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) { up.run(u[i], u[j]); rest.run(u[i], u[j]) }
    audit(db, 'link_confirmed', 'link', u[0], { ids: u, manual: true })
  })()
  return u.length * (u.length - 1) / 2
}

// Among picked entries: how many pairs exist and how many are confirmed (drives Link vs Unlink)
const among = (n: number) => `a_id IN (${'?,'.repeat(n).slice(0, -1)}) AND b_id IN (${'?,'.repeat(n).slice(0, -1)})`
export function selectionLinks(db: DB, ids: number[]) {
  const u = [...new Set(ids)]
  const { c } = db.prepare(`SELECT COUNT(DISTINCT a_id || '-' || b_id) c FROM link WHERE status = 'confirmed' AND ${among(u.length)}`).get(...u, ...u) as { c: number }
  return { pairs: u.length * (u.length - 1) / 2, linked: c }
}

// Unlink a picked set: confirmed pairs among them become rejected (decided "not related")
export function unlinkSelected(db: DB, ids: number[]) {
  const u = [...new Set(ids)]
  return db.transaction(() => {
    const n = db.prepare(`UPDATE link SET status = 'rejected', decided_at = datetime('now') WHERE status = 'confirmed' AND ${among(u.length)}`).run(...u, ...u).changes
    audit(db, 'link_rejected', 'link', Math.min(...u), { ids: u, manual: true })
    return n
  })()
}

// Decisions are per pair: every rule row of the pair moves together. 'possible' = undo.
export function setLinkStatus(db: DB, x: number, y: number, status: Status) {
  if (!STATUSES.includes(status)) throw new Error('Unknown status.')
  const [a, b] = x < y ? [x, y] : [y, x]
  db.transaction(() => {
    const prev = db.prepare('SELECT status FROM link WHERE a_id = ? AND b_id = ? LIMIT 1').get(a, b) as { status: Status } | undefined
    if (!prev) throw new Error('No such link.')
    db.prepare(`UPDATE link SET status = ?, decided_at = CASE WHEN ? = 'possible' THEN NULL ELSE datetime('now') END WHERE a_id = ? AND b_id = ?`).run(status, status, a, b)
    audit(db, status === 'possible' ? 'link_undo' : `link_${status}`, 'link', a, { a, b, from: prev.status })
  })()
}

const SIDE = (s: 'a' | 'b') => `e${s}.sno ${s}_sno, e${s}.date ${s}_date, e${s}.input ${s}_input, l${s}.name ${s}_location`
type PairRow = Record<`${'a' | 'b'}_${'sno' | 'date' | 'input' | 'location'}`, string> & { a_id: number; b_id: number; status: Status; decided_at: string | null; rules: string; reasons: string }
export type Pair = ReturnType<typeof toPair>

const toPair = (r: PairRow) => {
  const rules = JSON.parse(r.rules) as Rule[], reasons = JSON.parse(r.reasons) as string[]
  const order = rules.map((_, i) => i).sort((i, j) => RULES.indexOf(rules[i]) - RULES.indexOf(rules[j]))
  const side = (s: 'a' | 'b') => ({ id: r[`${s}_id`], sno: r[`${s}_sno`], date: r[`${s}_date`], location: r[`${s}_location`], input: r[`${s}_input`] })
  return {
    a: side('a'), b: side('b'), status: r.status, decided_at: r.decided_at, rules: order.map((i) => rules[i]), reasons: order.map((i) => reasons[i]),
    why: [...order.map((i) => reasons[i]), apart(days(r.a_date, r.b_date))].join(' · ')
  }
}

// One item per pair with all its reasons. decided = history, newest decision first; else the review queue, most rules first.
export function listLinks(db: DB, o: { decided?: boolean; status?: Status; entry_id?: number; entry_ids?: number[]; limit?: number } = {}) {
  const w = o.status ? 'l.status = ?' : o.decided ? `l.status != 'possible'` : `l.status = 'possible'`
  const args: unknown[] = o.status ? [o.status] : []
  let forEntry = ''
  if (o.entry_id) { forEntry = ' AND ? IN (l.a_id, l.b_id)'; args.push(o.entry_id) }
  // A list of ids goes in as one JSON parameter.
  if (o.entry_ids) { forEntry += ' AND (l.a_id IN (SELECT value FROM json_each(?)) OR l.b_id IN (SELECT value FROM json_each(?)))'; args.push(JSON.stringify(o.entry_ids), JSON.stringify(o.entry_ids)) }
  const rows = db.prepare(`SELECT l.a_id, l.b_id, max(l.status) status, max(l.decided_at) decided_at,
      json_group_array(l.rule) rules, json_group_array(l.reason) reasons, ${SIDE('a')}, ${SIDE('b')}
    FROM link l JOIN entry ea ON ea.id = l.a_id JOIN entry eb ON eb.id = l.b_id
    LEFT JOIN location la ON la.id = ea.location_id LEFT JOIN location lb ON lb.id = eb.location_id
    WHERE ea.deleted_at IS NULL AND eb.deleted_at IS NULL AND ${w}${forEntry}
    GROUP BY l.a_id, l.b_id
    ORDER BY ${o.decided || o.status ? 'max(l.decided_at) DESC' : 'count(*) DESC, max(eb.date) DESC'}, l.a_id DESC LIMIT ?`).all(...args, o.limit ?? 200) as PairRow[]
  return rows.map(toPair)
}
