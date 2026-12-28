# P8-24 — Found in this file

**What:** phones, IMEI, vehicles, UPI IDs and names already in the register are suggested; the operator confirms or ignores. Police only.

## Algorithm
1. Patterns find the numbers; a second pass joins a number cut by a line end.
2. Names and aliases already in the register are looked up in the text.
3. What the entry has, or what was ignored, is left out. "Also in" lists other entries with it.
4. Confirm adds it to the entry, writes the audit log and runs the link rules again.

## Files changed
| File | Change |
|---|---|
| `src/police/found.ts` | patterns, suggestions, confirm |
| `src/renderer/views/Files.tsx` | Confirm and Ignore |
| `src/police/views/EntryForm.tsx` | an open form takes the confirmed detail too |

## Key function
```ts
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
```
`src/police/found.ts:33`

## How to debug
- try a text: `numbersIn('...')`
- New names that are not in the register are not suggested
- check: `tests/police.test.ts` (police files)
