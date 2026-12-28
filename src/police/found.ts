import type Database from 'better-sqlite3-multiple-ciphers'
import { audit } from '../main/db.ts'
import { getFile, type Found } from '../main/attachments.ts'
import { detailsIn as allDetails, namesIn, numbersIn, type Detail } from '../main/details.ts'
import { LIVE, entityId } from './entries.ts'
import { linkEntry } from './links.ts'
import { ENTITY, keyOf, type EntityKind } from './shared.ts'

type DB = Database.Database

// ID numbers can go on the entry; the rest (address, amount…) is only shown. A partly hidden number (XXXX XXXX 1234) is only shown too.
const idKey = (d: Detail) => (['Aadhaar', 'PAN', 'Passport', 'Voter ID', 'Driving licence'].includes(d.label) ? keyOf('idno', `${d.label} ${d.value}`) : '')
export const detailsIn = (text: string) => allDetails(text).filter((d) => !idKey(d))

const flat = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@.]+/gu, ' ').trim()} `

// Numbers by their pattern, every name already in the register, and new names after "Name:", "Shri", "S/o"; not what the entry has, or what was ignored.
// ponytail: checks every known name per opened file; index words if registers pass ~100k names.
export function findIn(db: DB, fileId: number): Found[] {
  const f = getFile(db, fileId)
  if (!f.text) return []
  const all = db.prepare('SELECT id, kind, name, key, alias FROM entity').all() as { id: number; kind: EntityKind; name: string; key: string; alias: string | null }[]
  const byKey = new Map(all.map((x) => [`${x.kind}:${x.key}`, x])), hay = flat(f.text)
  const mine = new Set((db.prepare('SELECT entity_id id FROM entry_entity WHERE entry_id = ?').all(f.entry_id) as { id: number }[]).map((r) => r.id)), skipped = new Set(JSON.parse(f.skipped) as string[])
  const hits = new Map<string, { kind: EntityKind; name: string; id?: number }>()
  for (const { kind, key } of numbersIn(f.text)) { const x = byKey.get(`${kind}:${key}`); hits.set(`${kind}:${key}`, { kind, name: x?.name ?? key, id: x?.id }) }
  for (const d of allDetails(f.text)) { const key = idKey(d), x = byKey.get(`idno:${key}`); if (key) hits.set(`idno:${key}`, { kind: 'idno', name: x?.name ?? `${d.label} ${d.value}`, id: x?.id }) }
  for (const x of all) {
    if (x.kind === 'phone' || x.kind === 'vehicle' || x.kind === 'idno') continue
    if ([x.name, ...(x.alias ?? '').split(',')].some((n) => n.trim().length >= 3 && hay.includes(flat(n)))) hits.set(`${x.kind}:${x.key}`, x)
  }
  // New names, unless one is already known under that name or as an alias.
  const known = new Set(all.flatMap((x) => [x.name, ...(x.alias ?? '').split(',')]).map(flat))
  for (const name of namesIn(f.text)) if (!known.has(flat(name))) hits.set(`person:${keyOf('person', name)}`, { kind: 'person', name })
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
