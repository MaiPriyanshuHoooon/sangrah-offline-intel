# P8-13 — Full map, kept view, click for place

**What:** The map opens on the whole country, stays as it was left, and a click gives place, latitude and longitude.

## Algorithm
1. `useKept` holds the view, mark, limits and route in memory while the app runs.
2. A click marks the point and `nearest` names the closest village, town or saved place.
3. In the police edition, places that would overlap share one ring; clicking it zooms to them.
4. Station limits are off at first; turning them on, or picking a route, zooms to it.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/MapView.tsx` | view, mark, rings |
| `src/renderer/ui.tsx` | `useKept` |
| `src/police/views/Map.tsx` | limits and route |

## Key function
```ts
async function nearest(lat: number, lon: number, locs: Loc[]) {
  const k = Math.cos((lat * Math.PI) / 180), far = (a: number, b: number) => 111.32 * Math.hypot(a - lat, (b - lon) * k)
  let best: { name: string; kind: string; d: number } | undefined
  for (const l of locs) if (l.lat != null) { const d = far(l.lat, l.lon); if (!best || d < best.d) best = { name: l.name, kind: 'your places', d } }
  for (const [name, a, b, c] of await loadPlaces()) { const d = far(a, b); if (!best || d < best.d) best = { name, kind: KIND[c] ?? 'place', d } }
  if (!best || best.d > 50) return 'No named place within 50 km'
  return best.d < 0.05 ? best.name : `${best.d < 1 ? `${Math.round(best.d * 1000)} m` : `${best.d.toFixed(1)} km`} from ${best.name} (${best.kind})`
}
```
`src/renderer/views/MapView.tsx:247`

## How to debug
- Place name missing: `maps/places.json` is part of the map pack; without it only saved places are known.
- the check that covers it: by hand: click the map, leave the page and come back
