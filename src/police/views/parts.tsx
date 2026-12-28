import { CatChip, Hl, LinkBadge, RowMenu, blankClick, fmtDate, toast, type Opt } from '../../renderer/ui'
import { FileHit } from '../../renderer/views/Files'
import { inside } from '../../renderer/views/MapView'
import { api } from '../api'
import { entitiesOf, type PEntry, type PLists } from '../shared'

// Pieces several police screens share.
export const stationOpts = (l: PLists): Opt[] => l.stations.map((s) => ({ value: String(s.id), label: s.name, parent: s.parent_id == null ? undefined : String(s.parent_id) }))
export const opts = (xs: { id: number; name: string }[]) => xs.map((x) => ({ value: String(x.id), label: x.name }))
export const names = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))

export const ringsOf = (boundary: string | null) => (boundary ? (JSON.parse(boundary) as [number, number][][]) : [])
// The police station whose limits hold this point.
export const stationAt = (l: PLists, lat: number, lon: number) => l.stations.find((s) => ringsOf(s.boundary).some((r) => inside([lon, lat], r)))?.id

export const VerBadge = ({ v }: { v?: string }) => <span className={`badge ${v === 'Verified' ? 'linked' : v === 'Found false' ? 'false' : 'pending'}`}>{v}</span>

export function EntryRow({ e, q, onSelect, onOpen, reload, pick, cls = '' }: { e: PEntry; q?: string; onSelect: (id: number) => void; onOpen: (id: number) => void; reload: () => void; pick?: { on: boolean; flip: (ids: number[], on: boolean) => void }; cls?: string }) {
  const who = entitiesOf(e).map((x) => x.name).join(', ')
  return (
    <div data-id={e.id} className={`row p-row ${pick?.on ? 'selected' : ''} ${cls}`} tabIndex={0} onClick={(k) => blankClick(k) && onSelect(e.id)} onKeyDown={(k) => k.key === 'Enter' && onOpen(e.id)}>
      {pick && <label className="ck" onClick={(k) => k.stopPropagation()}><input type="checkbox" aria-label={`Select ${e.sno}`} checked={pick.on} onChange={(k) => pick.flip([e.id], k.target.checked)} /></label>}
      <span className="r-id num p-id"><Hl s={e.sno} q={q} /></span><span className="r-date num">{fmtDate(e.date).slice(0, 6)}</span>
      <span className="r-loc"><span className="ent-name"><Hl s={e.location ?? 'No place yet'} q={q} /></span></span>
      <span className="r-cat">{e.category && <CatChip c={e.category} />}</span><span className="r-text">{e.file_hit ? <FileHit s={e.file_hit} q={q} /> : <Hl s={e.input} q={q} />}</span>
      <span className="r-form"><Hl s={who} q={q} /></span><span className="r-ver">{e.draft ? <span className="badge">Draft</span> : <VerBadge v={e.verification} />}</span><span className="r-st">{!e.draft && <LinkBadge l={e.link} />}</span>
      <RowMenu sno={e.sno} onEdit={() => onOpen(e.id)} onDelete={async () => { await api.deleteEntry(e.id); reload(); toast(`${e.sno} deleted.`, ['Undo', async () => { await api.undeleteEntry(e.id); reload() }]) }} />
    </div>
  )
}
