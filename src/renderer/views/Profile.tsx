import { useEffect, useMemo, useState } from 'react'
import type { Lists, Profile as P, ProfileKind, TimelineDay } from '../../preload'
import { CatChip, Count, Empty, Ic, LinkBadge, Seg, Select, Skeleton, catKey, fmtDate, formationPaths } from '../ui'
import { MiniMap } from './MapView'

const KIND: [ProfileKind, string][] = [['location', 'Location'], ['formation', 'Formation'], ['appointment', 'Appointment']]

export default function Profile({ lists, start, onSelect, onPeek, onOpen, onReport, onNew }: {
  lists: Lists; start?: { kind: ProfileKind; id: number; name?: string }; onSelect: (id: number) => void; onPeek: (id: number) => void; onOpen: (id: number) => void
  onReport: (kind: ProfileKind, id: number, name: string) => void; onNew: () => void
}) {
  // Report counts per place / formation / appointment, so the picker leads with what has data.
  const [counts, setCounts] = useState<Record<ProfileKind, Map<number, number>>>()
  useEffect(() => {
    const up = new Map(lists.formations.map((f) => [f.id, f.parent_id ?? undefined]))
    window.api.search({}).then((es) => {
      const c = { location: new Map<number, number>(), formation: new Map<number, number>(), appointment: new Map<number, number>() }
      const add = (m: Map<number, number>, k?: number | null) => k != null && m.set(k, (m.get(k) ?? 0) + 1)
      for (const e of es) { add(c.location, e.location_id); for (let f: number | undefined = e.formation_id ?? undefined; f != null; f = up.get(f)) add(c.formation, f); /* counted on every parent too */ for (const a of JSON.parse(e.appointment_ids_json || "[]") as number[]) add(c.appointment, a) }
      setCounts(c)
    })
  }, [lists])
  const opts = useMemo(() => {
    const sort = (k: ProfileKind, xs: { value: string; label: string }[]) => {
      const m = counts?.[k]; if (!m) return xs
      return xs.map((x) => ({ ...x, n: m.get(Number(x.value)) ?? 0 })).sort((a, b) => b.n - a.n).map(({ n, ...x }) => (n ? { ...x, label: `${x.label} · ${n}` } : x))
    }
    return {
      location: sort('location', lists.locations.map((l) => ({ value: String(l.id), label: l.name }))),
      formation: formationPaths(lists.formations).map((f) => { const n = counts?.formation.get(f.id); return { value: String(f.id), label: n ? `${f.name} · ${n}` : f.name, depth: f.depth, parent: f.parent_id == null ? undefined : String(f.parent_id) } }), // fold-out tree, like New entry
      appointment: sort('appointment', lists.appointments.map((a) => ({ value: String(a.id), label: a.name })))
    }
  }, [lists, counts])
  const [kind, setKind] = useState<ProfileKind>(start?.kind ?? 'location')
  const [id, setId] = useState<number | undefined>(start?.id)
  useEffect(() => { if (id == null && counts) setId(Number(opts[kind][0]?.value)) }, [counts]) // open on the busiest one
  const [tab, setTab] = useState<'tl' | 'en'>('tl')
  const [hi, setHi] = useState<number>(), [sel, setSel] = useState<number>()
  // Click picks an entry on the map (zoom + others fade); the details panel opens from the map card or by double-click.
  const pick = (id: number) => { setSel((s) => (s === id ? undefined : id)); onPeek(id) } // an open details panel follows the click
  const [p, setP] = useState<P>()
  const [tl, setTl] = useState<TimelineDay[]>()
  useEffect(() => { if (start) { setKind(start.kind); setId(start.id) } }, [start])
  useEffect(() => {
    if (id == null) return
    setSel(undefined); setP(undefined); setTl(undefined)
    window.api.profile(kind, id).then(setP)
    window.api.timeline({ [`${kind}_id`]: id }).then(setTl)
  }, [kind, id])
  const changeKind = (k: ProfileKind) => { setKind(k); setId(Number(opts[k][0]?.value)) }

  const top = p?.by_category[0], spread = kind === 'location' ? p?.by_formation : p?.by_location
  return (
    <div className="view-inner">
      <div className="prof-h">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Seg sm value={kind} onChange={changeKind} items={KIND} />
          <div style={{ minWidth: 220 }}><Select placeholder="Choose…" label={KIND.find((k) => k[0] === kind)![1]} value={id == null ? '' : String(id)} onChange={(v) => v && setId(Number(v))} options={opts[kind]} /></div>
        </div>
        <header className="vh">
          <div>
            <h1 className="prof-title vt-entity">{p?.name ?? (start?.kind === kind && start.id === id ? start.name : undefined) ?? '…'}</h1>
            <p className="sub">{p ? <><span className="num">{p.total}</span> entries · first {p.first ? fmtDate(p.first) : '–'} · last {p.last ? fmtDate(p.last) : '–'}</> : ' '}</p></div>
          <div className="vh-act">
            <button className="btn" disabled={!p} onClick={() => p && onReport(kind, p.id, p.name)}><Ic n="report" />Add to report</button>
            <button className="btn primary" onClick={onNew}><Ic n="entry" />New entry</button>
          </div>
        </header>
      </div>
      {!p ? <Skeleton stats rows={4} /> : <div key={`${kind}:${id}`} className="reveal" style={{ display: 'grid', gap: 12 }}>
        <div className="facts stagger">
          <div className="card fact"><span className="stat-l">Entries</span><span className="v num"><Count to={p.total} /></span></div>
          <div className="card fact"><span className="stat-l">Top category</span><span className="v">{top ? top.name : '–'}</span></div>
          <div className="card fact"><span className="stat-l">{kind === 'location' ? 'Formations seen' : 'Locations'}</span><span className="v num"><Count to={spread?.length ?? 0} /></span></div>
          <div className="card fact"><span className="stat-l">Appointments</span><span className="v num"><Count to={p.by_appointment.length} /></span></div>
          <div className="card fact"><span className="stat-l">Avg strength</span><span className="v num">{p.avg_strength ?? '–'}</span></div>
          <div className="card fact"><span className="stat-l">Linked</span><span className="v num">{p.total ? Math.round((p.linked / p.total) * 100) : 0}%</span></div>
        </div>
        <div className="prof-grid">
          <section className="card prof-list">
            <header className="card-h"><Seg sm value={tab} onChange={setTab} items={[['tl', 'Timeline'], ['en', 'Entries']]} /><span className="spacer" /><span className="card-meta">Newest first</span></header>
            {!p.total ? <Empty title="No entries" body="Nothing recorded for this profile yet." />
              : tab === 'tl' ? (
                <ol className="tl stagger">{(tl ?? []).flatMap((d) => d.entries.map((e) => (
                  <li key={e.id} data-cat={catKey(e.category)} tabIndex={0} className={sel === e.id ? 'hi on' : hi === e.id ? 'hi' : ''} aria-pressed={sel === e.id} onMouseEnter={() => setHi(e.id)} onMouseLeave={() => setHi(undefined)} onFocus={() => setHi(e.id)} onClick={() => pick(e.id)} onDoubleClick={() => onSelect(e.id)} onKeyDown={(k) => k.key === 'Enter' && pick(e.id)} style={{ cursor: 'pointer' }}>
                    <span className="tl-d num">{fmtDate(d.date).slice(0, 6)}</span><span className="tl-dot" />
                    <div><b><span className="num">{e.sno}</span> · {e.category} · {e.location}</b><p>{e.input}</p>
                      {!!e.links.length && <p className="sub">{e.links.map((l) => `${l.status === 'confirmed' ? 'Linked' : 'Possible'}: ${l.sno}`).join(' · ')}</p>}</div>
                  </li>
                )))}</ol>
              ) : (
                <div className="rows compact stagger">{p.entries.map((e) => (
                  <div key={e.id} className={`row ${sel === e.id ? 'sel' : ''}`} tabIndex={0} aria-pressed={sel === e.id} onMouseEnter={() => setHi(e.id)} onMouseLeave={() => setHi(undefined)} onFocus={() => setHi(e.id)} onClick={() => pick(e.id)} onDoubleClick={() => onSelect(e.id)} onKeyDown={(k) => k.key === 'Enter' && pick(e.id)}>
                    <span className="r-id num">{e.sno}</span><span className="r-date num">{fmtDate(e.date).slice(0, 6)}</span>
                    <span className="r-loc"><span className="ent-name">{e.location}</span></span><CatChip c={e.category} /><span className="r-text">{e.input}</span><LinkBadge l={e.link} />
                  </div>
                ))}</div>
              )}
          </section>
          <section className="card prof-map">
            <header className="card-h"><h2>Map extract</h2>{(() => {
              const e = sel != null ? p.entries.find((x) => x.id === sel) : undefined
              return e ? <><span className="card-meta"><span className="num">{e.sno}</span> · {e.location}</span><span className="spacer" />
                <button className="btn sm" onClick={() => onSelect(e.id)}><Ic n="dock" />Details</button><button className="btn sm ghost" onClick={() => setSel(undefined)}>Show all</button></>
                : <span className="card-meta">{kind === 'location' ? `Centred on ${p.name}` : 'All locations'} · click an entry to zoom to it</span>
            })()}</header>
            <div className="card-b">
              <MiniMap locs={lists.locations} entries={p.entries} focus={kind === 'location' ? p.id : undefined} hi={hi ?? sel} sel={sel} onPick={pick} />
              <h3 className="sub-h" style={{ padding: 0, marginTop: 12 }}>Key facts</h3>
              <ul style={{ margin: 0, paddingLeft: 16, color: 'var(--ink-2)', fontSize: 12, display: 'grid', gap: 4 }}>
                <li>Most reports came from {spread?.[0]?.name ?? '–'}.</li>
                <li>Appointments identified: {p.by_appointment.map((a) => a.name).join(', ') || 'none'}.</li>
                <li>{p.high} {p.high === 1 ? 'entry' : 'entries'} marked High priority.</li>
              </ul>
            </div>
          </section>
        </div>
      </div>}
    </div>
  )
}
