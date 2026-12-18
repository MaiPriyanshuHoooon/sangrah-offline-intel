import { useEffect, useMemo, useRef, useState } from 'react'
import type { Entry, Filter, Lists } from '../../preload'
import { CatChip, Empty, Hl, Ic, LinkBadge, Seg, Select, Skeleton, catKey, fmtDate, formationPaths, HoldButton, toast } from '../ui'

type Group = 'location' | 'formation' | 'appointments' | 'none'
const GROUP_NOUN = { location: 'location', formation: 'formation', appointments: 'appointment', none: '' }

export default function Register({ lists, text: topText = '', focus, onOpen, onSelect, onNew, onReport }: { lists: Lists; text?: string; focus?: { id: number; n: number }; onOpen: (id: number) => void; onSelect?: (id: number) => void; onNew: () => void; onReport?: (ids: number[]) => void }) {
  const [f, setF] = useState<Filter>({})
  const [text, setText] = useState(topText)
  useEffect(() => setText(topText), [topText])
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [group, setGroup] = useState<Group>('location')
  const [only, setOnly] = useState<Set<string>>(new Set()) // picked groups; empty = show all
  useEffect(() => setOnly(new Set()), [group])
  const [cur, setCur] = useState<number>()
  const formations = useMemo(() => formationPaths(lists.formations), [lists])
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
  const reload = () => window.api.search(f).then(setRows)
  useEffect(() => { reload(); addEventListener('links', reload); return () => removeEventListener('links', reload) }, [f])

  // Multi-select: checkboxes, X on the focused row, floating bar for bulk actions.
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
  const ids = [...picked].filter((i) => rows?.some((r) => r.id === i))
  const snoOf = (i: number) => rows?.find((r) => r.id === i)?.sno ?? ''
  const linkAll = async () => { const n = await window.api.linkSelected(ids); toast(`${ids.length} entries linked (${n} pair${n > 1 ? 's' : ''}).`); setPicked(new Set()); reload() }
  const delAll = async () => {
    const gone = ids
    await Promise.all(gone.map((i) => window.api.deleteEntry(i))); setPicked(new Set()); reload()
    toast(`${gone.length} ${gone.length > 1 ? 'entries' : 'entry'} deleted.`, ['Undo', async () => { await Promise.all(gone.map((i) => window.api.undeleteEntry(i))); reload() }])
  }

  const set = (k: keyof Filter, v: string) => setF((x) => ({ ...x, [k]: v === '' ? undefined : k === 'from' || k === 'to' || k === 'priority' ? v : Number(v) }))
  const active = Object.values(f).some((v) => v != null)
  const clear = () => { setF({}); setText('') }

  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>()
    for (const r of rows ?? []) {
      const keys = group === 'none' ? ['All results'] : group === 'appointments' ? (r.appointments ? r.appointments.split(', ') : ['None identified']) : [r[group]]
      for (const k of keys) m.set(k, [...(m.get(k) ?? []), r])
    }
    return [...m].sort((a, b) => b[1].length - a[1].length)
  }, [rows, group])

  const pick = (k: keyof Filter, label: string, items: { id: number; name: string; depth?: number }[]) => (
    <Select label={label} placeholder={label} value={f[k] == null ? '' : String(f[k])} onChange={(v) => set(k, v)}
      options={items.map((i) => ({ value: String(i.id), label: i.name, depth: i.depth }))} />
  )
  const select = (id: number) => { setCur(id); onSelect?.(id) }

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Search and link</h1><p className="sub">Filter on any field. Results are grouped by what they share.</p></div>
      </header>

      <section className="card">
        <div className="filters">
          <label className="q"><Ic n="search" /><span className="sr">Search</span><input type="search" placeholder="S No, place or any word in the input…" value={text} onChange={(e) => setText(e.target.value)} /></label>
          {pick('location_id', 'All locations', lists.locations)}
          {pick('formation_id', 'All formations (incl. sub)', formations)}
          {pick('arm_id', 'All arms', lists.arms)}
          {pick('appointment_id', 'All appointments', lists.appointments)}
          <Select label="Priority" placeholder="Any priority" value={f.priority ?? ''} onChange={(v) => set('priority', v)} options={['High', 'Med', 'Low'].map((p) => ({ value: p, label: p }))} />
          <input type="date" aria-label="From date" value={f.from ?? ''} onChange={(e) => set('from', e.target.value)} />
          <input type="date" aria-label="To date" value={f.to ?? ''} onChange={(e) => set('to', e.target.value)} />
          <button className="btn ghost sm" onClick={clear} disabled={!active && !text}>Clear</button>
        </div>
        <div className="fcats">
          {lists.categories.map((c) => (
            <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}>
              <input type="checkbox" checked={f.category_id === c.id} onChange={() => setF((x) => ({ ...x, category_id: x.category_id === c.id ? undefined : c.id }))} /><span>{c.name}</span>
            </label>
          ))}
        </div>
      </section>

      <div className="res-bar">
        <span className="meta"><span className="num">{rows?.length ?? 0}</span> {active || text ? 'matching ' : ''}{rows?.length === 1 ? 'entry' : 'entries'}{group !== 'none' && !!rows?.length && <> in <span className="num">{groups.length}</span> {GROUP_NOUN[group]}{groups.length === 1 ? '' : 's'}</>}</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="meta">Group by</span>
          <Seg sm value={group} onChange={setGroup} items={[['location', 'Location'], ['formation', 'Formation'], ['appointments', 'Appointment'], ['none', 'None']]} />
        </div>
      </div>

      {group !== 'none' && groups.length > 1 && (
        // One chip per group: click to show only it, click again to undo; several can be on at once
        <section className="card grp-index" aria-label={`Filter by ${GROUP_NOUN[group]}`}>
          <header><span className="gi-h">{GROUP_NOUN[group]}s <span className="num">{groups.length}</span></span>
            <span className="meta">{only.size ? `Showing ${only.size} of ${groups.length}` : 'Click to show only those'}</span>
            {!!only.size && <button className="btn sm ghost" onClick={() => setOnly(new Set())}>Show all</button>}</header>
          <div className="gi-list">{groups.map(([k, es]) => (
            <button key={k} className="gi" aria-pressed={only.has(k)} onClick={() => setOnly((o) => { const n = new Set(o); n.has(k) ? n.delete(k) : n.add(k); return n })}>
              <span>{k}</span><span className="num">{es.length}</span></button>
          ))}</div>
        </section>
      )}

      {!rows ? <Skeleton rows={6} />
        : !rows.length ? (
          <div className="card">{active || text
            ? <Empty title="No entries match" body="Try a wider date range or fewer filters."><button className="btn sm" onClick={clear}>Clear filters</button></Empty>
            : <Empty title="Record your first input" body="Entries you save show up here, newest first."><button className="btn primary sm" onClick={onNew}><Ic n="entry" />New entry</button></Empty>}</div>
        ) : (
          <div className="stagger">{groups.filter(([k]) => !only.size || only.has(k)).map(([k, es]) => (
            <section key={k} className="card grp">
              <header className="grp-h"><GroupCheck ids={es.map((r) => r.id)} picked={picked} flip={flip} label={k} /><span className="ent-name">{k}</span><span className="card-meta"><span className="num">{es.length}</span> entries</span></header>
              <div className="rows">{es.map((r) => (
                <div key={r.id} data-id={r.id} className={`row ${cur === r.id ? 'cur' : ''} ${flash === r.id ? 'flash' : ''} ${picked.has(r.id) ? 'selected' : ''}`} tabIndex={0}
                  onClick={() => select(r.id)} onFocus={() => select(r.id)} onDoubleClick={() => onOpen(r.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}>
                  <label className="ck" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.sno}`} checked={picked.has(r.id)} onChange={(e) => flip([r.id], e.target.checked)} /></label>
                  <span className="r-id num"><Hl s={r.sno} q={text} /></span><span className="r-date num">{fmtDate(r.date).slice(0, 6)}</span>
                  <span className="r-loc"><span className="ent-name"><Hl s={r.location} q={text} /></span></span><span className="r-form"><Hl s={r.formation} q={text} /></span>
                  <CatChip c={r.category} /><span className="r-text"><Hl s={r.input} q={text} /></span><LinkBadge l={r.link} />
                </div>
              ))}</div>
            </section>
          ))}</div>
        )}
      <div className={`selbar ${ids.length ? 'show' : ''}`} role="toolbar" aria-label="Selection actions" inert={!ids.length}>
        <span className="stack" aria-hidden="true">{Array.from({ length: Math.min(ids.length, 4) }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}<b><span key={ids.length}>{ids.length}</span></b></span>
        <span className="lbl" aria-live="polite">{ids.length} selected</span><span className="sel-sep" />
        <button className="btn sm" disabled={ids.length < 2} onClick={linkAll} title={ids.length < 2 ? 'Pick at least two entries' : undefined}><Ic n="link" />Link selected</button>
        <button className="btn sm" onClick={() => onReport?.(ids)}><Ic n="report" />Add to report</button>
        <HoldButton cls="sm danger" onConfirm={delAll}><Ic n="trash" />Hold to delete</HoldButton>
        <button className="btn sm icon ghost" aria-label="Clear selection" onClick={() => setPicked(new Set())}><Ic n="x" /></button>
      </div>
    </div>
  )
}

// Group header checkbox: on, off or mixed for its rows.
function GroupCheck({ ids, picked, flip, label }: { ids: number[]; picked: Set<number>; flip: (ids: number[], on: boolean) => void; label: string }) {
  const on = ids.filter((i) => picked.has(i)).length
  return <label className="ck"><input type="checkbox" aria-label={`Select all in ${label}`} checked={on > 0 && on === ids.length}
    ref={(el) => { if (el) el.indeterminate = on > 0 && on < ids.length }} onChange={(e) => flip(ids, e.target.checked)} /></label>
}
