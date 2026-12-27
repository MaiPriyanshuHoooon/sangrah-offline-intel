import { useEffect, useRef, useState } from 'react'
import { Empty, Ic, Seg, Select, Skeleton, catKey } from '../../renderer/ui'
import SelBar, { usePicked } from '../../renderer/views/SelBar'
import { api } from '../api'
import type { Filter } from '../entries'
import type { Kind } from '../insight'
import { PRIORITY, VERIFICATION, type PEntry, type PLists } from '../shared'
import Chart from './Chart'
import { EntryRow, names, opts, stationOpts } from './parts'

// "All entries" is the plain register; "Search and link" is the same list with the link chart over it.
export default function Register({ lists, chart, text: topText = '', focus, only, onAll, onOpen, onSelect, onNew, onReport, onProfile }: {
  lists: PLists; chart: boolean; text?: string; focus?: { id: number; n: number }; only?: number[]; onAll: () => void; onOpen: (id: number) => void; onSelect: (id: number) => void; onNew: () => void
  onReport: (ids: number[]) => void; onProfile: (kind: Kind, id: number, name: string) => void
}) {
  const [f, setF] = useState<Filter>({ text: topText || undefined }), [rows, setRows] = useState<PEntry[]>(), [flash, setFlash] = useState<number>()
  const [typed, setTyped] = useState<Record<'person' | 'phone' | 'vehicle', string>>({ person: '', phone: '', vehicle: '' })
  const done = useRef(0)
  // Typing waits a moment so each key press doesn't hit the database.
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, text: topText || undefined, person: typed.person || undefined, phone: typed.phone || undefined, vehicle: typed.vehicle || undefined })), 200); return () => clearTimeout(t) }, [topText, typed])
  const seq = useRef(0)
  const reload = () => { const n = ++seq.current; return api.search(f).then((r) => { if (n === seq.current) setRows(only ? r.filter((e) => only.includes(e.id)) : r) }) }
  useEffect(() => { reload(); addEventListener('links', reload); return () => removeEventListener('links', reload) }, [f, only])
  useEffect(() => {
    if (!focus || !rows || done.current === focus.n) return
    const el = document.querySelector<HTMLElement>(`.main .row[data-id="${focus.id}"]`); if (!el) return
    done.current = focus.n; setFlash(focus.id)
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.focus({ preventScroll: true })
    setTimeout(() => setFlash(undefined), 1800)
  }, [focus?.n, rows])
  const { picked, flip, ids, clear: unpick } = usePicked((i) => !!rows?.some((r) => r.id === i))
  const set = (p: Partial<Filter>) => setF((x) => ({ ...x, ...p }))
  const clear = () => { setTyped({ person: '', phone: '', vehicle: '' }); setF({ text: topText || undefined }) }
  const { text, ...rest } = f, active = Object.values(rest).some((v) => v), num = (v: string) => (v ? Number(v) : undefined)
  const sel = (k: 'station_id' | 'mo_id' | 'source_type_id', ph: string, o: ReturnType<typeof stationOpts>) => <Select label={ph} placeholder={ph} value={f[k] ? String(f[k]) : ''} onChange={(v) => set({ [k]: num(v) })} options={o} />
  const show = f.drafts ? 'drafts' : f.review ? 'review' : 'all'

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>{chart ? 'Search and link' : 'All entries'}</h1><p className="sub">{chart ? 'Find a person, phone, vehicle or place and see what it is connected to.' : 'Every input in the register, newest first.'}</p></div>
        <div className="vh-act"><Seg sm value={show} onChange={(v) => set({ drafts: v === 'drafts' || undefined, review: v === 'review' || undefined })} items={[['all', 'Register'], ['review', 'Due for review'], ['drafts', 'Drafts']]} /></div></header>
      <div className="filters fbar p-fbar">
        {(['person', 'phone', 'vehicle'] as const).map((k) => <input key={k} className="p-in" type="search" aria-label={k === 'person' ? 'Person or alias' : k === 'phone' ? 'Phone, part of it is enough' : 'Vehicle, part of it is enough'} placeholder={k === 'person' ? 'Person or alias' : k === 'phone' ? 'Phone' : 'Vehicle'} value={typed[k]} onChange={(e) => setTyped((x) => ({ ...x, [k]: e.target.value }))} />)}
        {sel('station_id', 'Police station', stationOpts(lists))}{sel('mo_id', 'Modus operandi', opts(lists.mos))}{sel('source_type_id', 'Source type', opts(lists.sources))}
        <Select label="Verification" placeholder="Verification" value={f.verification ?? ''} onChange={(v) => set({ verification: v || undefined })} options={names(VERIFICATION)} />
        <Select label="Priority" placeholder="Priority" value={f.priority ?? ''} onChange={(v) => set({ priority: v || undefined })} options={names(PRIORITY)} />
        <span className="fb-break" />
        <span className="fb-cats">{lists.categories.map((c) => (
          <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}><input type="checkbox" checked={f.category_id === c.id} onChange={() => set({ category_id: f.category_id === c.id ? undefined : c.id })} /><span>{c.name}</span></label>))}</span>
        <span className="fb-date"><span>From</span><input type="date" aria-label="From date" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} /><span>to</span><input type="date" aria-label="To date" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} />
          <button className="btn ghost sm" onClick={clear} disabled={!active}>Clear</button></span>
      </div>
      {only && <div className="only-bar"><span>Showing the <b className="num">{only.length}</b> entries from the area drawn on the map</span><button className="btn sm ghost" onClick={onAll}>Show all</button></div>}
      {!rows ? <Skeleton rows={6} /> : !rows.length ? (
        <div className="card">{active || text || only ? <Empty title="No entries match" body="Try a wider date range or fewer filters."><button className="btn sm" onClick={clear}>Clear filters</button></Empty>
          : <Empty title="Record your first input" body="Entries you save show up here, newest first."><button className="btn primary sm" onClick={onNew}><Ic n="entry" />New entry</button></Empty>}</div>
      ) : <>
        {chart && !f.drafts && <Chart rows={rows} q={typed.person || typed.phone || typed.vehicle || topText} onProfile={onProfile} onSelect={onSelect} version={rows} />}
        <section className="card grp"><header className="card-h"><h2>{active || text ? 'Matching entries' : 'Entries'}</h2><span className="card-meta num">{rows.length === 500 ? 'Newest 500' : rows.length}</span></header>
          <div className="rows">{rows.map((e) => <EntryRow key={e.id} e={e} q={typed.person || topText} onSelect={e.draft ? onOpen : onSelect} onOpen={onOpen} reload={reload} pick={{ on: picked.has(e.id), flip }} cls={flash === e.id ? 'flash' : ''} />)}</div></section>
      </>}
      <SelBar ids={ids} clear={unpick} reload={reload} onReport={onReport} version={rows} />
    </div>
  )
}
