import { useEffect, useMemo, useState } from 'react'
import { Count, Empty, Ic, Seg, Select, Skeleton, catKey, fmtDate, toast } from '../../renderer/ui'
import { MiniMap } from '../../renderer/views/MapView'
import { api, type PProfile } from '../api'
import { profileFilter, KINDS, type PKind } from '../profiles'
import { ENTITY, ENTITY_KINDS, PERSON_STATUS, type EntityKind, type PLists } from '../shared'
import { EntryRow, names, stationOpts } from './parts'

const isEntity = (k: PKind): k is EntityKind => (ENTITY_KINDS as string[]).includes(k)
type Timeline = Awaited<ReturnType<typeof api.timeline>>

// Names for the picker, most used first.
export function useSubjects(kind: PKind, lists: PLists, version?: unknown) {
  const [xs, setXs] = useState<{ kind: PKind; list: { value: string; label: string; parent?: string }[] }>()
  useEffect(() => {
    let off = false
    const done = (list: { value: string; label: string; parent?: string }[]) => { if (!off) setXs({ kind, list }) }
    if (kind === 'station') done(stationOpts(lists))
    else if (kind === 'location') api.search({}).then((es) => { const n = new Map<number, number>(); for (const e of es) n.set(e.location_id, (n.get(e.location_id) ?? 0) + 1)
      done(lists.locations.map((l) => ({ l, n: n.get(l.id) ?? 0 })).sort((a, b) => b.n - a.n).map(({ l, n }) => ({ value: String(l.id), label: n ? `${l.name} · ${n}` : l.name }))) })
    else api.entities(kind, '', 1000).then((r) => done(r.map((x) => ({ value: String(x.id), label: x.n ? `${x.name} · ${x.n}` : x.name }))))
    return () => { off = true }
  }, [kind, lists, version])
  return xs?.kind === kind ? xs.list : undefined
}

export default function Profile({ lists, start, onSelect, onOpen, onReport, onProfile, onNew }: {
  lists: PLists; start?: { kind: PKind; id: number; name?: string }; onSelect: (id: number) => void; onOpen: (id: number) => void
  onReport: (kind: PKind, id: number, name: string) => void; onProfile: (kind: PKind, id: number, name: string) => void; onNew: () => void
}) {
  const [kind, setKind] = useState<PKind>(start?.kind ?? 'person'), [id, setId] = useState<number | undefined>(start?.id)
  const [p, setP] = useState<PProfile>(), [tl, setTl] = useState<Timeline>([]), [tab, setTab] = useState<'tl' | 'en'>('tl'), [edit, setEdit] = useState(false), [hi, setHi] = useState<number>()
  const subjects = useSubjects(kind, lists, p)
  useEffect(() => { if (start) { setKind(start.kind); setId(start.id) } }, [start])
  useEffect(() => { if (id == null && subjects?.length) setId(Number(subjects[0].value)) }, [subjects, id])
  const load = () => { if (id == null) return setP(undefined); api.profile(kind, id).then(setP, () => { setP(undefined); setId(undefined) }); api.timeline(profileFilter(kind, id)).then(setTl) }
  useEffect(() => { setP(undefined); setEdit(false); load(); addEventListener('links', load); return () => removeEventListener('links', load) }, [kind, id])
  const locs = useMemo(() => { const used = new Set(p?.entries.map((e) => e.location_id)); return lists.locations.filter((l) => used.has(l.id)) }, [p, lists])
  const e = p?.entity
  const fact = (label: string, v: React.ReactNode) => <div className="card fact"><span className="stat-l">{label}</span><span className="v">{v}</span></div>
  return (
    <div className="view-inner">
      <div className="prof-h">
        <div className="p-pick"><Seg sm value={kind} onChange={(k) => { setKind(k); setId(undefined) }} items={KINDS} />
          <div className="p-subj"><Select placeholder="Choose…" label={KINDS.find((k) => k[0] === kind)![1]} value={id == null ? '' : String(id)} onChange={(v) => v && setId(Number(v))} options={subjects ?? []} /></div></div>
        <header className="vh"><div><h1 className="prof-title vt-entity">{p?.name ?? start?.name ?? '…'}</h1>
          <p className="sub">{p ? <>{e?.alias && <>Also known as {e.alias} · </>}<span className="num">{p.total}</span> {p.total === 1 ? 'entry' : 'entries'}{p.first && <> · first {fmtDate(p.first)} · latest {fmtDate(p.last!)}</>}</> : ' '}</p></div>
          <div className="vh-act">{e && <button className="btn" aria-expanded={edit} onClick={() => setEdit(!edit)}>Edit details</button>}
            <button className="btn" disabled={!p} onClick={() => p && onReport(kind, p.id, p.name)}><Ic n="report" />Report</button><button className="btn primary" onClick={onNew}><Ic n="entry" />New entry</button></div></header>
      </div>
      {!p ? (subjects && !subjects.length ? <div className="card"><Empty title="Nothing recorded yet" body={`Add one on an entry and its profile appears here.`} /></div> : <Skeleton stats rows={4} />) : <div key={`${kind}:${id}`} className="reveal p-stack">
        {edit && e && <EditEntity key={e.id} p={p} onDone={() => { setEdit(false); load() }} />}
        <div className="facts">
          {fact('Entries', <Count to={p.total} />)}
          {fact('Main category', p.by_category[0]?.name ?? '–')}
          {fact('Places', <Count to={p.by_location.length} />)}
          {fact('Confirmed links', <Count to={p.links.length} />)}
          {fact('Open actions', <Count to={p.open_actions} />)}
          {kind === 'person' && fact('Status', e?.status ?? '–')}
          {kind === 'person' && fact('Previous cases', e?.previous_cases ?? '–')}
          {e && fact('Review due', e.review_on ? fmtDate(e.review_on) : '–')}
        </div>
        {(e?.notes || !!p.roles.length || !!e?.protect) && <section className="card card-b p-notes">{!!p.roles.length && <p>Recorded as: {p.roles.join(', ')}.</p>}{!!e?.protect && <p>Name is withheld in masked reports.</p>}{e?.notes && <p>{e.notes}</p>}</section>}
        <section className="card"><header className="card-h"><h2>Seen with</h2><span className="card-meta">In the same entries</span></header>
          <div className="card-b p-seen">{p.seen.length ? ENTITY_KINDS.filter((k) => p.seen.some((s) => s.kind === k)).map((k) => <div key={k}><span className="stat-l">{ENTITY[k]}</span><div className="chips">{p.seen.filter((s) => s.kind === k).slice(0, 20).map((s) => <button key={s.id} className="btn sm" onClick={() => onProfile(s.kind, s.id, s.name)}>{s.name}{s.n > 1 && <span className="num"> {s.n}</span>}</button>)}</div></div>) : <p className="hint">Nothing else was recorded in these entries.</p>}</div></section>
        <div className="prof-grid">
          <section className="card prof-list"><header className="card-h"><Seg sm value={tab} onChange={setTab} items={[['tl', 'Timeline'], ['en', 'Entries']]} /><span className="spacer" /><span className="card-meta">Newest first</span></header>
            {!p.total ? <Empty title="No entries" body="Nothing recorded for this profile yet." /> : tab === 'tl' ? <ol className="tl">{tl.flatMap((d) => d.entries.map((x) => (
              <li key={x.id} data-cat={catKey(x.category)} tabIndex={0} className={hi === x.id ? 'hi' : ''} style={{ cursor: 'pointer' }} onMouseEnter={() => setHi(x.id)} onMouseLeave={() => setHi(undefined)} onClick={() => onSelect(x.id)} onKeyDown={(k) => k.key === 'Enter' && onSelect(x.id)}>
                <span className="tl-d num">{fmtDate(d.date).slice(0, 6)}</span><span className="tl-dot" /><div><b><span className="num">{x.sno}</span> · {x.category} · {x.location}</b><p>{x.input}</p>
                  {!!x.links.length && <p className="sub">{x.links.map((l) => `${l.status === 'confirmed' ? 'Linked' : 'Possible'}: ${l.sno}`).join(' · ')}</p>}</div></li>)))}</ol>
              : <div className="rows compact">{p.entries.map((x) => <EntryRow key={x.id} e={x} onSelect={onSelect} onOpen={onOpen} reload={load} />)}</div>}</section>
          <section className="card prof-map"><header className="card-h"><h2>Places</h2></header><div className="card-b">{locs.length ? <MiniMap locs={locs as never} entries={p.entries as never} hi={hi} onPick={onSelect} /> : <Empty title="No mapped place" body="Places with a position show here." />}
            <p className="hint">{p.by_location.slice(0, 5).map((l) => `${l.name} ${l.n}`).join(' · ')}</p></div></section>
        </div>
      </div>}
    </div>
  )
}

