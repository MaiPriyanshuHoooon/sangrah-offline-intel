# P8-09 — Sample data

**What:** Made-up entries for trying an empty register.

## Algorithm
1. The dashboard offers it only while the register is empty.
2. A SAMPLE DATA label stays on top afterwards.

## Files changed
| File | Change |
|---|---|
| `src/police/demo.ts` | rows, places, limits |

## Key function
```ts
export function addDemo(db: Database.Database) {
  const id = (t: string, name: string) => (db.prepare(`SELECT id FROM ${t} WHERE name = ?`).get(name) as { id: number } | undefined)?.id
  const need = (kind: Parameters<typeof addListItem>[1], t: string, name: string, more = {}) => id(t, name) ?? addListItem(db, kind, { name, ...more })
  const district = need('station', 'station', 'District X')
  for (const [n, b] of STATIONS) { const s = need('station', 'station', n, { parent_id: district }); db.prepare('UPDATE station SET boundary = ? WHERE id = ?').run(b, s); need('team', 'team', n) }
  for (const [n, dy, dx] of PLACES) need('location', 'location', n, { lat: LAT + dy, lon: LON + dx })
  need('gang', 'entity', 'Group 1'); need('gang', 'entity', 'Outfit X')
  const src = (n: string) => id('source_type', n) ?? null, now = today()
  let made = 0
  for (const [ago, cat, place, input, entities, more, act] of [...ROWS].sort((a, b) => b[0] - a[0])) {
    const { mo, ...rest } = (more ?? {}) as Partial<PDraft> & { mo?: number }
    const d: PDraft = {
      date: addDays(now, -ago), occurred_on: addDays(now, -ago), category_id: id('category', cat)!, input, location_id: id('location', place)!, station_id: id('station', AT[place] ?? 'PS Town A'),
      mo_id: mo ? id('mo', 'Concealed in vehicle') : null, source_type_id: src(made % 2 ? 'Informer' : 'Beat report'), source_code: made % 2 ? 'S-014' : null, review_on: addDays(now, ago > 10 ? -1 : 90), entities, ...rest,
      action: act ? { task: act[0], team_id: id('team', act[1]), due: addDays(now, act[2]) } : null
    }
    const r = createEntry(db, d, true)
    if (!r.ok) continue
    made++; linkEntry(db, r.id)
    if (act?.[3]) closeAction(db, listActions(db, { entry_id: r.id })[0].id, act[3])
  }
  // A few links already decided, so profiles show both kinds.
  for (const l of listLinks(db)) if (l.rules.includes('vehicle') || l.rules.includes('phone')) setLinkStatus(db, l.a.id, l.b.id, 'confirmed')
  const a = id('entity', 'Person A'); if (a) updateEntity(db, a, { alias: 'B', status: 'On bail', previous_cases: 2, review_on: addDays(now, 90) })
  db.prepare(`INSERT OR REPLACE INTO setting VALUES ('demo', '1')`).run()
  return made
}
```
`src/police/demo.ts:37`

## How to debug
- Nothing loads: `canDemo()` in `src/main/index.ts` needs an empty register.
- the check that covers it: `tests/police.test.ts`
