# P4-01 — Map pack and tile basemap

**What:** real OpenStreetMap tiles (all India 68–97.5°E, 6–37°N, zoom 0–14, 2.6 GB; zoom 15 would be 5.4 GB) drawn under the SVG map, fully offline.

## Algorithm
1. The pack is one `.pmtiles` file in `maps/` (dev) or `C:\ProgramData\SANGRAH\maps` (installed). It is not in git; drop in a new file to change the area.
2. `map://pack/<file>` answers HTTP Range requests by reading only those bytes. `map://assets/...` serves the bundled fonts and sprites from `resources/map`.
3. In the renderer, the `pmtiles` protocol turns tile requests into byte ranges. MapLibre draws them with the Protomaps light/dark style.
4. The SVG map uses Web Mercator, so its view box converts to a lon/lat box (`lonOf`/`latOf`). MapLibre then calls `fitBounds` on that box every time the view box changes, so pins and tiles stay aligned.
5. MapLibre gets no input of its own (`interactive: false`). Zoom, pan, measure and draw stay in the SVG.

## Files changed
| File | Change |
|---|---|
| `src/main/mappack.ts` | scheme registration, `map://` handler, Range reads, CORS |
| `src/main/index.ts` | `map:pack` IPC, dev console forwarding |
| `src/renderer/views/Basemap.tsx` | MapLibre layer that follows the SVG view box |
| `src/renderer/views/MapView.tsx` | Mercator projection, Basemap under the SVG |
| `resources/map/` | Noto Sans glyph PBFs and sprites (14 MB) |

## Key function
```ts
function range(file: string, header: string | null) {
  const size = statSync(file).size
  const m = /bytes=(\d+)-(\d*)/.exec(header ?? '')
  const a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], size - 1) : size - 1
  const buf = Buffer.alloc(Math.max(0, b - a + 1)), fd = openSync(file, 'r')
  try { readSync(fd, buf, 0, buf.length, a) } finally { closeSync(fd) }
  return new Response(buf, { status: m ? 206 : 200, headers: { ...CORS, 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': String(buf.length), ...(m ? { 'Content-Range': `bytes ${a}-${b}/${size}` } : {}) } })
}
```
`src/main/mappack.ts`

## How to debug
- No tiles: in dev, renderer errors print as `[renderer]` in the terminal. CORS or Range failures show up there.
- Check the pack: `pmtiles show maps/india.pmtiles` (bounds, max zoom).
- Make a new area: `pmtiles extract https://build.protomaps.com/<date>.pmtiles maps/<area>.pmtiles --bbox=W,S,E,N --maxzoom=13`.
