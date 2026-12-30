import { useEffect, useRef, useState, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { FileRow, OpenFile, PickedFile } from '../../preload'
import { drawPage, openPdf, readFiles } from '../reader'
import { Hl, Ic, toast } from '../ui'

const STATE = { waiting: 'Waiting to be read', reading: 'Reading the text…', done: 'Text read', failed: 'Could not be read', none: 'Old Word file: save a copy to open it' }

// Search result text when the match is inside a file.
export const FileHit = ({ s, q }: { s: string; q?: string }) => <span className="f-hit"><Ic n="clip" /><Hl s={s} q={q} /></span>

const busy = (s: FileRow['state']) => s === 'waiting' || s === 'reading'
const Spin = () => <i className="f-spin" aria-hidden="true" />

// Spread on an element to let files be dropped on it; entryId = attach at once, else onFiles gets them to keep until the save.
export const dropTo = (entryId: number | undefined, onFiles?: (files: PickedFile[]) => void) => ({
  onDragOver: (e: DragEvent<HTMLElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; e.currentTarget.dataset.drop = ''
  },
  onDragLeave: (e: DragEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) delete e.currentTarget.dataset.drop },
  onDrop: async (e: DragEvent<HTMLElement>) => {
    delete e.currentTarget.dataset.drop
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    const r = await window.api.dropFiles([...e.dataTransfer.files], entryId)
    onFiles?.(r.files)
    if (entryId && r.added) { readFiles(); dispatchEvent(new Event('files')) }
    if (r.refused.length) toast(`Not added: ${r.refused.map((n) => n || 'a file not saved on this computer').join(', ')}. Only photos, PDF, Word and text files can be attached.`)
    else if (entryId && r.added) toast(`${r.added} file${r.added > 1 ? 's' : ''} attached.`)
  }
})

// Attachments in the details panel.
export function EntryFiles({ id }: { id: number }) {
  const [files, setFiles] = useState<FileRow[]>([]), [thumbs, setThumbs] = useState<Record<number, string>>({}), [view, setView] = useState<number>()
  useEffect(() => {
    let off = false
    const load = () => window.api.files(id).then((fs) => !off && setFiles(fs), () => {})
    load(); addEventListener('files', load)
    return () => { off = true; removeEventListener('files', load) }
  }, [id])
  useEffect(() => { for (const f of files) if (f.mime.startsWith('image/') && !thumbs[f.id]) window.api.preview(f.id).then((p) => p && setThumbs((x) => ({ ...x, [f.id]: p })), () => {}) }, [files])
  const left = files.filter((f) => busy(f.state)).length
  return <>
    <p className="insp-sec"><span>Attachments</span><span className="num">{files.length}</span></p>
    <div className="fl-add"><button className="btn sm" onClick={async () => { if (await window.api.attach(id)) { readFiles(); dispatchEvent(new Event('files')) } }}><Ic n="clip" />Attach files</button><small>or drop them on this panel</small></div>
    {left > 0 && <div className="fl-p" role="status"><Spin /><span>Reading files: {files.length - left} of {files.length} done</span><progress max={files.length} value={files.length - left} /></div>}
    {files.length > 0 && <div className="fl">{files.map((f) => (
      <button key={f.id} className="fl-i" onClick={() => setView(f.id)}>
        {thumbs[f.id] ? <img src={thumbs[f.id]} alt="" /> : <Ic n="report" />}<span><b>{f.name}</b><small>{STATE[f.state]}</small></span>{f.state === 'reading' ? <Spin /> : <Ic n="eye" />}
      </button>))}</div>}
    {view && <FileViewer id={view} ids={files.map((f) => f.id)} onGo={setView} onClose={() => setView(undefined)} />}
  </>
}

function PdfPages({ bytes }: { bytes: Uint8Array<ArrayBuffer> }) {
  const [doc, setDoc] = useState<PDFDocumentProxy>(), [n, setN] = useState(1), [err, setErr] = useState(''), box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let d: PDFDocumentProxy | undefined, off = false
    openPdf(bytes.slice()).then((x) => { d = x; if (off) x.loadingTask.destroy(); else setDoc(x) }, (e) => setErr(/password/i.test(String(e?.name)) ? 'This PDF has a password. Save a copy to open it.' : 'This PDF could not be opened.'))
    return () => { off = true; d?.loadingTask.destroy() }
  }, [bytes])
  useEffect(() => {
    if (!doc) return
    let off = false
    doc.getPage(n).then((p) => drawPage(p, Math.min(2400, box.current!.clientWidth * devicePixelRatio))).then((c) => { if (!off && box.current) { box.current.replaceChildren(c); box.current.parentElement!.scrollTop = 0 } }, () => !off && setErr('This page could not be shown.'))
    return () => { off = true }
  }, [doc, n])
  if (err) return <p className="fv-msg">{err}</p>
  return <><div ref={box} className="fv-page" />{doc && doc.numPages > 1 && <div className="fv-nav">
    <button className="btn sm" disabled={n < 2} onClick={() => setN(n - 1)}>Previous</button><span className="num">{n} / {doc.numPages}</span><button className="btn sm" disabled={n >= doc.numPages} onClick={() => setN(n + 1)}>Next</button></div>}</>
}
function Picture({ f }: { f: OpenFile }) {
  const [src, setSrc] = useState('')
  useEffect(() => { const u = URL.createObjectURL(new Blob([f.bytes], { type: f.mime })); setSrc(u); return () => URL.revokeObjectURL(u) }, [f.id])
  return src ? <img src={src} alt={f.name} /> : null
}

