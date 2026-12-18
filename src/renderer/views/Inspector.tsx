import { useEffect, useState } from 'react'
import type { Entry, LinkPair, LinkStatus } from '../../preload'
import { Ic, fmtDate, toast } from '../ui'
import { mgrs } from '../../shared/mgrs'
import { gradingText } from '../../shared/validate'

// Right panel: the selected entry, links waiting for a decision, and decided links.
export default function Inspector({ id, onShow, onEdit, onStep, dock, onDock, onClose }: { id?: number; onShow: (id: number) => void; onEdit: (id: number) => void; onStep: (d: 1 | -1) => void; dock: boolean; onDock: () => void; onClose: () => void }) {
  const [e, setE] = useState<Entry>()
  const [links, setLinks] = useState<LinkPair[]>([]), [open, setOpen] = useState<LinkPair[]>([])
  const load = () => {
    if (!id) return setE(undefined)
    window.api.entry(id).then(setE)
    window.api.links({ entry_id: id, decided: true }).then(setLinks)
    window.api.links({ entry_id: id }).then(setOpen)
  }
  useEffect(() => { load(); addEventListener('links', load); return () => removeEventListener('links', load) }, [id])
  // Every view showing links listens for this event and reloads.
  const decide = async (l: LinkPair, st: Exclude<LinkStatus, 'possible'>) => {
    await window.api.setLinkStatus(l.a.id, l.b.id, st); dispatchEvent(new Event('links'))
    toast(`${l.a.sno} and ${l.b.sno} ${st === 'confirmed' ? 'linked' : st === 'rejected' ? 'marked unrelated' : 'set for later'}.`, ['Undo', async () => { await window.api.undoLink(l.a.id, l.b.id); dispatchEvent(new Event('links')) }])
  }

  const tools = <>
    <button className={`btn sm icon ghost ${dock ? 'on' : ''}`} aria-pressed={dock} title={dock ? 'Float over the page' : 'Keep open beside the page'} aria-label={dock ? 'Float over the page' : 'Keep open beside the page'} onClick={onDock}><Ic n="dock" /></button>
    <button className="btn sm icon ghost" aria-label="Close details" title="Close" onClick={onClose}><Ic n="x" /></button>
  </>
  if (!e) return <div className="insp-in"><div className="insp-h"><p className="eyebrow">Inspector</p>{tools}</div><p className="insp-none">Select an entry to see its details and links here.</p></div>
  const other = (l: LinkPair) => (l.a.id === e.id ? l.b : l.a)
  return (
    <div className="insp-in reveal">
      {/* S No is the heading; panel controls sit beside it */}
      <div className="insp-h"><h2 className="num insp-id">{e.sno}</h2>{tools}</div>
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
      <p className="insp-sec"><span>Links to review</span><span className="num">{open.length}</span></p>
      {open.length ? open.map((l) => (
        <div key={`${l.a.id}-${l.b.id}`} className="insp-links">
          <button className="lnk num insp-go" title="Show in Search and link" onClick={() => onShow(other(l).id)}>{other(l).sno}</button> <span className="insp-none">{fmtDate(other(l).date)}</span>
          <p className="insp-other">{other(l).input}</p>
          <p className="insp-none">{l.why}</p>
          <div className="insp-act">
            <button className="btn sm primary" onClick={() => decide(l, 'confirmed')}><Ic n="check" />Confirm</button>
            <button className="btn sm" onClick={() => decide(l, 'rejected')}>Reject</button>
            <button className="btn sm ghost" onClick={() => decide(l, 'later')}><Ic n="clock" />Later</button>
          </div>
        </div>
      )) : <p className="insp-none">Nothing waiting for a decision.</p>}
      <p className="insp-sec"><span>Decided links</span><span className="num">{links.length}</span></p>
      {links.length ? links.map((l) => (
        <div key={`${l.a.id}-${l.b.id}`} className="insp-links">
          <span className={`badge st-${l.status}`}>{l.status}</span> <button className="lnk num insp-go" title="Show in Search and link" onClick={() => onShow(other(l).id)}>{other(l).sno}</button>
          <p className="insp-none">{l.why}</p>
        </div>
      )) : <p className="insp-none">No confirmed or rejected links for this entry yet.</p>}
      <div className="insp-foot">
        <button className="btn sm" onClick={() => onEdit(e.id)}>Edit</button>
        <button className="btn sm danger" onClick={async () => { await window.api.deleteEntry(e.id); onClose(); dispatchEvent(new Event('links'))
          toast(`${e.sno} deleted.`, ['Undo', async () => { await window.api.undeleteEntry(e.id); dispatchEvent(new Event('links')) }]) }}>Delete</button>
        <span className="spacer" />
        <button className="btn sm icon ghost insp-up" aria-label="Previous entry" title="Previous entry" onClick={() => onStep(-1)}><Ic n="chevron" /></button>
        <button className="btn sm icon ghost insp-down" aria-label="Next entry" title="Next entry" onClick={() => onStep(1)}><Ic n="chevron" /></button>
      </div>
    </div>
  )
}
