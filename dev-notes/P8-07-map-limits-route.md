# P8-07 — Station limits and suspected route

**What:** Police station limits and a dated route drawn on the offline map.

## Algorithm
1. Limits come from a GeoJSON file chosen in Settings, Police stations.
2. The route joins the places of one person or vehicle in date order. It is not a real road path.
3. Limits are off at first; turning them on zooms to them (see P8-13).

## Files changed
| File | Change |
|---|---|
| `src/police/stations.ts` | file import |
| `src/police/views/Map.tsx` | limits and route |
| `src/renderer/views/Basemap.tsx` | fix: background follows the current view after a resize |

## Key function
```ts
export function importLimits(db: Database.Database, text: string) {
  let g: { features?: { properties?: Record<string, unknown>; geometry?: { type: string; coordinates: unknown } }[] }
  try { g = JSON.parse(text) } catch { throw new Error('This file is not GeoJSON.') }
  if (!Array.isArray(g?.features)) throw new Error('This file is not GeoJSON.')
  const okRing = (r: unknown): r is Ring => Array.isArray(r) && r.length >= 4 && r.every((p) => Array.isArray(p) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90)
  let set = 0, added = 0, skipped = 0
  db.transaction(() => {
    for (const f of g.features!) {
      const props = Object.fromEntries(Object.entries(f.properties ?? {}).map(([k, v]) => [k.toLowerCase(), v])), prop = (ks: string[]) => { const v = ks.map((k) => props[k]).find((x) => typeof x === 'string' && x.trim()); return v ? String(v).trim().slice(0, 120) : '' }
      const c = f.geometry?.coordinates as unknown[], rings = (f.geometry?.type === 'Polygon' ? [c?.[0]] : f.geometry?.type === 'MultiPolygon' ? c.map((p) => (p as unknown[])?.[0]) : []).filter(okRing).map((r) => r.map((p) => [p[0], p[1]]))
      const name = prop(NAME)
      if (!name || !rings.length) { skipped++; continue }
      let id = (db.prepare('SELECT id FROM station WHERE name = ? COLLATE NOCASE AND parent_id IS NOT NULL').get(name) as { id: number } | undefined)?.id
      if (!id) {
        const d = prop(DIST) || 'Other stations'
        const parent = (db.prepare('SELECT id FROM station WHERE name = ? COLLATE NOCASE AND parent_id IS NULL').get(d) as { id: number } | undefined)?.id ?? db.prepare('INSERT INTO station (name) VALUES (?)').run(d).lastInsertRowid
        id = Number(db.prepare('INSERT INTO station (name, parent_id) VALUES (?, ?)').run(name, parent).lastInsertRowid); added++
      }
      db.prepare('UPDATE station SET boundary = ? WHERE id = ?').run(JSON.stringify(rings), id); set++
    }
    audit(db, 'list_limits', 'station', undefined, { name: `${set} police station limits` })
  })()
  return { set, added, skipped }
}
```
`src/police/stations.ts:8`

## How to debug
- Limits missing: the file needs a `name` or `ps_name` property per area.
- Pins and background apart: check `now.current` in `Basemap.tsx`.
- the check that covers it: `tests/police.test.ts`
