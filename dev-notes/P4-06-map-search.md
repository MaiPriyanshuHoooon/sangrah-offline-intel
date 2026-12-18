# P4-06 — Map search

**What:** one box that finds my locations, ~4 lakh towns and villages from the map pack, or a typed `lat, long`; a found place can be added to my locations.

## Algorithm
1. `scripts/places.mjs` reads place labels out of the pack once → `maps/places.json` (`[name, lat, lon, kindLetter]`, 14 MB, not in git).
2. On first focus the renderer fetches `map://pack/places.json` (cached in a module promise).
3. Each keystroke: `lat, long` regex first; else prefix matches beat substring matches, my locations first, then city > town > suburb > area > village > hamlet; top 8.
4. Picking a hit zooms the SVG view to it and drops a cross marker; the hint shows the MGRS and "Add to my locations".

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/MapView.tsx` | `MapSearch`, `goTo`, found marker, `p.xy()` |
| `src/renderer/App.tsx` | passes `reload` to the map |
| `scripts/places.mjs` | builds the place index |

## Key function
```ts
  const hits = useMemo<Hit[]>(() => {
    const t = q.trim().toLowerCase(); if (!t) return []
    const ll = /^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/.exec(t)
    if (ll && Math.abs(+ll[1]) <= 90 && Math.abs(+ll[2]) <= 180) return [{ name: `${(+ll[1]).toFixed(4)}, ${(+ll[2]).toFixed(4)}`, lat: +ll[1], lon: +ll[2], sub: 'Go to coordinates' }]
    const score = (n: string) => (n.toLowerCase().startsWith(t) ? 0 : n.toLowerCase().includes(t) ? 1 : 2)
    const mine = locs.filter((l) => l.lat != null && score(l.name) < 2).sort((a, b) => score(a.name) - score(b.name)).slice(0, 5)
      .map((l) => ({ name: l.name, lat: l.lat, lon: l.lon, sub: 'My locations', id: l.id }))
    const have = new Set(mine.map((m) => m.name.toLowerCase()))
    const rank = 'ctsnvh'
    const more = (places ?? []).filter((p) => score(p[0]) < 2 && !have.has(p[0].toLowerCase()))
      .sort((a, b) => score(a[0]) - score(b[0]) || rank.indexOf(a[3]) - rank.indexOf(b[3])).slice(0, 8 - mine.length)
      .map((p) => ({ name: p[0], lat: p[1], lon: p[2], sub: `${KIND[p[3]] ?? 'place'} · ${p[1].toFixed(2)}, ${p[2].toFixed(2)}` }))
    return [...mine, ...more]
  }, [q, places, locs])
```
`src/renderer/views/MapView.tsx`

## How to debug
- "Loading places…" stays: open `map://pack/places.json` in devtools; the file must sit in the maps folder next to the pack.
- Rebuild: `node scripts/places.mjs maps/india.pmtiles maps/places.json 12`.
