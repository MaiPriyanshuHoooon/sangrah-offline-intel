import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Entry, Lists } from '../../preload'
import { Empty, Ic, Seg, Skeleton, catKey, fmtDate, toast, useKept } from '../ui'
import { mgrs } from '../../shared/mgrs'
import Basemap, { style as mapStyle } from './Basemap'
import { Map as MlMap, Marker } from 'maplibre-gl'
import { today } from '../../shared/validate'
import cfg from '@edition/config'

const W = 1000, H = 600, PAD = 70
const HOME: [number, number, number, number] = [0, 0, W, H]
type Loc = Lists['locations'][number]

// Web Mercator fit of all locations into the W×H box, so the SVG lines up with the tile basemap; kmU = km per SVG unit at mid-latitude.
const mercY = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI
const latOfY = (y: number) => (Math.atan(Math.exp((y * Math.PI) / 180)) * 360) / Math.PI - 90
export function project(locs: Loc[]) {
  const pts = locs.filter((l) => l.lat != null && l.lon != null)
  if (!pts.length) return null
  const lat0 = pts.reduce((s, l) => s + l.lat, 0) / pts.length, k = Math.cos((lat0 * Math.PI) / 180)
  const xs = pts.map((l) => l.lon), ys = pts.map((l) => mercY(l.lat))
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const s = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 0.01), (H - 2 * PAD) / Math.max(y1 - y0, 0.01))
  const ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2
  const at = new Map(pts.map((l) => [l.id, [ox + (l.lon - x0) * s, H - oy - (mercY(l.lat) - y0) * s] as [number, number]]))
  return { at, pts, kmU: (111.32 * k) / s, xy: (lat: number, lon: number): [number, number] => [ox + (lon - x0) * s, H - oy - (mercY(lat) - y0) * s], lonOf: (x: number) => (x - ox) / s + x0, latOf: (y: number) => latOfY((H - oy - y) / s + y0) }
}
export const useProjection = (locs: Loc[]) => useMemo(() => project(locs), [locs])
type Proj = NonNullable<ReturnType<typeof project>>

