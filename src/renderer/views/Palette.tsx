import { useEffect, useMemo, useRef, useState } from 'react'
import type { Entry, Lists } from '../../preload'
import { ui } from '@edition/ui'
import { Ic } from '../ui'

export type Cmd = { g: string; t: string; ic: string; k?: string; run: () => void }

// Ctrl/Cmd K: fixed commands and profiles, plus matching names, numbers and entries once 2+ letters are typed.
export default function Palette({ base, lists, onClose, onEntry, onProfile }: {
  base: Cmd[]; lists: Lists; onClose: () => void; onEntry: (id: number) => void; onProfile: (k: string, id: number, name: string) => void
}) {
  const [q, setQ] = useState(''), [cur, setCur] = useState(0), [hits, setHits] = useState<Entry[]>([]), [found, setFound] = useState<Cmd[]>([])
  const ul = useRef<HTMLUListElement>(null)
  const profiles = useMemo<Cmd[]>(() => ui.profiles(lists).map((p) => ({ g: 'Profiles', t: `Profile: ${p.label}`, ic: p.icon, run: () => onProfile(p.kind, p.id, p.label) })), [lists])
  useEffect(() => {
    const s = q.trim()
    if (s.length < 2) { setHits([]); setFound([]); return }
    let off = false // a slow answer for an older text is dropped
    const t = setTimeout(async () => {
      const [es, ps] = await Promise.all([window.api.search({ text: s }), ui.find?.(s) ?? []])
      if (off) return
      setHits(es.slice(0, 8)); setFound(ps.map((p) => ({ g: 'Profiles', t: p.label, ic: p.icon, run: () => onProfile(p.kind, p.id, p.label.split(' · ')[0]) })))
    }, 120)
    return () => { off = true; clearTimeout(t) }
  }, [q])

  const s = q.trim().toLowerCase()
  const has = (c: Cmd) => !s || c.t.toLowerCase().includes(s)
  const items: Cmd[] = [
    ...base.filter(has), ...found, ...profiles.filter(has).slice(0, 6),
    ...hits.map((e) => ({ g: 'Entries', t: `${e.sno} · ${e.input}`, ic: 'search', run: () => onEntry(e.id) }))
  ].slice(0, 40)
  const at = Math.min(cur, Math.max(0, items.length - 1))
  useEffect(() => { ul.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [at])
  const run = (i: number) => { const c = items[i]; onClose(); c?.run() }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setCur(Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))) }
    else if (e.key === 'Enter') { e.preventDefault(); run(at) }
    else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); onClose() }
  }

  let g = ''
  return <>
    <div className="scrim" onClick={onClose} />
    <div className="palette" role="dialog" aria-label="Command palette">
      <input autoFocus placeholder="Search anything: name, number, place, entry or command…" aria-label="Command" role="combobox" aria-expanded="true" aria-controls="palList"
        aria-activedescendant={items.length ? `pal${at}` : undefined} value={q} onChange={(e) => { setQ(e.target.value); setCur(0) }} onKeyDown={key} />
      <ul id="palList" role="listbox" ref={ul}>
        {items.map((c, i) => {
          const head = c.g !== g ? (g = c.g) : null
          return [head && <li key={'g' + head} className="grp-t" role="presentation">{head}</li>,
            <li key={c.g + c.t + i} id={`pal${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setCur(i)} onClick={() => run(i)}>
              <Ic n={c.ic} /><span className="clip">{c.t}</span>{c.k && <span className="k"><kbd>{c.k}</kbd></span>}</li>]
        })}
        {!items.length && <li className="grp-t" role="presentation">Nothing matches.</li>}
      </ul>
    </div>
  </>
}
