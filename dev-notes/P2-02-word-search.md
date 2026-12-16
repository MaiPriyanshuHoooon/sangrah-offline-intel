# P2-02 — FTS5 word search

## Algorithm
1. `entry_fts` (FTS5, from Phase 0) indexes input, tags, remarks, source and stays in sync by triggers.
2. Typed text → words only, each as a quoted prefix term (`"move"*`), so `MOVE "` can't crash the query and 'mov' finds 'movement'.
3. With text, results are ordered by FTS5 `rank` (bm25: best match first).
4. The box waits 200 ms after the last key before searching.

## Files changed
| File | Change |
|---|---|
| `src/main/entries.ts` | ftsQuery, searchEntries |
| `src/renderer/views/Register.tsx` | debounced search box |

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
- If a word isn't found: `SELECT * FROM entry_fts WHERE entry_fts MATCH '"word"*'` in a DB shell (with the key).

**Changed in P7-04:** ranking now joins the FTS matches once (`JOIN (SELECT rowid fid, rank frank FROM entry_fts WHERE entry_fts MATCH ?) f`) and orders by `f.frank`. The per-row subquery above took 1.5 s at 10k entries. See [P7-04](P7-04-performance.md).
