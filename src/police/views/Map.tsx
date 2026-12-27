import { useMemo } from 'react'
import { Select, fmtDate, useKept } from '../../renderer/ui'
import MapView from '../../renderer/views/MapView'
import { ENTITY, entitiesOf, type PEntry, type PLists } from '../shared'
import { ringsOf } from './parts'

// The map view last added to the report. Kept in memory only.
export const shot: { image?: string } = {}

// The shared map with police station limits and a suspected route drawn under the pins.
export default function PoliceMap({ lists, onShot, ...rest }: { onShot: () => void; lists: PLists; onSelect: (id: number) => void; reload: () => void; onShowIds: (ids: number[]) => void; onReport: (ids: number[]) => void }) {
  const [limits, setLimits] = useKept('map.limits', false), [route, setRoute] = useKept('map.route', '')
  const areas = useMemo(() => lists.stations.flatMap((s) => ringsOf(s.boundary).map((r, i) => ({ key: `${s.id}:${i}`, name: i ? '' : s.name, r }))), [lists])
  // Anyone or anything seen at two or more places can have a route.
  const movers = (all: PEntry[]) => {
    const m = new Map<number, { name: string; kind: string; at: Set<number> }>()
    for (const e of all) for (const x of entitiesOf(e)) { const v = m.get(x.id) ?? { name: x.name, kind: ENTITY[x.kind], at: new Set() }; v.at.add(e.location_id); m.set(x.id, v) }
    return [...m].filter(([, v]) => v.at.size > 1).sort((a, b) => b[1].at.size - a[1].at.size).map(([id, v]) => ({ value: String(id), label: `${v.name} (${v.kind}, ${v.at.size} places)` }))
  }
  return <MapView lists={lists as never} {...rest} extra={{
    onShot: (image) => { shot.image = image; onShot() },
    controls: (all, show) => <div className="map-layers">
      <label className="p-check"><input type="checkbox" checked={limits} disabled={!areas.length} onChange={(e) => { setLimits(e.target.checked); if (e.target.checked) show(areas.flatMap((a) => a.r.map(([lon, lat]) => [lat, lon] as [number, number]))) }} />Police station limits{!areas.length && ' (none loaded, see Settings)'}</label>
      <span className="stat-l">Suspected route</span><div className="p-subj"><Select label="Suspected route" placeholder="None" value={route} onChange={(v) => { setRoute(v); if (v) show((all as unknown as PEntry[]).filter((e) => e.lat != null && entitiesOf(e).some((x) => String(x.id) === v)).map((e) => [e.lat!, e.lon!])) }} options={movers(all as unknown as PEntry[])} /></div>
      {route && <span className="hint">Joins the places in date order. The road between them is not known.</span>}</div>,
    shapes: (p, vis, z) => {
      const stops = route ? (vis as unknown as PEntry[]).filter((e) => entitiesOf(e).some((x) => String(x.id) === route) && p.at.has(e.location_id)).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).filter((e, i, xs) => e.location_id !== xs[i - 1]?.location_id) : []
      return <>
        {limits && <g className="limits">{areas.map(({ key, name, r }) => { const q = r.map(([lon, lat]) => p.xy(lat, lon)), xs = q.map((c) => c[0]), ys = q.map((c) => c[1])
          return <g key={key}><polygon points={q.map((c) => c.join(',')).join(' ')} />{name && <text x={(Math.min(...xs) + Math.max(...xs)) / 2} y={Math.min(...ys)} dy="1.6em">{name}</text>}</g> })}</g>}
        {stops.length > 1 && <g className="route"><polyline points={stops.map((e) => p.at.get(e.location_id)!.join(',')).join(' ')} />
          {stops.map((e, i) => { const [x, y] = p.at.get(e.location_id)!, before = stops.slice(0, i).filter((o) => o.location_id === e.location_id).length
            return <g key={e.id} transform={`translate(${x} ${y}) scale(${z})`}><title>{`${i + 1}. ${e.location}, ${fmtDate(e.date)}`}</title><circle cx={-20 - before * 18} cy={16} r={8} /><text x={-20 - before * 18} y={16} dy=".35em">{i + 1}</text></g> })}</g>}
      </>
    }
  }} />
}