// Map extract for the printed report: a standalone SVG in paper colours (no CSS variables), as a data: URL.
export function mapImage(locs: Loc[], entries: Entry[]) {
  const p = project(locs); if (!p) return undefined
  const used = new Set(entries.map((e) => e.location_id))
  const css = getComputedStyle(document.documentElement), col = (c: string) => css.getPropertyValue(`--cat-${catKey(c)}`).trim() || '#333'
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
  const gk = nice(p, 130), step = gk / p.kmU, bk = nice(p, 50), bar = bk / p.kmU
  let g = ''
  for (let x = step; x < W - 60; x += step) g += `<line x1="${x}" y1="0" x2="${x}" y2="${H}"/><text x="${x + 4}" y="14">${p.lonOf(x).toFixed(2)}°E</text>`
  for (let y = step; y < H; y += step) g += `<line x1="0" y1="${y}" x2="${W}" y2="${y}"/><text x="4" y="${y - 4}">${p.latOf(y).toFixed(2)}°N</text>`
  const labels = p.pts.filter((l) => used.has(l.id)).map((l) => { const [x, y] = p.at.get(l.id)!; return `<text class="l" x="${x + 12}" y="${y - 12}">${esc(l.name)}</text>` }).join('')
  const pins = pinXY(p, entries).map(({ e, x, y }) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="8" fill="#fff" stroke="${col(e.category)}" stroke-width="2"/><circle r="4.5" fill="${col(e.category)}"/></g>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><style>text{font:600 11px sans-serif;fill:#555}.l{font:600 13px sans-serif;fill:#111;paint-order:stroke;stroke:#fff;stroke-width:4px}line{stroke:#ddd}</style>
    <rect width="${W}" height="${H}" fill="#fff"/><g>${g}</g>${labels}${pins}
    <g transform="translate(${W - 40} 40)"><path d="M0 -16 L6 6 L0 2 L-6 6 Z" fill="#111"/><text x="-4" y="22">N</text></g>
    <g transform="translate(24 ${H - 32})"><rect width="${bar}" height="5" fill="#111"/><rect x="${bar}" width="${bar}" height="5" fill="#fff" stroke="#111"/><text y="-6">0</text><text x="${bar - 8}" y="-6">${bk}</text><text x="${bar * 2 - 8}" y="-6">${bk * 2} km</text></g></svg>`
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`
}

// Smallest round distance that spans at least `min` SVG units, so grid and scale fit any area size.
const nice = (p: Proj, min: number) => [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((k) => k / p.kmU >= min) ?? 1000

// Grid, scale bar, north arrow, place names.
// Only places with a visible entry get a label; the tiles name everything else.
function Base({ p, show, more }: { p: Proj; show?: Set<number>; more?: Map<number, number> }) { // more = other places sharing this one's ring
  const gk = nice(p, 130), step = gk / p.kmU, bk = nice(p, 50), bar = bk / p.kmU
  const lines = []
  for (let x = step; x < W - 60; x += step) lines.push(<g key={'x' + x}><line x1={x} y1={0} x2={x} y2={H} /><text x={x + 4} y={14}>{p.lonOf(x).toFixed(2)}°E</text></g>)
  for (let y = step; y < H; y += step) lines.push(<g key={'y' + y}><line x1={0} y1={y} x2={W} y2={y} /><text x={4} y={y - 4}>{p.latOf(y).toFixed(2)}°N</text></g>)
  return <>
    <defs><radialGradient id="heatG"><stop offset="0" style={{ stopColor: 'var(--heat)', stopOpacity: 0.42 }} /><stop offset=".55" style={{ stopColor: 'var(--heat)', stopOpacity: 0.12 }} /><stop offset="1" style={{ stopColor: 'var(--heat)', stopOpacity: 0 }} /></radialGradient></defs>
    <rect className="bgr" width={W} height={H} />
    <g className="grid">{lines}</g>
    <g className="north" transform={`translate(${W - 40} 40)`}><path d="M0 -16 L6 6 L0 2 L-6 6 Z" /><text x={-4} y={22}>N</text></g>
    <g className="scale" transform={`translate(24 ${H - 32})`}><rect width={bar} height={5} /><rect className="w" x={bar} width={bar} height={5} /><text y={-6}>0</text><text x={bar - 8} y={-6}>{bk}</text><text x={bar * 2 - 8} y={-6}>{bk * 2} km</text></g>
    <g className="lbls">{p.pts.filter((l) => !show || show.has(l.id)).map((l) => { const [x, y] = p.at.get(l.id)!; return <text key={l.id} className="lbl" x={x} y={y} dx="1em" dy="-1em">{l.name}{more?.get(l.id) ? ` +${more.get(l.id)} places` : ''}</text> })}</g>
  </>
}

const CLUSTER_Z = cfg.town ? 0.03 : 0.12 // zoomed out past this, places show one ring each instead of every pin
// Rings: one per place. In a town, places that would overlap at this zoom share one ring, placed on the busiest.
type Ring = { ids: number[]; es: Entry[]; at: [number, number]; r: number }
function rings(p: Proj, es: Entry[], z: number): Ring[] {
  const out: Ring[] = []
  for (const [id, xs] of [...groupBy(es)].sort((a, b) => b[1].length - a[1].length)) {
    const at = p.at.get(id); if (!at) continue
    const near = cfg.town ? out.find((o) => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < 26 * z) : undefined
    if (near) { near.ids.push(id); near.es.push(...xs); near.r = Math.max(near.r, Math.hypot(near.at[0] - at[0], near.at[1] - at[1])) }
    else out.push({ ids: [id], es: [...xs], at, r: 0 })
  }
  return out
}
const groupBy = (es: Entry[]) => { const m = new Map<number, Entry[]>(); for (const e of es) if (e.location_id != null) m.set(e.location_id, [...(m.get(e.location_id) ?? []), e]); return m }

// Pins spiral out around their location so stacked entries stay clickable.
function pinXY(p: Proj, es: Entry[], z = 1) {
  const seen = new Map<number, number>()
  return es.flatMap((e) => {
    const c = p.at.get(e.location_id!); if (!c) return []
    const k = (seen.get(e.location_id!) ?? 0) + 1; seen.set(e.location_id!, k)
    const r = (k === 1 ? 0 : 7 + k * 2.2) * z // screen-sized fan, so pins stay at their place when zoomed
    return [{ e, x: c[0] + Math.cos(k * 2.4) * r, y: c[1] + Math.sin(k * 2.4) * r }]
  })
}
// Heat = how many reports fall at each place: a fixed halo (never less than ~10 px), darker where more reports sit.
const HEAT_KM = cfg.heatKm, HEAT_TXT = HEAT_KM < 1 ? `${HEAT_KM * 1000} m` : `${HEAT_KM} km`
const heat = (p: Proj, es: Entry[], z = 1, cap = Infinity) => {
  const n = new Map<number, number>(); for (const e of es) n.set(e.location_id!, (n.get(e.location_id!) ?? 0) + 1)
  const max = Math.max(1, ...n.values()), r = Math.min(cap, Math.max(HEAT_KM / p.kmU, 10 * z))
  return [...n].flatMap(([id, c]) => { const at = p.at.get(id); return at ? [<circle key={id} className="heat" cx={at[0]} cy={at[1]} r={r * (1 + c / max)} style={{ opacity: 0.25 + 0.75 * (c / max) }} />] : [] })
}

// Overview marker: one per place, a ring split by category share, with the report count inside.
function Cluster({ x, y, es, places, z, onClick }: { x: number; y: number; es: Entry[]; places: number; z: number; onClick: () => void }) {
  const by = new Map<string, number>(); for (const e of es) by.set(e.category, (by.get(e.category) ?? 0) + 1)
  const r = 5 + Math.min(6, Math.sqrt(es.length) * 1.6), C = 2 * Math.PI * r
  const where = places > 1 ? `${es[0].location} and ${places - 1} more place${places > 2 ? 's' : ''}` : es[0].location
  let off = 0
  return (
    <g className="clu" transform={`translate(${x} ${y}) scale(${z})`} role="button" tabIndex={0} aria-label={`${where}: ${es.length} reports, zoom in`}
      onClick={(ev) => { ev.stopPropagation(); onClick() }} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && onClick()}>
      <title>{`${where} · ${es.length} report${es.length > 1 ? 's' : ''}\n${[...by].map(([c, n]) => `${c} ${n}`).join(' · ')}`}</title>
      <circle className="clu-bg" r={r + 2.5} />
      {[...by].map(([c, n]) => { const len = (n / es.length) * C, el = <circle key={c} className="clu-seg" data-cat={catKey(c)} r={r} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90)" />; off += len; return el })}
      {es.length > 1 && <text className="clu-n" dy=".35em">{es.length}</text>}
    </g>
  )
}

// Small read-only map on real tiles, centred on one location when given; `hi` lifts one entry's pin.
export function MiniMap({ locs, entries, focus, hi, sel, onPick }: { locs: Loc[]; entries: Entry[]; focus?: number; hi?: number; sel?: number; onPick?: (id: number) => void }) {
  const p = useProjection(locs), ref = useRef<SVGSVGElement>(null)
  const [pack, setPack] = useState<string | null>(null), [tiles, setTiles] = useState(false)
  useEffect(() => { window.api.mapPack().then(setPack) }, [])
  // a picked entry wins: zoom close to its place; else the profile's place; else everything
  const selLoc = sel != null ? entries.find((e) => e.id === sel)?.location_id : undefined
  const c = selLoc != null ? p?.at.get(selLoc) : focus != null ? p?.at.get(focus) : undefined, bw = selLoc != null ? W / 24 : 420
  const box = c ? [Math.max(0, Math.min(W - bw, c[0] - bw / 2)), Math.max(0, Math.min(H - (bw * H) / W, c[1] - (bw * H) / W / 2)), bw, (bw * H) / W] : [0, 0, W, H], vb = box.join(' ')
  // viewBox is driven here, not by React, so a re-render can't cut the glide short; with tiles it jumps so both stay aligned
  useEffect(() => {
    const s = ref.current; if (!s) return
    const cur = s.getAttribute('viewBox'), to = vb.split(' ').map(Number)
    if (!cur || pack || matchMedia('(prefers-reduced-motion: reduce)').matches) return void s.setAttribute('viewBox', vb)
    const from = cur.split(' ').map(Number), t0 = performance.now()
    let raf = 0
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 700), e = 1 - (1 - k) ** 3; s.setAttribute('viewBox', from.map((v, i) => v + (to[i] - v) * e).join(' ')); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [vb, pack])
  if (!p) return null
  const z = box[2] / W
  return (
    <div className={`map-stage mini-stage ${tiles ? 'tiled' : ''}`}>
      {pack && <Basemap pack={pack} p={p} vb={box} onReady={() => setTiles(true)} />}
      <svg ref={ref} className={`map mini minimap ${hi != null ? 'focusing' : ''}`} role="img" aria-label="Map extract" style={{ ['--z' as string]: z }}>
        <Base p={p} show={new Set(entries.map((e) => e.location_id!))} /><g className="heats">{heat(p, entries, z, W / 12)}</g>
        <g className="pins">{pinXY(p, entries, z).map(({ e, x, y }) => <g key={e.id} className={`pin ${e.id === hi ? 'hi' : ''}`} data-cat={catKey(e.category)} transform={`translate(${x} ${y}) scale(${z})`} onClick={() => onPick?.(e.id)}><circle className="pin-ring" r={6} /><circle className="pin-dot" r={3.5} /></g>)}</g>
      </svg>
    </div>
  )
}

// Location picker for the entry form: click a place on the map.
export function PickMap({ locs, value, onPick, onClose }: { locs: Loc[]; value?: number | null; onPick: (id: number) => void; onClose: () => void }) {
  const p = useProjection(locs)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [])
  return createPortal(<>
    <div className="scrim" onClick={onClose} />
    <div className="card pick-map" role="dialog" aria-label="Pick location on map">
      <header className="card-h"><h2>Pick location</h2><span className="card-meta">Click a place</span><span className="spacer" /><button className="btn sm icon ghost" aria-label="Close" onClick={onClose}><Ic n="x" /></button></header>
      {p ? <svg className="map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Locations">
        <Base p={p} />
        <g className="pins">{p.pts.map((l, i) => { const [x, y] = p.at.get(l.id)!; return (
          <g key={l.id} className={`pin pick ${value === l.id ? 'on' : ''}`} transform={`translate(${x} ${y})`} tabIndex={0} role="button" aria-label={l.name} style={{ animationDelay: `${Math.min(i, 20) * 15}ms` }}
            onClick={() => onPick(l.id)} onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && onPick(l.id)}><title>{l.name}</title><circle className="pin-ring" r={9} /><circle className="pin-dot" r={4.5} /></g>
        ) })}</g>
      </svg> : <Empty title="No mapped locations" body="Add latitude and longitude to locations in Settings first." />}
    </div>
  </>, document.body)
}

// Big picker on the same tiles as the Map module: fitted to your locations (no dots, only the dropped pin), pinch zooms, scroll pans; click drops a pin.
// Portalled to <body>: the page's reveal transform would otherwise trap a fixed dialog under the sidebar.
export function PickPoint({ pack, locs, at, onPick, onClose }: { pack: string; locs: Loc[]; at?: [number, number]; onPick: (lat: number, lon: number) => void; onClose: () => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<MlMap>(null), pin = useRef<Marker>(null)
  const [pt, setPt] = useState(at)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [])
  useEffect(() => {
    const dark = document.documentElement.dataset.theme === 'dark'
    const ok = locs.filter((l) => l.lat != null), lats = ok.map((l) => l.lat), lons = ok.map((l) => l.lon)
    const box: [[number, number], [number, number]] = ok.length ? [[Math.min(...lons) - 1, Math.min(...lats) - 1], [Math.max(...lons) + 1, Math.max(...lats) + 1]] : [[68, 6], [98, 37]]
    const m = new MlMap({ container: el.current!, style: mapStyle(pack, dark, false), bounds: box, fitBoundsOptions: { padding: 20 }, maxZoom: 16, attributionControl: false, doubleClickZoom: false, scrollZoom: false, dragRotate: false, pitchWithRotate: false })
    map.current = m
    if (at) m.jumpTo({ center: [at[1], at[0]], zoom: 11 })
    window.api.mapContext().then((c) => c && m.setStyle(mapStyle(pack, dark, true)))
    m.on('click', (e) => setPt([e.lngLat.lat, e.lngLat.lng]))
    // Same as the Map module: pinch (wheel + ctrl) zooms at the pointer, a plain two-finger scroll pans.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.ctrlKey) { const r = el.current!.getBoundingClientRect(); m.zoomTo(m.getZoom() - e.deltaY * 0.02, { around: m.unproject([e.clientX - r.left, e.clientY - r.top]), duration: 0 }) }
      else m.panBy([e.deltaX, e.deltaY], { duration: 0 })
    }
    el.current!.addEventListener('wheel', wheel, { passive: false })
    return () => m.remove()
  }, [pack])
  useEffect(() => {
    const m = map.current; if (!m || !pt) return
    ;(pin.current ??= new Marker({ color: getComputedStyle(document.documentElement).getPropertyValue('--alert').trim() })).setLngLat([pt[1], pt[0]]).addTo(m)
  }, [pt])
  const zoom = (d: number) => map.current?.zoomTo(map.current.getZoom() + d, { duration: 200 })
  return createPortal(<>
    <div className="scrim" onClick={onClose} />
    <div className="card pick-map pick-big" role="dialog" aria-label="Pick location on map">
      <header className="card-h"><h2>Pick location</h2><MapSearch locs={locs} onGo={(h) => { map.current?.flyTo({ center: [h.lon, h.lat], zoom: 12 }); setPt([h.lat, h.lon]) }} />
        <span className="spacer" /><button className="btn sm icon ghost" aria-label="Close" onClick={onClose}><Ic n="x" /></button></header>
      <div className="pick-wrap"><div ref={el} className="pick-gl" />
        <div className="pick-zoom"><button className="btn sm icon" aria-label="Zoom in" onClick={() => zoom(1)}>+</button><button className="btn sm icon" aria-label="Zoom out" onClick={() => zoom(-1)}>−</button></div></div>
      <footer className="pick-foot">{pt ? <><span className="num">{pt[0].toFixed(5)}, {pt[1].toFixed(5)}</span><span className="num tag">{mgrs(pt[0], pt[1])}</span></> : <span className="tag">Pinch to zoom, scroll or drag to move, click to drop a pin.</span>}
        <span className="spacer" /><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!pt} onClick={() => pt && onPick(pt[0], pt[1])}>Use this point</button></footer>
    </div>
  </>, document.body)
}

