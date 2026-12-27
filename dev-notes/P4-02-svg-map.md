# P4-02 — Offline map (SVG, no tiles yet)

**What:** map of every location with lat/lon: category pins, heat, measure, draw area, time slider. No map pack needed; real tiles (P4-01) can sit under it later.

## Algorithm
1. Fit all locations into a 1000×600 box: lon × cos(mean lat), then one scale for both axes (equirectangular). `kmU` = km per SVG unit.
2. Pins spiral out around their location (angle k·2.4, radius 7+2.2k) so stacked entries stay clickable.
3. Heat = one radial-gradient circle per location, radius 40 + 14·count.
4. Measure: two clicks → haversine on the points' lat/lon. Draw area: shoelace area × kmU², entries inside by ray casting on their location point.
5. Time slider walks the distinct entry dates; play steps one date every 450 ms.
6. Grid and scale bar pick the smallest round km step (1…1000) that spans ≥130 / ≥50 units.

7. Zoom/pan move the view box (wheel zooms about the cursor, drag pans, clamped to the map); `--z` = view width / W keeps pins, labels and strokes the same size on screen.
8. `PickMap` (entry form) and `mapImage` (report Appx B: standalone paper-coloured SVG → data: URL) reuse the same `project()`.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/MapView.tsx` | Map view, `MiniMap` (profile extract, glides between places), projection |
| `src/renderer/App.tsx` | `map` route |

## Key function
```ts
// Equirectangular fit of all locations into the W×H box; kmU = km per SVG unit.
export function useProjection(locs: Loc[]) {
  return useMemo(() => {
    const pts = locs.filter((l) => l.lat != null && l.lon != null)
    if (!pts.length) return null
    const lat0 = pts.reduce((s, l) => s + l.lat, 0) / pts.length, k = Math.cos((lat0 * Math.PI) / 180)
    const xs = pts.map((l) => l.lon * k), ys = pts.map((l) => l.lat)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const s = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 0.01), (H - 2 * PAD) / Math.max(y1 - y0, 0.01))
    const ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2
    const at = new Map(pts.map((l) => [l.id, [ox + (l.lon * k - x0) * s, H - oy - (l.lat - y0) * s] as [number, number]]))
    return { at, pts, kmU: 111.32 / s, lonOf: (x: number) => ((x - ox) / s + x0) / k, latOf: (y: number) => (H - oy - y) / s + y0 }
  }, [locs])
}
```
`src/renderer/views/MapView.tsx`

## How to debug
- Pins missing: the location has no lat/lon (Settings → Locations), or `e.location_id` is not in `p.at`.
- Wrong distances: log `p.kmU` and compare with a known pair (Kargil–Leh ≈ 200 km).
- No unit test yet: pure maths lives in the component; move `useProjection`'s body out if it needs one.

## Update: clusters and heat
- Zoomed out (`z > CLUSTER_Z = 0.12`): one `Cluster` per place, a ring split by category share (stroke-dasharray segments) with the count inside; click zooms to the place.
- Zoomed in: single pins (r 6/3.5); the fan-out radius is multiplied by `z` so pins stay at their place on screen.
- Heat: fixed `HEAT_KM = 25` km halo per place (never under ~10 px), size and opacity scale with count / busiest place. The header says so.

- Bug fixed: pin/ring positions were written with `toFixed(1)`. At zoom 14 the whole view is a fraction of one map unit wide, so pins snapped hundreds of px off (vanished) or onto each other (merged). Positions now go in unrounded.
- Bug fixed (c6f9a90): place labels sat a fixed 12 map units from the pin, so they drifted off when zoomed in. The offset is now `dx/dy` in `em`, so it scales with the label font.
- Same fix for the Measure km label (67fd6dc): centred on the line, lifted by `dy` in `em`.
