import type Database from 'better-sqlite3-multiple-ciphers'
import { audit } from '../main/db.ts'
import { getFile, type Found } from '../main/attachments.ts'
import { LIVE, entityId } from './entries.ts'
import { linkEntry } from './links.ts'
import { ENTITY, keyOf, type EntityKind } from './shared.ts'

type DB = Database.Database

// State codes on number plates (XX = the sample data); without them "ON 27 DEC 2026" looks like a vehicle.
const STATES = 'AN|AP|AR|AS|BR|CG|CH|DD|DL|DN|GA|GJ|HP|HR|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|OR|PB|PY|RJ|SK|TG|TN|TR|TS|UK|UP|UA|WB|XX'
const PATTERNS: [EntityKind, RegExp][] = [
  ['phone', /(?<![\dX])(?:\+?91[ -]?|0)?[6-9][\dX]{4}[ -]?[\dX]{5}(?![\dX])/g],
  ['phone', /(?<=IMEI\D{0,12})\d{15}(?!\d)/gi],
  ['vehicle', new RegExp(`(?<![A-Z0-9])(?:${STATES})[ -]?\\d{1,2}[ -]?(?!(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\\b)[A-Z]{0,3}[ -]?\\d{4}(?!\\d)`, 'g')],
  ['vehicle', /(?<!\d)\d{2}[ -]?BH[ -]?\d{4}[ -]?[A-Z]{1,2}(?![A-Z0-9])/g],
  ['account', /(?<![\w.@-])[\w.-]{2,}@[a-z]{2,}(?![\w.-])/gi] // UPI: no dot after the @, so not an email
]

// Phones, vehicles and UPI IDs in a text, in one spelling. A number cut by a line end is joined in a second pass.
export function numbersIn(text: string) {
  const out = new Map<string, { kind: EntityKind; key: string }>()
  for (const t of [text, text.replace(/([\dX])[ \t]*\n[ \t]*(?=[\dX])/g, '$1')]) {
    for (const [kind, re] of PATTERNS) for (const [m] of t.matchAll(re)) { const key = keyOf(kind, m); if (key) out.set(`${kind}:${key}`, { kind, key }) }
  }
  return [...out.values()]
}

const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@.]+/gu, ' ').trim()} `

// Numbers by their pattern, plus every name already in the register; not what the entry has, or what was ignored.
// ponytail: checks every known name per opened file; index words if registers pass ~100k names.
export function findIn(db: DB, fileId: number): Found[] {
  const f = getFile(db, fileId)
  if (!f.text) return []
  const all = db.prepare('SELECT id, kind, name, key, alias FROM entity').all() as { id: number; kind: EntityKind; name: string; key: string; alias: string | null }[]
  const byKey = new Map(all.map((x) => [`${x.kind}:${x.key}`, x])), hay = flat(f.text)
  const mine = new Set((db.prepare('SELECT entity_id id FROM entry_entity WHERE entry_id = ?').all(f.entry_id) as { id: number }[]).map((r) => r.id)), skipped = new Set(JSON.parse(f.skipped) as string[])
  const hits = new Map<string, { kind: EntityKind; name: string; id?: number }>()
  for (const { kind, key } of numbersIn(f.text)) { const x = byKey.get(`${kind}:${key}`); hits.set(`${kind}:${key}`, { kind, name: x?.name ?? key, id: x?.id }) }
  for (const x of all) {
    if (x.kind === 'phone' || x.kind === 'vehicle') continue
    if ([x.name, ...(x.alias ?? '').split(',')].some((n) => n.trim().length >= 3 && hay.includes(flat(n)))) hits.set(`${x.kind}:${x.key}`, x)
  }
  const also = db.prepare(`SELECT e.sno FROM entry_entity ee JOIN entry e ON e.id = ee.entry_id WHERE ee.entity_id = ? AND e.id != ? AND ${LIVE} ORDER BY e.date DESC LIMIT 4`)
  return [...hits.values()].filter((h) => !(h.id && mine.has(h.id)) && !skipped.has(`${h.kind}:${h.name}`))
    .map((h) => ({ kind: h.kind, label: ENTITY[h.kind], name: h.name, also: h.id ? (also.all(h.id, f.entry_id) as { sno: string }[]).map((r) => r.sno) : [] }))
}

// Confirmed by the operator: put it on the entry and look for links again.
export function addFound(db: DB, fileId: number, kind: EntityKind, name: string) {
  const f = getFile(db, fileId)
  if (!(kind in ENTITY) || !keyOf(kind, name)) throw new Error('Not in the right format.')
  db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO entry_entity (entry_id, entity_id) VALUES (?, ?)').run(f.entry_id, entityId(db, { kind, name }))
    audit(db, 'entry_found', 'entry', f.entry_id, { name, from: f.name })
  })()
  return linkEntry(db, f.entry_id).length
}
