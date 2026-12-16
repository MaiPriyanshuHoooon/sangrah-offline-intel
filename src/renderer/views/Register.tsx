import { useEffect, useMemo, useState } from 'react'
import type { Entry, Filter, Lists } from '../../preload'
import { CatChip, Empty, Ic, LinkBadge, Seg, Skeleton, catKey, fmtDate, formationPaths } from '../ui'

type Group = 'location' | 'formation' | 'appointments' | 'none'

export default function Register({ lists, text: topText = '', onOpen, onSelect, onNew }: { lists: Lists; text?: string; onOpen: (id: number) => void; onSelect?: (id: number) => void; onNew: () => void }) {
  const [f, setF] = useState<Filter>({})
  const [text, setText] = useState(topText)
  useEffect(() => setText(topText), [topText])
  const [rows, setRows] = useState<Entry[] | null>(null)
  const [group, setGroup] = useState<Group>('location')
  const [cur, setCur] = useState<number>()
  const formations = useMemo(() => formationPaths(lists.formations), [lists])

  // Debounce typing so each key press doesn't hit the DB.
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, text: text || undefined })), 200); return () => clearTimeout(t) }, [text])
  useEffect(() => { window.api.search(f).then(setRows) }, [f])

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
    <select aria-label={label} value={(f[k] as number) ?? ''} onChange={(e) => set(k, e.target.value)}>
      <option value="">{label}</option>
      {items.map((i) => <option key={i.id} value={i.id}>{' '.repeat((i.depth ?? 0) * 2)}{i.name}</option>)}
    </select>
  )
  const select = (id: number) => { setCur(id); onSelect?.(id) }

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Search and link</h1><p className="sub">Filter on any field. Results are grouped by what they share.</p></div>
        <div className="vh-act"><button className="btn primary" onClick={onNew}><Ic n="entry" />New entry</button></div>
      </header>

      <section className="card">
        <div className="filters">
          <label className="q"><Ic n="search" /><span className="sr">Search</span><input type="search" placeholder="Search input text, tags, source…" value={text} onChange={(e) => setText(e.target.value)} /></label>
          {pick('location_id', 'All locations', lists.locations)}
          {pick('formation_id', 'All formations (incl. sub)', formations)}
          {pick('arm_id', 'All arms', lists.arms)}
          {pick('appointment_id', 'All appointments', lists.appointments)}
          <select aria-label="Priority" value={f.priority ?? ''} onChange={(e) => set('priority', e.target.value)}>
            <option value="">Any priority</option>{['High', 'Med', 'Low'].map((p) => <option key={p}>{p}</option>)}
          </select>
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
        <span className="meta"><span className="num">{rows?.length ?? 0}</span> {active || text ? 'matching ' : ''}{rows?.length === 1 ? 'entry' : 'entries'}</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="meta">Group by</span>
          <Seg sm value={group} onChange={setGroup} items={[['location', 'Location'], ['formation', 'Formation'], ['appointments', 'Appointment'], ['none', 'None']]} />
        </div>
      </div>

      {!rows ? <Skeleton rows={6} />
        : !rows.length ? (
          <div className="card">{active || text
            ? <Empty title="No entries match" body="Try a wider date range or fewer filters."><button className="btn sm" onClick={clear}>Clear filters</button></Empty>
            : <Empty title="Record your first input" body="Entries you save show up here, newest first."><button className="btn primary sm" onClick={onNew}><Ic n="entry" />New entry</button></Empty>}</div>
        ) : (
          <div className="stagger">{groups.map(([k, es]) => (
            <section key={k} className="card grp">
              <header className="grp-h"><span className="ent-name">{k}</span><span className="card-meta"><span className="num">{es.length}</span> entries</span></header>
              <div className="rows">{es.map((r) => (
                <div key={r.id} className={`row ${cur === r.id ? 'cur' : ''}`} tabIndex={0}
                  onClick={() => select(r.id)} onFocus={() => select(r.id)} onDoubleClick={() => onOpen(r.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}>
                  <span className="r-id num">{r.sno}</span><span className="r-date num">{fmtDate(r.date).slice(0, 6)}</span>
                  <span className="r-loc"><span className="ent-name">{r.location}</span></span><span className="r-form">{r.formation}</span>
                  <CatChip c={r.category} /><span className="r-text">{r.input}</span><LinkBadge l={r.link} />
                </div>
              ))}</div>
            </section>
          ))}</div>
        )}
    </div>
  )
}
