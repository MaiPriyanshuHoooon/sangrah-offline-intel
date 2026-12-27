# P8-04 — Search and link chart

**What:** Finds entries on any detail and draws what the result is connected to.

## Algorithm
1. Filters become SQL in `filterSql`; part of a name or number is enough.
2. The middle of the chart is the searched name, else the most common one.
3. Solid line: same entry or a confirmed link. Dashed: possible link only.
4. Ten boxes at most; clicking one puts it in the middle.

## Files changed
| File | Change |
|---|---|
| `src/police/views/Register.tsx` | filters and list |
| `src/police/views/Chart.tsx` | chart |

## Key function
```ts
export function filterSql(f: Filter) {
  const w: string[] = [], a: unknown[] = []
  const add = (sql: string, ...v: unknown[]) => { w.push(sql); a.push(...v) }
  const t = f.text?.trim(), q = t && ftsQuery(t)
  if (t && q) {
    const has = `%${t}%`, name = (tbl: string, col: string) => `e.${col} IN (SELECT id FROM ${tbl} WHERE name LIKE ?)`
    add(`(e.id IN (SELECT rowid FROM entry_fts WHERE entry_fts MATCH ?) OR e.sno LIKE ? OR replace(e.sno, '-', '') LIKE ? OR e.date LIKE ? OR ${name('location', 'location_id')} OR ${name('station', 'station_id')} OR ${name('category', 'category_id')} OR ${name('mo', 'mo_id')}
      OR e.id IN (SELECT ee.entry_id FROM entry_entity ee JOIN entity x ON x.id = ee.entity_id WHERE ${likeEntity}))`, q, `${t}%`, `${t}%`, `${t}%`, has, has, has, has, ...likeArgs(t))
  }
  if (f.from) add('e.date >= ?', f.from)
  if (f.to) add('e.date <= ?', f.to)
  for (const k of ['location_id', 'category_id', 'mo_id', 'source_type_id', 'verification', 'priority'] as const) if (f[k]) add(`e.${k} = ?`, f[k])
  if (f.station_id) add('e.station_id IN (SELECT id FROM station WHERE id = ? OR parent_id = ?)', f.station_id, f.station_id) // a district covers its stations
  if (f.category_ids?.length) add('e.category_id IN (SELECT value FROM json_each(?))', JSON.stringify(f.category_ids))
  if (f.entity_id) add('e.id IN (SELECT entry_id FROM entry_entity WHERE entity_id = ?)', f.entity_id)
  for (const k of Object.keys(ENTITY) as EntityKind[]) if (f[k]?.trim()) add(`e.id IN (SELECT ee.entry_id FROM entry_entity ee JOIN entity x ON x.id = ee.entity_id WHERE x.kind = ? AND ${likeEntity})`, k, ...likeArgs(f[k]!))
  if (f.review) add('(e.review_on <= ? OR e.expires_on <= ?)', today(), today())
  return { sql: w.map((x) => ` AND ${x}`).join(''), args: a }
}
```
`src/police/entries.ts:159`

## How to debug
- Wrong middle box: log `hit` in `Chart.tsx`.
- Line dashed by mistake: check the link's `status`.
- the check that covers it: `tests/police.test.ts`
