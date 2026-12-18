import { useEffect, useState } from 'react'
import type { Entry, LinkPair } from '../../preload'
import { Ic, fmtDate } from '../ui'
import { mgrs } from '../../shared/mgrs'
import { gradingText } from '../../shared/validate'

// Right panel: the selected entry and its decided links.
export default function Inspector({ id, onOpen, dock, onDock, onClose }: { id?: number; onOpen: (id: number) => void; dock: boolean; onDock: () => void; onClose: () => void }) {
  const [e, setE] = useState<Entry>()
  const [links, setLinks] = useState<LinkPair[]>([])
  useEffect(() => {
    if (!id) return setE(undefined)
    window.api.entry(id).then(setE)
    window.api.links({ entry_id: id, decided: true }).then(setLinks)
  }, [id])

  const tools = <>
    <button className={`btn sm icon ghost ${dock ? 'on' : ''}`} aria-pressed={dock} title={dock ? 'Float over the page' : 'Keep open beside the page'} aria-label={dock ? 'Float over the page' : 'Keep open beside the page'} onClick={onDock}><Ic n="dock" /></button>
    <button className="btn sm icon ghost" aria-label="Close details" title="Close" onClick={onClose}><Ic n="x" /></button>
  </>
  if (!e) return <div className="insp-in"><div className="insp-h"><p className="eyebrow">Inspector</p>{tools}</div><p className="insp-none">Select an entry to see its details and links here.</p></div>
  const other = (l: LinkPair) => (l.a.id === e.id ? l.b : l.a)
  return (
    <div className="insp-in reveal">
      <div className="insp-h"><p className="eyebrow">Selected entry</p>{tools}</div>
      <h2 className="num insp-id">{e.sno}</h2>
      <div className="pop-meta"><span className="badge">{e.category}</span>{e.priority && <span className="badge">{e.priority}</span>}</div>
      <p className="insp-text">{e.input}</p>
      <dl className="insp-dl">
        <dt>Date</dt><dd className="num">{fmtDate(e.date)}</dd>
        <dt>Location</dt><dd>{e.location}</dd>
        <dt>Formation</dt><dd>{e.formation}</dd>
        <dt>Regt / Arms</dt><dd>{e.arm}</dd>
        <dt>Strength</dt><dd className="num">{e.strength == null ? '–' : `${e.strength_approx ? '~' : ''}${e.strength}`}</dd>
        <dt>Appointments</dt><dd>{e.appointments ?? '–'}</dd>
        <dt>Source</dt><dd>{e.source || '–'}</dd>
        <dt>Grid ref</dt><dd className="num">{e.grid_ref || (e.lat != null && e.lon != null ? mgrs(e.lat, e.lon) : '–')}</dd>
        <dt>Grading</dt><dd>{e.grading ? gradingText(e.grading) : '–'}</dd>
      </dl>
      <p className="insp-sec"><span>Decided links</span><span className="num">{links.length}</span></p>
      {links.length ? links.map((l) => (
        <div key={`${l.a.id}-${l.b.id}`} className="insp-links">
          <span className={`badge st-${l.status}`}>{l.status}</span> <b className="num">{other(l).sno}</b>
          <p className="insp-none">{l.why}</p>
        </div>
      )) : <p className="insp-none">No confirmed or rejected links for this entry yet.</p>}
      <div className="rep-actions"><button className="btn sm primary" onClick={() => onOpen(e.id)}>Open entry <kbd>↵</kbd></button></div>
    </div>
  )
}