function EditEntity({ p, onDone }: { p: PProfile; onDone: () => void }) {
  const e = p.entity!, person = e.kind === 'person'
  const [d, setD] = useState({ alias: e.alias ?? '', status: e.status ?? '', previous_cases: e.previous_cases == null ? '' : String(e.previous_cases), review_on: e.review_on ?? '', notes: e.notes ?? '', protect: !!e.protect })
  const set = (x: Partial<typeof d>) => setD({ ...d, ...x })
  const save = async (ev: React.FormEvent) => { ev.preventDefault(); await api.updateEntity(e.id, { ...d, previous_cases: d.previous_cases === '' ? null : Number(d.previous_cases) }); toast(`${p.name} updated.`); onDone() }
  return (
    <form className="card entry-form reveal" onSubmit={save}>
      <div className="more-body">
        <div className="field"><label htmlFor="e-al">Alias</label><input id="e-al" placeholder="comma separated" value={d.alias} onChange={(x) => set({ alias: x.target.value })} /></div>
        {person && <div className="field"><label htmlFor="e-st">Status</label><Select id="e-st" placeholder="Not known" value={d.status} onChange={(v) => set({ status: v })} options={names(PERSON_STATUS)} /></div>}
        {person && <div className="field"><label htmlFor="e-pc">Previous cases</label><input id="e-pc" className="num" inputMode="numeric" value={d.previous_cases} onChange={(x) => set({ previous_cases: x.target.value.replace(/\D/g, '') })} /></div>}
        <div className="field"><label htmlFor="e-rv">Review on</label><input id="e-rv" type="date" value={d.review_on} onChange={(x) => set({ review_on: x.target.value })} /></div>
        <div className="field" style={{ gridColumn: '1 / -1' }}><label htmlFor="e-nt">Notes</label><textarea id="e-nt" rows={2} maxLength={500} value={d.notes} onChange={(x) => set({ notes: x.target.value })} /></div>
      </div>
      {person && <label className="p-check"><input type="checkbox" checked={d.protect} onChange={(x) => set({ protect: x.target.checked })} />Victim or minor: withhold this name in reports</label>}
      <footer className="f-actions"><button type="button" className="btn ghost" onClick={onDone}>Cancel</button><span className="spacer" /><button className="btn primary">Save details</button></footer>
    </form>
  )
}
