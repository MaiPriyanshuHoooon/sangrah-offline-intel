import type Database from 'better-sqlite3-multiple-ciphers'
import { km } from '../main/entries.ts'
import { days, linkSettings, saveHits, tagSet, words, type Found, type Rule } from '../main/links.ts'
import { LIVE } from './entries.ts'
import { ENTITY_KINDS, type EntityKind } from './shared.ts'

type DB = Database.Database
type Cand = { id: number; sno: string; date: string; input: string; location_id: number; loc: string; lat: number | null; lon: number | null; mo_id: number | null; mo: string | null; tags: string | null; source_code: string | null }
type Ent = { id: number; kind: EntityKind; name: string; alias: string | null }

const CAND = `SELECT e.id, e.sno, e.date, e.input, e.location_id, l.name loc, l.lat, l.lon, e.mo_id, m.name mo, e.tags, e.source_code
  FROM entry e LEFT JOIN location l ON l.id = e.location_id LEFT JOIN mo m ON m.id = e.mo_id WHERE ${LIVE}`
const names = (x: { name: string; alias: string | null }) => [x.name, ...(x.alias ?? '').split(',')].map((s) => s.trim().toLowerCase()).filter(Boolean)

// One shared person, phone, vehicle, account, ID number or gang is a possible link on its own, whatever the dates.
// Place, method, words, tags and source only add weight: without a shared detail a pair needs link_min of them within ±link_days.
export function linkEntry(db: DB, id: number): Found[] {
  const cfg = linkSettings(db), on = (r: Rule) => cfg.rules.has(r)
  const me = db.prepare(`${CAND} AND e.id = ?`).get(id) as Cand | undefined
  if (!me) return [] // deleted, or still a draft
  const others = new Map<number, Cand>(), hits = new Map<number, { o: Cand; rules: Rule[]; reasons: string[]; strong: boolean }>()
  const hit = (o: Cand, rule: Rule, reason: string, strong = false) => {
    const h = hits.get(o.id) ?? { o, rules: [], reasons: [], strong: false }, i = h.rules.indexOf(rule)
    if (i >= 0) h.reasons[i] += `, ${reason}`; else { h.rules.push(rule); h.reasons.push(reason) }
    h.strong ||= strong; hits.set(o.id, h)
  }

  const mine = db.prepare('SELECT x.id, x.kind, x.name, coalesce(ee.alias, x.alias) alias FROM entry_entity ee JOIN entity x ON x.id = ee.entity_id WHERE ee.entry_id = ?').all(id) as Ent[]
  const withEntity = db.prepare(`${CAND} AND e.id != ? AND e.id IN (SELECT entry_id FROM entry_entity WHERE entity_id = ?)`)
  const mark = (entity: number, rule: EntityKind, reason: string) => { for (const o of withEntity.all(id, entity) as Cand[]) { others.set(o.id, o); hit(o, rule, reason, true) } }
  for (const k of ENTITY_KINDS) if (on(k)) for (const x of mine.filter((m) => m.kind === k)) mark(x.id, k, `same ${k === 'gang' ? 'group' : k === 'idno' ? 'ID number' : k} (${x.name})`)
  // A person known by a name or alias another person also has: "B" may be Person A.
  // ponytail: scans every person per save; index the aliases if registers pass ~100k people.
  const people = on('person') ? mine.filter((m) => m.kind === 'person') : []
  if (people.length) {
    const all = db.prepare(`SELECT x.id, x.name, x.alias FROM entity x WHERE x.kind = 'person'`).all() as Ent[]
    for (const p of people) {
      const n = new Set(names(p))
      for (const x of all) { const same = x.id !== p.id && names(x).find((a) => n.has(a)); if (same) mark(x.id, 'person', `shared name or alias “${same}” (${p.name} – ${x.name})`) }
    }
  }

  const win = [me.date, `-${cfg.days} days`, me.date, `+${cfg.days} days`]
  for (const o of db.prepare(`${CAND} AND e.id != ? AND e.date BETWEEN date(?, ?) AND date(?, ?)`).all(id, ...win) as Cand[]) others.set(o.id, o)
  const myWords = words(me.input), myTags = tagSet(me.tags)
  for (const o of others.values()) {
    if (on('location')) {
      if (o.location_id === me.location_id) hit(o, 'location', `same place (${me.loc})`)
      else if (me.lat != null && me.lon != null && o.lat != null && o.lon != null) { const d = km(me as never, o as never); if (d <= cfg.km) hit(o, 'location', `${Math.round(d * 1000)} m apart (${me.loc} – ${o.loc})`) }
    }
    if (on('words')) { const s = [...words(o.input)].filter((w) => myWords.has(w)).sort((x, y) => y.length - x.length); if (s.length >= 2) hit(o, 'words', `both mention ${s.slice(0, 3).map((w) => `‘${w}’`).join(', ')}`) }
    if (on('mo') && me.mo_id && o.mo_id === me.mo_id) hit(o, 'mo', `same method (${me.mo})`)
    if (on('tags')) { const s = [...tagSet(o.tags)].filter((t) => myTags.has(t)); if (s.length) hit(o, 'tags', `shared tag ${s.map((t) => `‘${t}’`).join(', ')}`) }
    if (on('source') && me.source_code && o.source_code === me.source_code) hit(o, 'source', `same source (${me.source_code})`)
  }
  for (const [k, h] of hits) if (!h.strong && (h.rules.length < cfg.min || days(me.date, h.o.date) > cfg.days)) hits.delete(k)
  return saveHits(db, id, me.date, hits)
}
