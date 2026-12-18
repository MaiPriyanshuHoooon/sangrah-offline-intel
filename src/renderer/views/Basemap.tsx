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
const style = (pack: string, dark: boolean, context: boolean) => {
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
  const fit = (m: MlMap) => { m.fitBounds([[p.lonOf(vb[0]), p.latOf(vb[1] + vb[3])], [p.lonOf(vb[0] + vb[2]), p.latOf(vb[1])]], { padding: 0, animate: false }); onZoom?.(m.getZoom()) }
  useEffect(() => {
    const dark = () => document.documentElement.dataset.theme === 'dark'
    const m = new MlMap({ container: el.current!, style: style(pack, dark(), false), interactive: false, attributionControl: false, maxZoom: 20, fadeDuration: 0 })
    map.current = m
    let context = false
    ;(ctx ??= window.api.mapContext()).then((c) => { context = c; if (c) m.setStyle(style(pack, dark(), true)) })
    m.once('load', () => onReady?.())
    const ro = new ResizeObserver(() => { m.resize(); fit(m) }); ro.observe(el.current!)
    // theme switch swaps the tile colours
    const mo = new MutationObserver(() => m.setStyle(style(pack, dark(), context)))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { ro.disconnect(); mo.disconnect(); m.remove() }
  }, [pack])
  useEffect(() => { if (map.current) fit(map.current) }, [vb, p])
  return <div ref={el} className="basemap" aria-hidden="true" />
}
