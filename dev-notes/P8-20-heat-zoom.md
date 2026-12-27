# P8-20 — Heat visible at street level

**What:** the heat on the map no longer disappears when zoomed in.

## Algorithm
1. The fade used to depend on how far the map was zoomed in from all of India, so at street level it reached nothing.
2. It now depends on the size of the heat circle on screen, passed to CSS as `--fade`.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/MapView.tsx` | sets `--fade` on the heat layer |
| `src/renderer/theme.css` | `.heats` uses it as opacity |

## Key function
```tsx
        <div className={`map-stage ${tiles ? 'tiled' : ''}`}>
          {pack && <Basemap pack={pack} p={p} vb={vb} onReady={() => setTiles(true)} onZoom={setMz} />}
          <svg ref={svg} className={`map mode-${mode} ${tool ? 'tooling' : ''} ${z < 1 ? 'zoomed' : ''}`} viewBox={vb.join(' ')} style={{ ['--z' as string]: z }} role="img" aria-label="Map of entry locations. Pinch to zoom, drag to pan."
            onClick={click} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <Base p={p} show={new Set(z > CLUSTER_Z ? groups.map((g) => g.ids[0]) : vis.map((e) => e.location_id!))} more={z > CLUSTER_Z ? new Map(groups.map((g) => [g.ids[0], g.ids.length - 1])) : undefined} />
            {extra?.shapes(p, vis, z)}
            <g className="heats" style={{ ['--fade' as string]: Math.min(1, (W / 8) * z * p.kmU / HEAT_KM) }}>{heat(p, vis, z)}</g>{/* fades only once a halo is wider than a quarter of the map */}
            {z > CLUSTER_Z && <g className="clus">{groups.map(({ ids, es, at, r }) => <Cluster key={ids[0]} x={at[0]} y={at[1]} es={es} places={ids.length} z={z} onClick={() => { if (tool) return; if (ids.length > 1 && r * p.kmU < 40) return showAll(ids.map((id) => { const l = lists.locations.find((x) => x.id === id)!; return [l.lat, l.lon] })); markPlace(ids[0]); const w = W * CLUSTER_Z * 0.8; setVb(fit([at[0] - w / 2, at[1] - (w * H) / W / 2, w])) }} />)}</g>}
            {z <= CLUSTER_Z && <g className="pins">{pins.map(({ e, x, y }) => {
```
`src/renderer/views/MapView.tsx:450`

## How to debug
- Inspect `.heats` and read `--fade`: it should stay above 0 at every zoom.
- Checked by hand in both editions at country, city and street zoom.
