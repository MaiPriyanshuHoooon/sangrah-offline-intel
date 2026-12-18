# P2-01 — Filter search on every field + sub-formations

## Algorithm
1. `searchEntries(f)` adds one `AND` clause per filter that is set (date range, location, arms, category, priority, appointment).
2. Formation uses a recursive CTE: the chosen formation plus every child, grandchild… (pick XIV Corps → its Divs and Bdes match too).
3. No text → newest date first. Max 500 rows.

## Files changed
| File | Change |
|---|---|
| `src/main/entries.ts` | searchEntries |
| `src/renderer/views/Register.tsx` | filter bar |

## Key function
```ts
export function searchEntries(db: DB, f: Filter = {}) {
  const w: string[] = [], a: unknown[] = []
  const add = (sql: string, ...v: unknown[]) => { w.push(sql); a.push(...v) }
  const q = f.text ? ftsQuery(f.text) : undefined
  if (q) add('e.id IN (SELECT rowid FROM entry_fts WHERE entry_fts MATCH ?)', q)
  if (f.from) add('e.date >= ?', f.from)
  if (f.to) add('e.date <= ?', f.to)
  for (const k of ['location_id', 'arm_id', 'category_id', 'priority'] as const) if (f[k]) add(`e.${k} = ?`, f[k])
  // A formation matches itself and everything under it.
  if (f.formation_id) add(`e.formation_id IN (WITH RECURSIVE sub(id) AS (SELECT ? UNION ALL SELECT x.id FROM formation x JOIN sub ON x.parent_id = sub.id) SELECT id FROM sub)`, f.formation_id)
  if (f.appointment_id) add('e.id IN (SELECT entry_id FROM entry_appointment WHERE appointment_id = ?)', f.appointment_id)
  const order = q ? '(SELECT rank FROM entry_fts WHERE entry_fts MATCH ? AND rowid = e.id), e.id DESC' : 'e.date DESC, e.id DESC'
  return db.prepare(`${SELECT}${w.map((x) => ` AND ${x}`).join('')} ORDER BY ${order} LIMIT 500`).all(...a, ...(q ? [q] : []))
}
```
`src/main/entries.ts:103`

## How to debug
- Check: `tests/foundation.test.ts` (formation 1 finds entries saved under its child 2).

## Update: one box searches every field
- `filterSql`: typed text = FTS on the input words OR S No / date prefix OR grid ref / priority OR the name (contains) of the place, formation, arm, category or any appointment. Each name is a subquery by id, so every caller (search, reports, timeline) gets it.
- The FTS rank is a LEFT JOIN, so non-word hits (null rank) are kept and listed first.
