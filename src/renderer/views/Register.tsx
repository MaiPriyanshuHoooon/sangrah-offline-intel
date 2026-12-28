import { useEffect, useMemo, useRef, useState } from 'react'
import { FileHit } from './Files'
import type { Entry, Filter, Lists } from '../../preload'
import { CatChip, Empty, Hl, RowMenu, blankClick, Ic, LinkBadge, Seg, Skeleton, catKey, fmtDate, toast } from '../ui'
import SelBar, { usePicked } from './SelBar'

type Group = 'location' | 'formation' | 'appointments' | 'none'
const GROUP_NOUN = { location: 'location', formation: 'formation', appointments: 'appointment', none: '' }

// short chip names when space is tight (army short forms)
const SHORT: Record<string, string> = { ELINT: 'EL', HUMINT: 'HUM', IMINT: 'IM', OBS: 'OBS', OSINT: 'OS', SIGINT: 'SIG', TECHINT: 'TECH' }

export default function Register({ lists, text: topText = '', focus, only, onAll, onOpen, onSelect, onNew, onReport }: { lists: Lists; text?: string; focus?: { id: number; n: number }; only?: number[]; onAll?: () => void; onOpen: (id: number) => void; onSelect?: (id: number) => void; onNew: () => void; onReport?: (ids: number[]) => void }) {
  const [f, setF] = useState<Filter>({})
  const [text, setText] = useState(topText)
  useEffect(() => setText(topText), [topText])
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [group, setGroup] = useState<Group>('location')
  const [order, setOrder] = useState<'new' | 'most'>('new')
  const [cur, setCur] = useState<number>()
  const [flash, setFlash] = useState<number>()
  const done = useRef(0)

  // A jump from elsewhere: once rows are in, scroll that entry to the top of the view and flash it.
  useEffect(() => {
    if (!focus || !rows || done.current === focus.n) return
    const el = document.querySelector<HTMLElement>(`.main .row[data-id="${focus.id}"]`)
    if (!el) return
    done.current = focus.n
    setCur(focus.id); setFlash(focus.id)
    el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    el.focus({ preventScroll: true })
    setTimeout(() => setFlash(undefined), 1800)
  }, [focus?.n, rows])

  // Debounce typing so each key press doesn't hit the DB.
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, text: text || undefined })), 200); return () => clearTimeout(t) }, [text])
  const reload = () => window.api.search(f).then((r) => setRows(only ? r.filter((e) => only.includes(e.id)) : r))
  useEffect(() => { reload(); addEventListener('links', reload); return () => removeEventListener('links', reload) }, [f, only])

  const { picked, flip, ids, clear: unpick } = usePicked((i) => !!rows?.some((r) => r.id === i))

  const set = (k: keyof Filter, v: string) => setF((x) => ({ ...x, [k]: v === '' ? undefined : k === 'from' || k === 'to' || k === 'priority' ? v : Number(v) }))
  const active = Object.values(f).some((v) => v != null)
  const clear = () => { setF({}); setText('') }

  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>()
    for (const r of rows ?? []) {
      const keys = group === 'none' ? ['All results'] : group === 'appointments' ? (r.appointments ? r.appointments.split(', ') : ['None identified']) : [r[group]]
      for (const k of keys) m.set(k, [...(m.get(k) ?? []), r])
    }
    // newest: the group holding the latest entry first (rows arrive newest first); most: biggest group first
    return [...m].sort((a, b) => (order === 'new' ? b[1][0].date.localeCompare(a[1][0].date) || b[1][0].id - a[1][0].id : b[1].length - a[1].length))
  }, [rows, group, order])

  const select = (id: number) => { setCur(id); onSelect?.(id) }

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Search and link</h1><p className="sub">Filter on any field. Results are grouped by what they share.</p></div>
      </header>

      {/* line 1: categories far left, dates far right. line 2: group by left, order right */}
      <div className="filters fbar">
        <span className="fb-cats">{lists.categories.map((c) => (
          <label key={c.id} className="chip-opt" data-cat={catKey(c.name)} title={c.name}>
            <input type="checkbox" checked={f.category_id === c.id} onChange={() => setF((x) => ({ ...x, category_id: x.category_id === c.id ? undefined : c.id }))} />
            <span><span className="full">{c.name}</span><span className="short">{SHORT[c.name.split(/[\s/]/)[0].toUpperCase()] ?? c.name}</span></span>
          </label>
        ))}</span>
        <div className="vh-dates">
          <span className="fb-date"><span>From</span><input type="date" aria-label="From date" value={f.from ?? ''} onChange={(e) => set('from', e.target.value)} />
            <span>to</span><input type="date" aria-label="To date" value={f.to ?? ''} onChange={(e) => set('to', e.target.value)} /></span>
          <button className="btn ghost sm" onClick={clear} disabled={!active && !text}>Clear</button>
        </div>
        <span className="fb-break" />
        <span className="fb-grp"><span className="meta">Group by</span>
          <Seg sm value={group} onChange={setGroup} items={[['location', 'Location'], ['formation', 'Formation'], ['appointments', 'Appointment'], ['none', 'None']]} /></span>
        <span className="fb-order"><Seg sm value={order} onChange={setOrder} items={[['new', 'Newest first'], ['most', 'Most entries']]} /></span>
      </div>

      {only && <div className="only-bar"><span>Showing the <b className="num">{only.length}</b> entries from the area drawn on the map</span><button className="btn sm ghost" onClick={onAll}>Show all</button></div>}
      {/* count just above the entries */}
      {!!rows?.length && <div className="res-line">
        <span className="meta"><span className="num">{rows.length}</span> {active || text ? 'matching ' : ''}{rows.length === 1 ? 'entry' : 'entries'}{group !== 'none' && <> in <span className="num">{groups.length}</span> {GROUP_NOUN[group]}{groups.length === 1 ? '' : 's'}</>}</span>
      </div>}

      {!rows ? <Skeleton rows={6} />
        : !rows.length ? (
          <div className="card">{active || text
            ? <Empty title="No entries match" body="Try a wider date range or fewer filters."><button className="btn sm" onClick={clear}>Clear filters</button></Empty>
            : <Empty title="Record your first input" body="Entries you save show up here, newest first."><button className="btn primary sm" onClick={onNew}><Ic n="entry" />New entry</button></Empty>}</div>
        ) : (
          <div className="stagger">{groups.map(([k, es]) => (
            <section key={k} className="card grp">
              <header className="grp-h"><GroupCheck ids={es.map((r) => r.id)} picked={picked} flip={flip} label={k} /><span className="ent-name">{k}</span><span className="card-meta"><span className="num">{es.length}</span> entries</span></header>
              <div className="rows">{es.map((r) => (
                <div key={r.id} data-id={r.id} className={`row ${cur === r.id ? 'cur' : ''} ${flash === r.id ? 'flash' : ''} ${picked.has(r.id) ? 'selected' : ''}`} tabIndex={0}
                  onClick={(e) => blankClick(e) && select(r.id)} onFocus={() => setCur(r.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}>
                  <label className="ck" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.sno}`} checked={picked.has(r.id)} onChange={(e) => flip([r.id], e.target.checked)} /></label>
                  <span className="r-id num"><Hl s={r.sno} q={text} /></span><span className="r-date num">{fmtDate(r.date).slice(0, 6)}</span>
                  <span className="r-loc"><span className="ent-name"><Hl s={r.location} q={text} /></span></span><span className="r-form"><Hl s={r.formation} q={text} /></span>
                  <span className="r-cat"><CatChip c={r.category} /></span><span className="r-text">{r.file_hit ? <FileHit s={r.file_hit} q={text} /> : <Hl s={r.input} q={text} />}</span><span className="r-st"><LinkBadge l={r.link} /></span>
                  <RowMenu sno={r.sno} onEdit={() => onOpen(r.id)} onDelete={async () => { await window.api.deleteEntry(r.id); reload(); toast(`${r.sno} deleted.`, ['Undo', async () => { await window.api.undeleteEntry(r.id); reload() }]) }} />
                </div>
              ))}</div>
            </section>
          ))}</div>
        )}
      <SelBar ids={ids} clear={unpick} reload={reload} onReport={onReport} version={rows} />
    </div>
  )
}

// Group header checkbox: on, off or mixed for its rows.
function GroupCheck({ ids, picked, flip, label }: { ids: number[]; picked: Set<number>; flip: (ids: number[], on: boolean) => void; label: string }) {
  const on = ids.filter((i) => picked.has(i)).length
  return <label className="ck"><input type="checkbox" aria-label={`Select all in ${label}`} checked={on > 0 && on === ids.length}
    ref={(el) => { if (el) el.indeterminate = on > 0 && on < ids.length }} onChange={(e) => flip(ids, e.target.checked)} /></label>
}