// Great-circle km between two lat/lon points.
export const kmBetween = (la1: number, lo1: number, la2: number, lo2: number) => {
  const r = Math.PI / 180, h = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
// Name of the nearest town/village within 5 km, from the offline place index.
export const placeNear = async (lat: number, lon: number) => {
  let best: string | undefined, d = 5
  for (const [n, la, lo] of await loadPlaces()) if (Math.abs(la - lat) < 0.05 && Math.abs(lo - lon) < 0.06) { const k = kmBetween(lat, lon, la, lo); if (k < d) { d = k; best = n } }
  return best
}

const km = (a: [number, number], b: [number, number], p: Proj) => {
  // haversine on the projected points' lat/lon
  const r = Math.PI / 180, [la1, lo1, la2, lo2] = [p.latOf(a[1]), p.lonOf(a[0]), p.latOf(b[1]), p.lonOf(b[0])]
  const h = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
export const inside = ([x, y]: [number, number], P: [number, number][]) => {
  let c = false
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c }
  return c
}

// Offline place index (name, lat, lon, kind letter) built from the map pack by scripts/places.mjs; loaded on first search.
type Place = [string, number, number, string]
let placesP: Promise<Place[]> | undefined
const loadPlaces = () => (placesP ??= fetch('map://pack/places.json').then((r) => (r.ok ? r.json() : [])).catch(() => []))
const KIND: Record<string, string> = { c: 'city', t: 'town', s: 'suburb', n: 'area', v: 'village', h: 'hamlet' }
type Hit = { name: string; lat: number; lon: number; sub: string; id?: number; spot?: boolean } // spot = a clicked point, named after the nearest place

// Nearest known place to a point: the operator's own locations and every town and village on the map.
async function nearest(lat: number, lon: number, locs: Loc[]) {
  const k = Math.cos((lat * Math.PI) / 180), far = (a: number, b: number) => 111.32 * Math.hypot(a - lat, (b - lon) * k)
  let best: { name: string; kind: string; d: number } | undefined
  for (const l of locs) if (l.lat != null) { const d = far(l.lat, l.lon); if (!best || d < best.d) best = { name: l.name, kind: 'your places', d } }
  for (const [name, a, b, c] of await loadPlaces()) { const d = far(a, b); if (!best || d < best.d) best = { name, kind: KIND[c] ?? 'place', d } }
  if (!best || best.d > 50) return 'No named place within 50 km'
  return best.d < 0.05 ? best.name : `${best.d < 1 ? `${Math.round(best.d * 1000)} m` : `${best.d.toFixed(1)} km`} from ${best.name} (${best.kind})`
}
const latLon = (h: { lat: number; lon: number }) => `${h.lat.toFixed(5)}, ${h.lon.toFixed(5)}`

// Search box: master-list locations first, then any town or village on the map, or typed "lat, long".
export function MapSearch({ locs, onGo, value = '', placeholder = 'Find a place or type lat, long', id, invalid }: { locs: Loc[]; onGo: (h: Hit) => void; value?: string; placeholder?: string; id?: string; invalid?: boolean }) {
  const [q, setQ] = useState(value), [places, setPlaces] = useState<Place[]>(), [hi, setHi] = useState(0), [open, setOpen] = useState(false)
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
  useEffect(() => setHi(0), [hits])
  useEffect(() => setQ(value), [value])
  const go = (h: Hit) => { onGo(h); setOpen(false); setQ(h.name) }
  return (
    <div className={`msearch ${invalid ? 'invalid' : ''}`} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && (setOpen(false), setQ((x) => x || value))}>
      <Ic n="search" />
      <input id={id} value={q} placeholder={placeholder} aria-label={placeholder} role="combobox" aria-expanded={open && !!hits.length}
        onFocus={() => { setOpen(true); loadPlaces().then(setPlaces) }} onChange={(e) => { setQ(e.target.value); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((i) => Math.min(hits.length - 1, i + 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)) }
          if (e.key === 'Enter') { e.preventDefault(); if (hits[hi]) go(hits[hi]) } // never submits the entry form
          if (e.key === 'Escape') setOpen(false)
        }} />
      {open && !!hits.length && <ul className="msearch-list" role="listbox">{hits.map((h, i) => (
        <li key={`${h.name}${h.lat}`} role="option" aria-selected={i === hi}><button tabIndex={-1} onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => go(h)}><b>{h.name}</b><span>{h.sub}</span></button></li>
      ))}</ul>}
      {open && q.trim() && !hits.length && <ul className="msearch-list"><li className="none">{places ? 'No place by that name.' : 'Loading places…'}</li></ul>}
    </div>
  )
}

