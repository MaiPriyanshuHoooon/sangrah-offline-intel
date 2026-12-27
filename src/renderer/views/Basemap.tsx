import cfg from '@edition/config'
import { useEffect, useRef } from 'react'
import { Map as MlMap, addProtocol, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Protocol } from 'pmtiles'
import { layers, namedFlavor } from '@protomaps/basemaps'

setWorkerUrl(workerUrl)
addProtocol('pmtiles', new Protocol().tile)

type Proj = { lonOf: (x: number) => number; latOf: (y: number) => number }
let ctx: Promise<boolean> | undefined // asked once per session
export const style = (pack: string, dark: boolean, context: boolean) => {
  const flavor = namedFlavor(dark ? 'dark' : 'light')
  // context pack: shapes only (no labels, so names aren't doubled), drawn first so the main pack sits on top
  const under = context ? layers('c', flavor).filter((l) => l.type !== 'symbol' && l.id !== 'background').map((l) => ({ ...l, id: `c-${l.id}` })) : []
  return {
    version: 8 as const,
    glyphs: 'map://assets/fonts/{fontstack}/{range}.pbf',
    sprite: `map://assets/sprites/${dark ? 'dark' : 'light'}`,
    sources: {
      b: { type: 'vector' as const, url: `pmtiles://map://pack/${pack}`, attribution: '© OpenStreetMap' },
      ...(context ? { c: { type: 'vector' as const, url: 'pmtiles://map://pack/context.pmtiles' } } : {})
    },
    layers: (() => { const main = layers('b', flavor, { lang: 'en' }); return [main[0], ...under, ...main.slice(1)] })()
  }
}

// Real tiles under the SVG: no input of its own, it just follows the SVG view box (both are Web Mercator).
export default function Basemap({ pack, p, vb, onReady, onZoom }: { pack: string; p: Proj; vb: number[]; onReady?: () => void; onZoom?: (z: number) => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<MlMap>(null)
  const now = useRef({ vb, p }); now.current = { vb, p } // the resize observer outlives a render: it must fit the current view, not its first one
  const fit = (m: MlMap) => { const { vb, p } = now.current; m.fitBounds([[p.lonOf(vb[0]), p.latOf(vb[1] + vb[3])], [p.lonOf(vb[0] + vb[2]), p.latOf(vb[1])]], { padding: 0, animate: false }); onZoom?.(m.getZoom()) }
  useEffect(() => {
    const dark = () => document.documentElement.dataset.theme === 'dark'
    const m = new MlMap({ container: el.current!, style: style(pack, dark(), false), interactive: false, attributionControl: false, maxZoom: 20, fadeDuration: 0 })
    map.current = m
    let context = false
    ;(ctx ??= window.api.mapContext()).then((c) => { context = c; if (c) m.setStyle(style(pack, dark(), true)) })
    m.once('load', () => onReady?.()); m.on('idle', () => dispatchEvent(new Event('map-idle')))
    const ro = new ResizeObserver(() => { m.resize(); fit(m) }); ro.observe(el.current!)
    // theme switch swaps the tile colours
    const mo = new MutationObserver(() => m.setStyle(style(pack, dark(), context)))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { ro.disconnect(); mo.disconnect(); m.remove() }
  }, [pack])
  useEffect(() => { if (map.current) fit(map.current) }, [vb, p])
  return <div ref={el} className="basemap" aria-hidden="true" />
}

// Map extract for the printed report: real light tiles around the reported places, pins drawn on top, as a JPEG data URL.
type Pin = { lat: number; lon: number; name: string; colour: string }
const shots = new Map<string, Promise<string | undefined>>() // same pins → same picture, so live preview doesn't re-render tiles per keystroke
export function mapExtract(pack: string, pins: Pin[]) {
  const key = pins.map((p) => `${p.lat},${p.lon},${p.colour}`).join('|')
  if (!shots.has(key)) shots.set(key, shoot(pack, pins))
  return shots.get(key)!
}
async function shoot(pack: string, pins: Pin[]): Promise<string | undefined> {
  if (!pins.length) return undefined
  const W = 1000, H = 600, el = document.createElement('div')
  el.style.cssText = `position:fixed;left:-${W + 50}px;top:0;width:${W}px;height:${H}px`
  document.body.append(el)
  const lons = pins.map((p) => p.lon), lats = pins.map((p) => p.lat), pad = cfg.town ? 0.008 : 0.3 // a town needs a closer extract than a front
  const [x0, x1, y0, y1] = [Math.min(...lons) - pad, Math.max(...lons) + pad, Math.min(...lats) - pad, Math.max(...lats) + pad]
  const m = new MlMap({ container: el, style: style(pack, false, await (ctx ??= window.api.mapContext())), interactive: false, attributionControl: false, fadeDuration: 0, pixelRatio: 2,
    canvasContextAttributes: { preserveDrawingBuffer: true }, bounds: [[x0, y0], [x1, y1]], fitBoundsOptions: { padding: 50, maxZoom: cfg.town ? 15 : 12 } })
  try {
    await new Promise<void>((ok) => { m.once('idle', () => ok()); setTimeout(ok, 8000) })
    const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2
    const g = c.getContext('2d')!; g.scale(2, 2); g.drawImage(m.getCanvas(), 0, 0, W, H)
    // pins: several at one place fan out round it
    const seen = new Map<string, number>(), named = new Map<string, [number, number]>()
    for (const p of pins) {
      const at = m.project([p.lon, p.lat]), k = (seen.get(p.name) ?? 0) + 1, r = k === 1 ? 0 : 7 + k * 2.2
      seen.set(p.name, k); if (k === 1) named.set(p.name, [at.x, at.y])
      const x = at.x + Math.cos(k * 2.4) * r, y = at.y + Math.sin(k * 2.4) * r
      g.fillStyle = '#fff'; g.strokeStyle = p.colour; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 6.283); g.fill(); g.stroke()
      g.fillStyle = p.colour; g.beginPath(); g.arc(x, y, 4, 0, 6.283); g.fill()
    }
    g.font = '600 13px sans-serif'; g.lineJoin = 'round'
    for (const [n, [x, y]] of named) { g.lineWidth = 4; g.strokeStyle = '#fff'; g.strokeText(n, x + 12, y - 10); g.fillStyle = '#111'; g.fillText(n, x + 12, y - 10) }
    // north arrow and a 2-step scale bar
    g.fillStyle = '#111'; g.beginPath(); g.moveTo(W - 40, 24); g.lineTo(W - 34, 46); g.lineTo(W - 40, 42); g.lineTo(W - 46, 46); g.fill(); g.font = '700 12px sans-serif'; g.fillText('N', W - 44, 62)
    const mpp = (40075016.7 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom()) // metres per CSS px
    const km = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((k) => (k * 1000) / mpp > 70) ?? 1000, bar = (km * 1000) / mpp
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(14, H - 44, bar * 2 + 60, 34)
    g.fillStyle = '#111'; g.fillRect(24, H - 22, bar, 5); g.strokeStyle = '#111'; g.lineWidth = 1; g.strokeRect(24 + bar, H - 22, bar, 5)
    g.font = '600 11px sans-serif'; g.fillText('0', 21, H - 27); g.fillText(String(km), 20 + bar, H - 27); g.fillText(`${km * 2} km`, 14 + bar * 2, H - 27)
    return c.toDataURL('image/jpeg', 0.85)
  } catch { return undefined } finally { m.remove(); el.remove() }
}
