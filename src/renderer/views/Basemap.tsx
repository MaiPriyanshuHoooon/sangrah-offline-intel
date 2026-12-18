import { useEffect, useRef } from 'react'
import { Map as MlMap, addProtocol, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Protocol } from 'pmtiles'
import { layers, namedFlavor } from '@protomaps/basemaps'

setWorkerUrl(workerUrl)
addProtocol('pmtiles', new Protocol().tile)

type Proj = { lonOf: (x: number) => number; latOf: (y: number) => number }
const style = (pack: string, dark: boolean) => ({
  version: 8 as const,
  glyphs: 'map://assets/fonts/{fontstack}/{range}.pbf',
  sprite: `map://assets/sprites/${dark ? 'dark' : 'light'}`,
  sources: { b: { type: 'vector' as const, url: `pmtiles://map://pack/${pack}`, attribution: '© OpenStreetMap' } },
  layers: layers('b', namedFlavor(dark ? 'dark' : 'light'), { lang: 'en' })
})

// Real tiles under the SVG: no input of its own, it just follows the SVG view box (both are Web Mercator).
export default function Basemap({ pack, p, vb, onReady, onZoom }: { pack: string; p: Proj; vb: number[]; onReady?: () => void; onZoom?: (z: number) => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<MlMap>(null)
  const fit = (m: MlMap) => { m.fitBounds([[p.lonOf(vb[0]), p.latOf(vb[1] + vb[3])], [p.lonOf(vb[0] + vb[2]), p.latOf(vb[1])]], { padding: 0, animate: false }); onZoom?.(m.getZoom()) }
  useEffect(() => {
    const dark = () => document.documentElement.dataset.theme === 'dark'
    const m = new MlMap({ container: el.current!, style: style(pack, dark()), interactive: false, attributionControl: false, maxZoom: 20, fadeDuration: 0 })
    map.current = m
    m.once('load', () => onReady?.())
    const ro = new ResizeObserver(() => { m.resize(); fit(m) }); ro.observe(el.current!)
    // theme switch swaps the tile colours
    const mo = new MutationObserver(() => m.setStyle(style(pack, dark())))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => { ro.disconnect(); mo.disconnect(); m.remove() }
  }, [pack])
  useEffect(() => { if (map.current) fit(map.current) }, [vb, p])
  return <div ref={el} className="basemap" aria-hidden="true" />
}