// What an edition can add to the map: shapes under the pins, and its own controls beside the category filter.
export type MapExtra = { shapes: (p: Proj, visible: Entry[], z: number) => ReactNode; controls: (all: Entry[], show: (at: [lat: number, lon: number][]) => void) => ReactNode; onShot?: (image: string) => void }

export default function MapView({ lists, onSelect, reload, onShowIds, onReport, extra }: { extra?: MapExtra; lists: Pick<Lists, 'locations' | 'categories'>; onSelect: (id: number) => void; reload: () => void; onShowIds: (ids: number[]) => void; onReport: (ids: number[]) => void }) {
  const [range, setRange] = useState<{ from?: string; to?: string }>({})
  const [all, setAll] = useState<Entry[]>()
  const [mode, setMode] = useKept<'both' | 'pins' | 'heat'>('map.mode', 'both')
  const [off, setOff] = useState<Set<string>>(new Set())
  const [day, setDay] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [tool, setTool] = useState<'measure' | 'draw' | null>(null)
  const [pts, setPts] = useState<[number, number][]>([])
  const [closed, setClosed] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const p = useProjection(lists.locations)
  // Zoom and pan move the view box; z keeps pins and labels the same size on screen.
  const [vb, setVb] = useKept<[number, number, number, number]>('map.view', HOME) // opens on the whole country, then stays where it was left
  const [found, setFound] = useKept<Hit | undefined>('map.mark', undefined)
  const [pack, setPack] = useState<string | null>(null), [tiles, setTiles] = useState(false), [mz, setMz] = useState<number>()
  useEffect(() => { window.api.mapPack().then(setPack) }, [])
  const z = vb[2] / W, zoomed = z < 1
  // with tiles the view can go ~12 levels past the overview (street level); the plain SVG stops at 12×
  const fit = ([x, y, w]: number[]): [number, number, number, number] => { w = Math.min(W, Math.max(tiles || cfg.town ? W / 4096 : W / 12, w)); const h = (w * H) / W; return [Math.min(W - w, Math.max(0, x)), Math.min(H - h, Math.max(0, y)), w, h] }
  const zoomAt = (f: number, cx: number, cy: number) => setVb((v) => fit([cx - (cx - v[0]) * f, cy - (cy - v[1]) * f, v[2] * f]))
  const goTo = (h: Hit) => { if (!p) return; const [x, y] = p.xy(h.lat, h.lon), w = W / 48; setFound(h); setVb(fit([x - w / 2, y - (w * H) / W / 2, w])) }
  const mark = (lat: number, lon: number, name?: string) => {
    const h: Hit = { name: name ?? 'Finding the place…', lat, lon, sub: '', id: 0, spot: true }; setFound(h)
    if (!name) nearest(lat, lon, lists.locations).then((n) => setFound((f) => (f === h ? { ...h, name: n } : f)))
  }
  const markPlace = (id?: number | null) => { const l = lists.locations.find((x) => x.id === id); if (l?.lat != null) mark(l.lat, l.lon, l.name) }
  // Moves the view to these points, with some room round them.
  const showAll = (at: [number, number][]) => {
    if (!p || !at.length) return
    const q = at.map(([a, b]) => p.xy(a, b)), xs = q.map((c) => c[0]), ys = q.map((c) => c[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const w = Math.max(2 / p.kmU, (x1 - x0) * 1.35, ((y1 - y0) * 1.35 * W) / H)
    setVb(fit([(x0 + x1 - w) / 2, (y0 + y1 - (w * H) / W) / 2, w]))
  }
  // The view on screen, in light colours for paper, without panels lying over it.
  const shoot = async () => {
    const doc = document.documentElement, dark = doc.dataset.theme === 'dark', el = svg.current!.parentElement!
    const settled = () => new Promise<void>((ok) => { addEventListener('map-idle', () => ok(), { once: true }); setTimeout(ok, pack ? 4000 : 100) })
    doc.classList.add('shooting')
    try {
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
      if (dark) { const w = settled(); doc.dataset.theme = 'light'; await w }
      await new Promise((ok) => setTimeout(ok, 250)) // let the panels go and the last frame paint
      const a = el.getBoundingClientRect(), m = el.closest('.main')!.getBoundingClientRect(), top = Math.max(a.top, m.top), bottom = Math.min(a.bottom, m.bottom)
      extra!.onShot!(await window.api.mapShot({ x: a.left, y: top, width: a.width, height: bottom - top }))
    } finally { if (dark) doc.dataset.theme = 'dark'; doc.classList.remove('shooting') }
  }
  const toSvg = (cx: number, cy: number): [number, number] => { const s = svg.current!, q = s.createSVGPoint(); q.x = cx; q.y = cy; const r = q.matrixTransform(s.getScreenCTM()!.inverse()); return [r.x, r.y] }
  useEffect(() => {
    const s = svg.current; if (!s) return
    // Trackpad pinch arrives as wheel + ctrlKey: that zooms. Once zoomed in, a plain scroll pans the map; at full view it scrolls the page.
    // Native listener: React's onWheel is passive, so it can't stop Chromium's own pinch zoom.
    const w = (e: WheelEvent) => {
      if (e.ctrlKey) { e.preventDefault(); return zoomAt(Math.exp(e.deltaY * 0.01), ...toSvg(e.clientX, e.clientY)) }
      if (!zoomed) return
      e.preventDefault(); setVb((v) => { const k = v[2] / s.clientWidth; return fit([v[0] + e.deltaX * k, v[1] + e.deltaY * k, v[2]]) })
    }
    s.addEventListener('wheel', w, { passive: false }); return () => s.removeEventListener('wheel', w)
  }, [all, p, tiles, zoomed]) // tiles changes the zoom cap; zoomed decides scroll = pan
  const drag = useRef<{ x: number; y: number; vb: number[]; moved: boolean } | null>(null), moved = useRef(false)
  const down = (e: React.PointerEvent) => { if (tool || (e.target as Element).closest('.pin')) return; drag.current = { x: e.clientX, y: e.clientY, vb, moved: false } }
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return
    const k = d.vb[2] / svg.current!.clientWidth, dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (!d.moved) { d.moved = true; svg.current!.setPointerCapture(e.pointerId) }
    setVb(fit([d.vb[0] - dx * k, d.vb[1] - dy * k, d.vb[2]]))
  }
  const up = () => { moved.current = !!drag.current?.moved; drag.current = null }

  useEffect(() => { window.api.search({}).then(setAll) }, [])
  // Every calendar day from the first entry to today, so the slider ends on today, not on the last entry.
  const days = useMemo(() => {
    // From–to on the time bar bound the slider and Play; default = first entry to today
    const first = range.from ?? (all ?? []).reduce((m, e) => (e.date < m ? e.date : m), today()), last = range.to ?? today(), out: string[] = []
    for (let d = new Date(first + 'T00:00:00Z'); out.length < 3660; d.setUTCDate(d.getUTCDate() + 1)) { const s = d.toISOString().slice(0, 10); out.push(s); if (s >= last) break }
    return out
  }, [all, range])
  useEffect(() => setDay(days.length - 1), [days])
  // Play steps the slider one reporting day at a time.
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setDay((d) => { if (d >= days.length - 1) { setPlaying(false); return d } return Math.min(days.length - 1, d + Math.ceil(days.length / 60)) }) /* a full play takes ~60 steps */, matchMedia('(prefers-reduced-motion: reduce)').matches ? 900 : 450)
    return () => clearInterval(t)
  }, [playing, days])

  if (!all || !p) return all && !p ? <div className="view-inner"><div className="card"><Empty title="No mapped locations" body="Add latitude and longitude to locations in Settings to see them here." /></div></div> : <Skeleton rows={6} />
  const upTo = days[day] ?? '9999'
  const vis = all.filter((e) => e.date >= days[0] && e.date <= upTo && !off.has(catKey(e.category)))
  const pins = pinXY(p, all, z), groups = rings(p, vis, z)

  const pt = (ev: React.MouseEvent) => toSvg(ev.clientX, ev.clientY)
  const click = (ev: React.MouseEvent) => {
    if (moved.current) { moved.current = false; return }
    const q = pt(ev)
    if (!tool) return mark(p.latOf(q[1]), p.lonOf(q[0]))
    if (tool === 'measure') return setPts((x) => (x.length >= 2 ? [q] : [...x, q]))
    if (closed) return // a finished area stays until Clear
    if (pts.length >= 3 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 12 * z) return setClosed(true)
    setPts((x) => [...x, q])
  }
  const pick = (t: 'measure' | 'draw' | null) => { setTool(tool === t ? null : t); setPts([]); setClosed(false) }

  let hint: React.ReactNode = found && !found.spot ? <>{found.name} · <span className="num">{latLon(found)}</span>{!cfg.town && <> · <span className="num">{mgrs(found.lat, found.lon)}</span></>}{found.id == null && <button className="lnk" onClick={async () => { await window.api.addListItem('location', { name: found.name, lat: found.lat, lon: found.lon }).then(reload, () => toast('That name is already in your locations.')); setFound({ ...found, id: -1 }) }}>Add to my locations</button>}<button className="lnk" onClick={() => setFound(undefined)}>Clear</button></> : null, shape = null
  let inArea: Entry[] = []
  if (tool === 'measure') {
    if (pts.length === 2) {
      const d = km(pts[0], pts[1], p)
      shape = <><line x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} /><text x={(pts[0][0] + pts[1][0]) / 2} y={(pts[0][1] + pts[1][1]) / 2} dy="-1.2em">{d.toFixed(2)} km</text></>
    }
  } else if (tool === 'draw') {
    if (closed) {
      let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1 }
      inArea = vis.filter((e) => { const c = p.at.get(e.location_id!); return c && inside(c, pts) })
      const cx = pts.reduce((t, q) => t + q[0], 0) / pts.length, cy = pts.reduce((t, q) => t + q[1], 0) / pts.length
      // result sits inside the area, like the km label on a measure line
      shape = <><polygon points={pts.map((q) => q.join(',')).join(' ')} /><text x={cx} y={cy} textAnchor="middle"><tspan x={cx}>{`${Math.round(Math.abs(a / 2) * p.kmU ** 2).toLocaleString('en-IN')} sq km`}</tspan><tspan x={cx} dy="1.3em">{`${inArea.length} ${inArea.length === 1 ? 'entry' : 'entries'}`}</tspan></text></>
    } else if (pts.length) shape = <polyline points={pts.map((q) => q.join(',')).join(' ')} />
  }

  return (
    <div className="view-inner map-view">
      <header className="vh"><div><h1>Map</h1><p className="sub">{cfg.town ? 'Each ring is a place, or places close together' : 'Each ring is one place'}: colours split by category, number = reports. Zoom in for single reports. Click anywhere to see the place and its latitude and longitude{!cfg.town && ', with the grid reference'}. Heat: a {HEAT_TXT} halo per place, darker = more reports.</p></div></header>
      <section className="card map-wrap">
        <div className="map-tools">
          <div className="map-q"><MapSearch locs={lists.locations} onGo={goTo} /></div>
          <Seg sm value={mode} onChange={setMode} items={[['both', 'Pins + heat'], ['pins', 'Pins'], ['heat', 'Heat']]} />
          <button className={`btn sm ${tool === 'measure' ? 'primary' : ''}`} aria-pressed={tool === 'measure'} onClick={() => pick('measure')}><Ic n="ruler" />Measure</button>
          <button className={`btn sm ${tool === 'draw' ? 'primary' : ''}`} aria-pressed={tool === 'draw'} onClick={() => pick('draw')}><Ic n="poly" />Draw area</button>
          <button className="btn sm ghost" onClick={() => { pick(null); setFound(undefined) }}><Ic n="reset" />Clear</button>
          {extra?.onShot && <button className="btn sm" onClick={shoot}><Ic n="report" />Add view to report</button>}
          <span className="map-hint" aria-live="polite">{hint}</span>
          <span className="spacer" />
          <div className="zoom-btns" role="group" aria-label="Zoom">
            {tiles && mz != null && <span className="zoom-lvl num" title="Map zoom level">Zoom {mz.toFixed(1)}</span>}
            <button className="btn sm icon" aria-label="Zoom in" onClick={() => zoomAt(1 / 2, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2)}>+</button>
            <button className="btn sm icon" aria-label="Zoom out" onClick={() => zoomAt(2, vb[0] + vb[2] / 2, vb[1] + vb[3] / 2)}>−</button>
            <button className="btn sm ghost" disabled={vb[2] === W} onClick={() => setVb(HOME)}>Full map</button>
          </div>
        </div>
        <div className="legend" style={{ padding: '0 12px 12px' }}>{lists.categories.map((c) => (
          <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}><input type="checkbox" checked={!off.has(catKey(c.name))}
            onChange={() => setOff((s) => { const n = new Set(s); n.has(catKey(c.name)) ? n.delete(catKey(c.name)) : n.add(catKey(c.name)); return n })} /><span>{c.name} <span className="num">{all.filter((e) => e.category === c.name).length}</span></span></label>
        ))}</div>
        {extra?.controls(all, showAll)}
        <div className={`map-stage ${tiles ? 'tiled' : ''}`}>
          {pack && <Basemap pack={pack} p={p} vb={vb} onReady={() => setTiles(true)} onZoom={setMz} />}
          <svg ref={svg} className={`map mode-${mode} ${tool ? 'tooling' : ''} ${z < 1 ? 'zoomed' : ''}`} viewBox={vb.join(' ')} style={{ ['--z' as string]: z }} role="img" aria-label="Map of entry locations. Pinch to zoom, drag to pan."
            onClick={click} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <Base p={p} show={new Set(z > CLUSTER_Z ? groups.map((g) => g.ids[0]) : vis.map((e) => e.location_id!))} more={z > CLUSTER_Z ? new Map(groups.map((g) => [g.ids[0], g.ids.length - 1])) : undefined} />
            {extra?.shapes(p, vis, z)}
            <g className="heats" style={{ ['--fade' as string]: Math.min(1, (W / 8) * z * p.kmU / HEAT_KM) }}>{heat(p, vis, z)}</g>{/* fades only once a halo is wider than a quarter of the map */}
            {z > CLUSTER_Z && <g className="clus">{groups.map(({ ids, es, at, r }) => <Cluster key={ids[0]} x={at[0]} y={at[1]} es={es} places={ids.length} z={z} onClick={() => { if (tool) return; if (ids.length > 1 && r * p.kmU < 40) return showAll(ids.map((id) => { const l = lists.locations.find((x) => x.id === id)!; return [l.lat, l.lon] })); markPlace(ids[0]); const w = W * CLUSTER_Z * 0.8; setVb(fit([at[0] - w / 2, at[1] - (w * H) / W / 2, w])) }} />)}</g>}
            {z <= CLUSTER_Z && <g className="pins">{pins.map(({ e, x, y }) => {
              const hide = !vis.includes(e)
              return <g key={e.id} className={`pin ${hide ? 'off' : ''}`} data-cat={catKey(e.category)} transform={`translate(${x} ${y}) scale(${z})`} tabIndex={hide ? -1 : 0} role="button"
                aria-label={`${e.sno}, ${e.category}, ${e.location}`} onClick={(ev) => { if (!tool && !moved.current) { ev.stopPropagation(); markPlace(e.location_id); onSelect(e.id) } }}
                onKeyDown={(k) => (k.key === 'Enter' || k.key === ' ') && onSelect(e.id)}><title>{`${e.sno} · ${e.location}${e.lat != null ? ` (${latLon(e as { lat: number; lon: number })})` : ''}\n${e.input}`}</title><circle className="pin-ring" r={6} /><circle className="pin-dot" r={3.5} /></g>
            })}</g>}
            {found && (() => { const [x, y] = p.xy(found.lat, found.lon); return <g className="found" transform={`translate(${x} ${y}) scale(${z})`}><circle r={14} /><path d="M-22 0h12M10 0h12M0 -22v12M0 10v12" />{(() => { const right = x > vb[0] + vb[2] * 0.6, tx = right ? -18 : 18; return <text textAnchor={right ? 'end' : 'start'} y={26}><tspan x={tx}>{found.name}</tspan><tspan x={tx} dy="1.3em">{latLon(found)}</tspan>{!cfg.town && <tspan x={tx} dy="1.3em">{mgrs(found.lat, found.lon)}</tspan>}</text> })()}</g> })()}
            <g className="tool">{shape}{pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4 * z} />)}</g>
          </svg>
          {closed && <div className="area-panel" role="region" aria-label="Entries in the drawn area">
            <header><b>In this area</b><span className="num">{inArea.length}</span><button className="btn sm icon ghost" aria-label="Clear area" onClick={() => pick(null)}><Ic n="x" /></button></header>
            <ul>{inArea.map((e) => <li key={e.id}><button onClick={() => onSelect(e.id)}><span className="num">{e.sno}</span><span className="num">{fmtDate(e.date)}</span><span>{e.location}</span></button></li>)}</ul>
            {!inArea.length && <p className="area-none">No entries inside.</p>}
            <footer><button className="btn sm" disabled={!inArea.length} onClick={() => onShowIds(inArea.map((e) => e.id))}>Show in Search and link</button><button className="btn sm" disabled={!inArea.length} onClick={() => onReport(inArea.map((e) => e.id))}>Add to report</button></footer>
          </div>}
        </div>
      </section>
      <section className="card map-time" aria-label="Time slider">
          <input type="date" aria-label="From date" value={range.from ?? days[0]} max={range.to ?? today()} onChange={(e) => { setPlaying(false); setRange((r) => ({ ...r, from: e.target.value || undefined })) }} />
          <button className="btn sm icon" aria-label={playing ? 'Pause time slider' : 'Play time slider'} onClick={() => { if (!playing && day >= days.length - 1) setDay(0); setPlaying(!playing) }}><Ic n={playing ? 'pause' : 'play'} /></button>
          <input type="range" min={0} max={Math.max(0, days.length - 1)} value={day} onChange={(e) => { setPlaying(false); setDay(+e.target.value) }} aria-label="Show entries up to date" />
          <input type="date" aria-label="To date" value={range.to ?? today()} min={range.from} max={today()} onChange={(e) => { setPlaying(false); setRange((r) => ({ ...r, to: e.target.value || undefined })) }} />
          <span className="num">{all.length ? `${fmtDate(days[0])} – ${fmtDate(upTo)} · ${vis.length} of ${all.length}` : 'No entries'}</span>
      </section>
    </div>
  )
}
