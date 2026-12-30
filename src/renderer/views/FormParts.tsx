import { useEffect, useState, type ReactNode } from 'react'
import type { Duplicate, Lists, PickedFile } from '../../preload'
import { CREDIBILITY, RELIABILITY } from '../../shared/validate'
import { Ic, Select, fmtDate, toast } from '../ui'
import { readFiles } from '../reader'
import { FileViewer, dropTo } from './Files'
import { kmBetween, placeNear } from './MapView'

// Entry-form pieces both editions use.

// Attachments: files can be picked before the first save; flush(id) stores them once the entry exists.
export function useAttachments(entryId?: number) {
  const [files, setFiles] = useState<{ id: number; name: string; mime: string }[]>([])
  const [previews, setPreviews] = useState<Record<number, string>>({})
  const [picked, setPicked] = useState<PickedFile[]>([]), [view, setView] = useState<number>()
  const load = (id: number) => window.api.files(id).then(setFiles, () => {})
  useEffect(() => { for (const f of files) if (f.mime.startsWith('image/') && !previews[f.id]) window.api.preview(f.id).then((p) => p && setPreviews((x) => ({ ...x, [f.id]: p })), () => {}) }, [files])
  useEffect(() => {
    if (!entryId) return
    const reload = () => load(entryId)
    reload(); addEventListener('files', reload); return () => removeEventListener('files', reload)
  }, [entryId])
  const flush = async (id: number) => {
    if (!picked.length) return
    const failed = await window.api.attachPicked(id, picked.map((f) => f.id))
    setPicked([]); load(id); readFiles()
    if (failed.length) toast(`Entry saved, but could not read: ${failed.join(', ')}. Attach again.`)
  }
  const add = async () => {
    if (entryId) { if (await window.api.attach(entryId)) { load(entryId); readFiles() } }
    else { const f = await window.api.pickFiles(); setPicked((x) => [...x, ...f]) }
  }
  const field = (
    <div className="field"><label>Attachments</label>
      <div className="att-list">
        {files.map((f) => (
          <button type="button" key={f.id} className="att" onClick={() => setView(f.id)} title="Open">
            {previews[f.id] ? <img src={previews[f.id]} alt="" /> : <Ic n="report" />}<span>{f.name}</span>
          </button>
        ))}
        {picked.map((f) => (
          <span key={`p${f.id}`} className="att">
            {f.preview ? <img src={f.preview} alt="" /> : <Ic n="report" />}<span>{f.name}</span>
            <button type="button" className="att-x" aria-label={`Remove ${f.name}`} title="Remove" onClick={() => setPicked((x) => x.filter((y) => y.id !== f.id))}><Ic n="x" /></button>
          </span>
        ))}
        <button type="button" className="btn sm" onClick={add}><Ic n="entry" />Attach files</button>
        <span className="att-or">or drop them anywhere on this form</span>
      </div>
      <p className="hint">Photos and sketches (PNG, JPG, GIF, WEBP), PDF, Word or text files. Stored encrypted. Their text is read in the background, so search finds it.</p>
      {view && <FileViewer id={view} onClose={() => setView(undefined)} />}
    </div>
  )
  return { field, flush, drop: dropTo(entryId, (f) => setPicked((x) => [...x, ...f])), clear: () => { setFiles([]); setPicked([]); setPreviews({}) } }
}

export function DupBanner({ dups, onBack, onSave }: { dups: Duplicate[]; onBack: () => void; onSave: () => void }) {
  if (!dups.length) return null
  return (
    <div className="dup-banner" role="alert" ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}>
      <Ic n="alert" />
      <div><b>This looks like an input already recorded</b>
        <p>Same day ±1, same place or within 1 km, and nearly the same words.</p>
        {dups.map((x) => <p key={x.id}><span className="num">{x.sno}</span> · {fmtDate(x.date)} · {x.location} · {x.score}% alike — {x.input}</p>)}
      </div>
      <div className="btns">
        <button type="button" className="btn sm" onClick={onBack}>Go back and edit</button>
        <button type="button" className="btn sm primary" onClick={onSave}>Save anyway</button>
      </div>
    </div>
  )
}

export type SaveState = 'idle' | 'saving' | 'saved'
export const SaveButton = ({ status }: { status: SaveState }) => (
  <button type="submit" className={`btn primary save-btn ${status === 'saved' ? 'saved' : ''}`} disabled={status === 'saving'}>
    <span className="sb-lbl">{status === 'saved' ? 'Saved' : status === 'saving' ? 'Saving…' : 'Save entry'}</span>
    <svg className="sb-chk" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  </button>
)

export const GradingSelect = ({ value, onChange }: { value?: string | null; onChange: (v: string | null) => void }): ReactNode => (
  <Select id="f-grading" placeholder="Not graded" value={value ?? ''} onChange={(v) => onChange(v || null)}
    options={RELIABILITY.flatMap((r, i) => CREDIBILITY.map((c, j) => ({ value: `${'ABCDEF'[i]}${j + 1}`, label: `${'ABCDEF'[i]}${j + 1} · ${r}, ${c.toLowerCase()}` })))} />
)

// A point → the saved location within snapKm, else a new one named after the nearest town (or the coordinates). Returns its id.
export async function locationAt(locs: Lists['locations'], lat: number, lon: number, snapKm: number, reload: () => Promise<unknown>) {
  const near = locs.filter((l) => l.lat != null).map((l) => [l, kmBetween(lat, lon, l.lat, l.lon)] as const).sort((a, b) => a[1] - b[1])[0]
  if (near && near[1] <= snapKm) { toast(`Location set to ${near[0].name} (${near[1].toFixed(1)} km away).`); return near[0].id }
  const coords = `${lat.toFixed(4)}, ${lon.toFixed(4)}`, place = await placeNear(lat, lon)
  const name = place && !locs.some((l) => l.name.toLowerCase() === place.toLowerCase()) ? place : place ? `${place} (${coords})` : coords
  const id = await window.api.addListItem('location', { name, lat, lon }); await reload()
  toast(`New location "${name}" added and selected.`)
  return id
}
