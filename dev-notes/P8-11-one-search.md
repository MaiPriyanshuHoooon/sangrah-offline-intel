# P8-11 — One search, Ctrl K over everything

**What:** The box at the top searches every field; Ctrl K also finds people, numbers and profiles.

## Algorithm
1. `filterSql` tests the typed text against every field, including grading, shared with, persons, actions and stations.
2. Commas separate terms that must all match: `Person A, narcotics`.
3. Ctrl K runs the same search and asks the edition's `find` for people, numbers and gangs.
4. Assigning an action finds its entry the same way, while typing (`a736071`); the list opens on click and reopens after a pick (`bc42e30`).

## Files changed
| File | Change |
|---|---|
| `src/police/entries.ts` | the search |
| `src/renderer/views/Palette.tsx` | Ctrl K |
| `src/police/views/Actions.tsx` | `EntryPick` |

## Key function
```ts
export function filterSql(f: Filter) {
  const w: string[] = [], a: unknown[] = []
  const add = (sql: string, ...v: unknown[]) => { w.push(sql); a.push(...v) }
  // Every field is searched. Commas separate terms that must all match: "Person A, narcotics".
  for (const t of (f.text ?? '').split(',').map((x) => x.trim())) {
    const q = t && ftsQuery(t); if (!q) continue
    const has = `%${t}%`, name = (tbl: string, col: string) => `e.${col} IN (SELECT id FROM ${tbl} WHERE name LIKE ?)`
    add(`(e.id IN (SELECT rowid FROM entry_fts WHERE entry_fts MATCH ?) OR e.sno LIKE ? OR replace(e.sno, '-', '') LIKE ? OR e.date LIKE ? OR e.occurred_on LIKE ?
      OR e.grading = upper(?) OR e.priority LIKE ? OR e.verification LIKE ? OR e.case_stage LIKE ? OR e.shared_with LIKE ? OR CAST(e.persons AS TEXT) = ?
      OR ${name('location', 'location_id')} OR ${name('category', 'category_id')} OR ${name('mo', 'mo_id')} OR ${name('source_type', 'source_type_id')}
      OR e.station_id IN (SELECT s.id FROM station s LEFT JOIN station d ON d.id = s.parent_id WHERE s.name LIKE ? OR d.name LIKE ?)
      OR e.id IN (SELECT ac.entry_id FROM action ac LEFT JOIN team tm ON tm.id = ac.team_id WHERE ac.task LIKE ? OR ac.outcome LIKE ? OR ac.result LIKE ? OR tm.name LIKE ?)
      OR e.id IN (SELECT ee.entry_id FROM entry_entity ee JOIN entity x ON x.id = ee.entity_id WHERE ${likeEntity} OR ee.role LIKE ? OR x.status LIKE ? OR x.notes LIKE ?))`,
      q, `${t}%`, `${t}%`, `${t}%`, `${t}%`, t, t, `${t}%`, has, has, t, has, has, has, has, has, has, has, has, has, has, ...likeArgs(t), t, has, has)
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
```
`src/police/entries.ts:159`

## How to debug
- Field not found: is its column in the big OR of `filterSql`?
- the check that covers it: `tests/police.test.ts`
