import { useEffect, useState } from 'react'
import { HoldButton, Ic, toast } from '../ui'

// Multi-select on result rows: checkboxes, X on the focused row, and the floating bar for bulk actions.
export function usePicked(has: (id: number) => boolean) {
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const flip = (ids: number[], on: boolean) => setPicked((p) => { const n = new Set(p); ids.forEach((i) => (on ? n.add(i) : n.delete(i))); return n })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'x' && e.key !== 'X') || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName) || e.metaKey || e.ctrlKey) return
      const id = Number((document.activeElement as HTMLElement)?.closest<HTMLElement>('.row[data-id]')?.dataset.id)
      if (id) { e.preventDefault(); setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n }) }
    }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  return { picked, flip, ids: [...picked].filter(has), clear: () => setPicked(new Set()) }
}

export default function SelBar({ ids, clear, reload, onReport, version }: { ids: number[]; clear: () => void; reload: () => void; onReport?: (ids: number[]) => void; version: unknown }) {
  // Link vs Unlink follows what the picked entries already are
  const [ls, setLs] = useState({ pairs: 0, linked: 0 })
  useEffect(() => { if (ids.length > 1) window.api.selectionLinks(ids).then(setLs); else setLs({ pairs: 0, linked: 0 }) }, [ids.join(), version])
  const unlinkAll = async () => { await window.api.unlinkSelected(ids); toast(`${ids.length} entries unlinked.`); clear(); reload(); dispatchEvent(new Event('links')) }
  const linkAll = async () => { const n = await window.api.linkSelected(ids); toast(`${ids.length} entries linked (${n} pair${n > 1 ? 's' : ''}).`); clear(); reload() }
  const delAll = async () => {
    const gone = ids
    await Promise.all(gone.map((i) => window.api.deleteEntry(i))); clear(); reload()
    toast(`${gone.length} ${gone.length > 1 ? 'entries' : 'entry'} deleted.`, ['Undo', async () => { await Promise.all(gone.map((i) => window.api.undeleteEntry(i))); reload() }])
  }
  return (
    <div className={`selbar ${ids.length ? 'show' : ''}`} role="toolbar" aria-label="Selection actions" inert={!ids.length}>
      <span className="stack" aria-hidden="true">{Array.from({ length: Math.min(ids.length, 4) }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}<b><span key={ids.length}>{ids.length}</span></b></span>
      <span className="lbl" aria-live="polite">{ids.length} selected</span><span className="sel-sep" />
      {(ids.length < 2 || ls.linked < ls.pairs) && <button className="btn sm" disabled={ids.length < 2} onClick={linkAll} title={ids.length < 2 ? 'Pick at least two entries' : undefined}><Ic n="link" />Link selected</button>}
      {ls.linked > 0 && <button className="btn sm" onClick={unlinkAll}><Ic n="x" />Unlink selected</button>}
      <button className="btn sm" onClick={() => onReport?.(ids)}><Ic n="report" />Add to report</button>
      <HoldButton cls="sm danger" onConfirm={delAll}><Ic n="trash" />Hold to delete</HoldButton>
      <button className="btn sm icon ghost" aria-label="Clear selection" onClick={clear}><Ic n="x" /></button>
    </div>
  )
}