// The file on the left, what was read from it on the right.
export function FileViewer({ id, ids = [id], onGo, onClose }: { id: number; ids?: number[]; onGo?: (id: number) => void; onClose: () => void }) {
  const [f, setF] = useState<OpenFile>(), [err, setErr] = useState(''), close = useRef<HTMLButtonElement>(null)
  // The bytes are kept when only the text or the finds change, so the page doesn't jump.
  const load = () => window.api.openFile(id).then((x) => { setErr(''); setF((o) => (o?.id === x.id ? { ...x, bytes: o.bytes } : x)) }, () => setErr('This file could not be opened. It may be damaged or missing.'))
  useEffect(() => { load(); addEventListener('files', load); return () => removeEventListener('files', load) }, [id])
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null; close.current?.focus()
    // Keys stay in the viewer: the page behind must not react to them.
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } else if (!e.metaKey && !e.ctrlKey && e.key !== 'Tab') e.stopPropagation() }
    addEventListener('keydown', k, true); return () => { removeEventListener('keydown', k, true); from?.focus() }
  }, [])
  const decide = async (kind: string, name: string, add: boolean) => {
    const links = await window.api.decideFound(id, kind, name, add); load()
    if (!add) return
    dispatchEvent(new CustomEvent('found', { detail: { entry: f!.entry_id, kind, name } })); dispatchEvent(new Event('links'))
    toast(`${name} added to ${f!.sno}.${links ? ` ${links} possible link${links > 1 ? 's' : ''} to review.` : ''}`)
  }
  const i = ids.indexOf(id)
  return createPortal(<>
    <div className="scrim" onClick={onClose} />
    <div className="card fv" role="dialog" aria-modal="true" aria-label={f?.name ?? 'Attachment'}>
      <header className="card-h"><h2 className="fv-name">{f?.name ?? 'Opening…'}</h2>{f && <span className="card-meta num">{f.sno}</span>}<span className="spacer" />
        {ids.length > 1 && <><button className="btn sm" disabled={i < 1} onClick={() => onGo?.(ids[i - 1])}>Previous file</button><button className="btn sm" disabled={i >= ids.length - 1} onClick={() => onGo?.(ids[i + 1])}>Next file</button></>}
        <button className="btn sm" onClick={() => window.api.exportFile(id)}><Ic n="download" />Save a copy</button>
        <button ref={close} className="btn sm icon ghost" aria-label="Close" onClick={onClose}><Ic n="x" /></button></header>
      <div className="fv-b">
        <div className="fv-doc">{err ? <p className="fv-msg">{err}</p> : f && (f.kind === 'pdf' ? <PdfPages key={f.id} bytes={f.bytes} /> : f.kind === 'image' ? <Picture key={f.id} f={f} />
          : f.kind === 'text' && f.text != null ? <pre className="fv-text">{f.text}</pre> : <p className="fv-msg">{busy(f.state) && <Spin />}{STATE[f.state]}</p>)}</div>
        {f && <aside className="fv-side">
          {busy(f.state) && <div className="fl-p" role="status"><Spin /><span>{f.state === 'reading' ? 'Reading the text…' : 'Next in line to be read'}</span><small>You can close this and keep working.</small></div>}
          {f.state === 'failed' && <p className="hint">The text could not be read. <button className="lnk" onClick={async () => { await window.api.readAgain(id); load(); readFiles() }}>Try again</button></p>}
          {!!f.ocr && !!f.text && <p className="hint">Read from a picture, so check it against the original.</p>}
          {!!f.found.length && <><h3>Found in this file</h3><p className="hint">Nothing is added until you confirm it.</p>
            <ul className="fv-found">{f.found.map((x) => <li key={x.kind + x.name}><small>{x.label}</small><b className="num">{x.name}</b>{!!x.also.length && <small>Also in {x.also.join(', ')}</small>}
              <span><button className="btn sm primary" onClick={() => decide(x.kind, x.name, true)}><Ic n="check" />Confirm</button><button className="btn sm" onClick={() => decide(x.kind, x.name, false)}>Ignore</button></span></li>)}</ul></>}
          {!!f.details.length && <><h3>Other details in it</h3><dl className="fv-det">{f.details.map((x) => <div key={x.label + x.value}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}</dl></>}
          {f.state === 'done' && f.kind !== 'text' && (f.text?.trim() ? <><h3>Text read</h3><pre className="fv-read">{f.text}</pre></> : <p className="hint">No text found in this file.</p>)}
          {f.state === 'done' && f.kind === 'text' && !f.found.length && <p className="hint">Search finds the words of this file.</p>}
        </aside>}
      </div>
    </div>
  </>, document.body)
}
