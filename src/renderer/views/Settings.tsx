import { useMemo, useState } from 'react'
import type { Lists } from '../../preload'
import { formationPaths } from '../ui'

const KINDS = [
  { kind: 'formation', label: 'Formations', key: 'formations' },
  { kind: 'location', label: 'Locations', key: 'locations' },
  { kind: 'arm', label: 'Arms', key: 'arms' },
  { kind: 'category', label: 'Categories', key: 'categories' },
  { kind: 'appointment', label: 'Appointments', key: 'appointments' }
] as const

export default function Settings({ lists, reload }: { lists: Lists; reload: () => void }) {
  const [tab, setTab] = useState(0)
  const [name, setName] = useState('')
  const [parent, setParent] = useState('')
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [error, setError] = useState('')
  const k = KINDS[tab]
  const formations = useMemo(() => formationPaths(lists.formations), [lists])
  const items: { id: number; label: string; depth?: number; extra?: string }[] =
    k.kind === 'formation' ? formations.map((f) => ({ id: f.id, label: f.name, depth: f.depth }))
      : k.kind === 'location' ? lists.locations.map((l) => ({ id: l.id, label: l.name, extra: l.lat != null ? `${l.lat.toFixed(3)}, ${l.lon.toFixed(3)}` : '' }))
        : lists[k.key].map((x) => ({ id: x.id, label: x.name }))

  async function add(e: React.FormEvent) {
    e.preventDefault()
    try {
      await window.api.addListItem(k.kind, { name, parent_id: parent ? Number(parent) : undefined, lat: lat ? Number(lat) : undefined, lon: lon ? Number(lon) : undefined })
      setName(''); setLat(''); setLon(''); setError('')
      reload()
    } catch (err) {
      setError(String(err).includes('UNIQUE') ? 'That name is already in the list.' : 'Could not add it. Check the name.')
    }
  }

  return (
    <div>
      <header className="view-head"><div><h1>Settings</h1><div className="sub">Master lists used by every entry. Items can be added, never renamed, so old entries stay consistent.</div></div></header>
      <div className="seg tabs" role="tablist" style={{ ['--i' as string]: tab, ['--n' as string]: KINDS.length }}>
        <span className="seg-glider" aria-hidden="true" />
        {KINDS.map((x, i) => <button key={x.kind} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => { setTab(i); setError('') }}>{x.label}</button>)}
      </div>

      <form onSubmit={add} className="card add-row">
        <input className="field" placeholder={`Add to ${k.label.toLowerCase()}`} value={name} onChange={(e) => { setName(e.target.value); setError('') }} />
        {k.kind === 'formation' && (
          <select className="field" value={parent} onChange={(e) => setParent(e.target.value)} aria-label="Parent formation">
            <option value="">Top level</option>
            {formations.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        )}
        {k.kind === 'location' && <>
          <input className="field num" placeholder="Lat" value={lat} onChange={(e) => setLat(e.target.value)} style={{ width: 110 }} />
          <input className="field num" placeholder="Lon" value={lon} onChange={(e) => setLon(e.target.value)} style={{ width: 110 }} />
        </>}
        <button className="btn primary">Add</button>
        {error && <em className="err" role="alert">{error}</em>}
      </form>

      <div className="card list" key={tab}>
        {items.map((it, i) => (
          <div key={it.id} className="list-row" style={{ paddingLeft: 16 + (it.depth ?? 0) * 22, animationDelay: `${Math.min(i, 15) * 20}ms` }}>
            <span>{it.label}</span>{it.extra && <span className="mono sub">{it.extra}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
