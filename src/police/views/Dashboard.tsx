import { useEffect, useMemo, useState } from 'react'
import { Count, Empty, Ic, Seg, Skeleton, fmtDate } from '../../renderer/ui'
import { Links } from '../../renderer/views/Dashboard'
import { MiniMap } from '../../renderer/views/MapView'
import { api, type PDash } from '../api'
import type { Kind } from '../insight'
import { ENTITY, VERIFICATION, type PEntry, type PLists } from '../shared'
import { EntryRow } from './parts'

type Go = { lists: PLists; q: string; go: (v: string) => void; onOpen: (id: number) => void; onSelect: (id: number) => void; onProfile: (k: Kind, id: number, name?: string, el?: HTMLElement) => void; reload: () => void }

const Bars = ({ xs, unit = '', onClick }: { xs: { name: string; n: number }[]; unit?: string; onClick: () => void }) => {
  const mx = Math.max(1, ...xs.map((x) => x.n))
  return <ol className="bars">{xs.map((x, i) => <li key={x.name}><button onClick={onClick}><span className="nm">{x.name}</span><span className="track"><span className="fill" style={{ display: 'block', width: `${(x.n / mx) * 100}%`, ['--i' as string]: i }} /></span><span className="num">{x.n}</span><span className="wk">{unit}</span></button></li>)}</ol>
}

// Bar chart with entries up the side and dates along the bottom; pointing at a day gives its count.
function PerDay({ days }: { days: { date: string; n: number }[] }) {
  const max = Math.max(1, ...days.map((x) => x.n)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((k) => max / k <= 4) ?? Math.ceil(max / 4), top = Math.ceil(max / step) * step
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step), say = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`
  return (
    <figure className="pday" aria-label={`Entries per day for the last ${days.length} days, highest ${max}`}>
      <span className="pday-yl">Entries</span>
      <div className="pday-y num" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>{t}</span>)}</div>
      <div className="pday-plot">{ticks.map((t) => <hr key={t} style={{ bottom: `${(t / top) * 100}%` }} />)}
        {days.map((x) => <div key={x.date} className="pday-d" role="img" aria-label={`${fmtDate(x.date)}: ${say(x.n)}`} data-tip={`${fmtDate(x.date)}: ${say(x.n)}`}><i style={{ height: `${(x.n / top) * 100}%` }} /></div>)}</div>
      <div className="pday-x num" aria-hidden="true">{days.map((x, i) => <span key={x.date}>{(days.length - 1 - i) % 5 === 0 && fmtDate(x.date).slice(0, 6)}</span>)}</div>
      <span className="pday-xl">Date received</span>
    </figure>
  )
}

export default function Dashboard({ lists, q, go, onOpen, onSelect, onProfile, reload }: Go) {
  const [d, setD] = useState<PDash>(), [tab, setTab] = useState<'over' | 'act'>('over'), [hits, setHits] = useState<PEntry[]>()
  const load = () => api.dashboard().then(setD)
  useEffect(() => { load() }, [])
  useEffect(() => { const t = q.trim(); if (!t) return setHits(undefined); const k = setTimeout(() => api.search({ text: t }).then(setHits), 200); return () => clearTimeout(k) }, [q])
  const locs = useMemo(() => { const used = new Set(d?.recent.map((e) => e.location_id)); return lists.locations.filter((l) => used.has(l.id)) }, [d, lists])
  if (!d) return <div className="view-inner"><header className="vh"><div><h1>Dashboard</h1></div></header><Skeleton stats rows={6} /></div>
  const s = d.stats, a = d.actions
  const stat = (label: string, n: number, sub: string, to: string, cls = '') => <button className={`card stat ${cls}`} onClick={() => go(to)}><span className="stat-l">{label}</span><span className="stat-v num"><Count to={n} /></span><span className="stat-d">{sub}</span></button>
  const list = (es: PEntry[], none: string, body: string) => es.length ? <div className="rows compact">{es.map((e) => <EntryRow key={e.id} e={e} q={q} onSelect={onSelect} onOpen={onOpen} reload={load} />)}</div> : <Empty title={none} body={body} />
  const refresh = () => { load(); reload() }
  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Dashboard</h1><p className="sub">Offline, {d.last_backup ? `last backup ${fmtDate(d.last_backup.slice(0, 10))}` : 'no backup yet'}.{s.drafts > 0 && ` ${s.drafts} ${s.drafts === 1 ? 'draft' : 'drafts'} to finish.`}</p></div>
        <div className="vh-act"><Seg sm value={tab} onChange={setTab} items={[['over', 'Overview'], ['act', 'Actions and results']]} /></div></header>
      {!s.total && !s.drafts && <SampleOffer onDone={refresh} />}
      {tab === 'over' ? <div key="over" className="p-dash reveal">
        <section className="w w-stats">
          {stat('Total entries', s.total, `${s.today} today`, 'all')}
          {stat('This week', s.week, `${s.last_week} last week`, 'all')}
          {stat('Links to confirm', s.links, 'possible links', 'search', s.links ? 'warn' : '')}
          {stat('Unverified this month', s.unverified, `of ${s.month} entries`, 'all')}
          {stat('Overdue actions', a.overdue, a.overdue ? `oldest ${a.oldest} days` : 'none late', 'actions', a.overdue ? 'alert' : '')}
        </section>
        <section className="card p-8 p-latest"><header className="card-h"><h2>{hits ? `Matches for “${q.trim()}”` : 'Latest entries'}</h2><button className="btn sm ghost" onClick={() => go('all')}>View all <Ic n="chevron" /></button></header>
          {list(hits ?? d.latest, hits ? 'No matching entries' : 'No entries yet', hits ? 'Try another name, number or place.' : 'Inputs you record appear here.')}</section>
        <Links onSelect={onSelect} refresh={load} only={hits && new Set(hits.map((e) => e.id))} />
        <section className="card p-4"><header className="card-h"><h2>By category</h2><span className="card-meta">This month</span></header><div className="card-b">{d.by_category.length ? <Bars xs={d.by_category} onClick={() => go('all')} /> : <Empty title="Nothing this month" body="Counts appear once entries are saved." />}</div></section>
        <section className="card p-8"><header className="card-h"><h2>Entries per day</h2><span className="card-meta">Last 30 days</span></header><div className="card-b"><PerDay days={d.per_day} /></div></section>
        <section className="card p-6"><header className="card-h"><h2>Map, last 7 days</h2><button className="btn sm ghost" onClick={() => go('map')}>Open map <Ic n="chevron" /></button></header><div className="card-b">{locs.length ? <MiniMap locs={locs as never} entries={d.recent as never} onPick={onSelect} /> : <Empty title="No entries this week" body="Places reported in the last 7 days show here." />}</div></section>
        <section className="card p-6"><header className="card-h"><h2>Due for review</h2><span className="card-meta num">{s.review}</span></header>{list(d.due, 'Nothing due', 'Entries past their review or expiry date show here.')}</section>
      </div> : <div key="act" className="p-dash reveal">
        <section className="w w-stats">
          {stat('Open actions', a.open, 'not yet closed', 'actions')}
          {stat('Due this week', a.due_week, 'next 7 days', 'actions')}
          {stat('Overdue', a.overdue, a.overdue ? `oldest ${a.oldest} days` : 'none late', 'actions', a.overdue ? 'alert' : '')}
          {stat('Closed this month', a.closed_month, `${a.closed_result} with a result`, 'actions')}
          {stat('With FIR or GD', s.fir, `of ${s.month} this month`, 'all')}
        </section>
        <section className="card p-6"><header className="card-h"><h2>Open by team</h2></header><div className="card-b">{a.by_team.length ? <Bars xs={a.by_team} onClick={() => go('actions')} /> : <Empty title="No open actions" body="Assigned work shows here by team." />}</div></section>
        <section className="card p-6"><header className="card-h"><h2>Results</h2><span className="card-meta">Closed this month</span></header><div className="card-b">{a.by_result.length ? <Bars xs={a.by_result} onClick={() => go('actions')} /> : <Empty title="Nothing closed yet" body="Seizures, arrests and prevented incidents show here." />}</div></section>
        <section className="card p-12"><header className="card-h"><h2>Verification</h2><span className="card-meta">{s.month} entries this month</span></header><div className="card-b"><div className="vbar">{VERIFICATION.map((v) => { const n = d.by_verification.find((x) => x.name === v)?.n ?? 0; return n ? <span key={v} className={`v-${v.split(' ')[0].toLowerCase()}`} style={{ flex: n }}>{v} {n}</span> : null })}</div></div></section>
        <section className="card p-8"><header className="card-h"><h2>Needs attention</h2><button className="btn sm ghost" onClick={() => go('actions')}>All actions <Ic n="chevron" /></button></header>
          {a.next.length ? <ul className="ins quiet">{a.next.map((x) => <li key={x.id}><button onClick={() => onSelect(x.entry_id)}><span><span className="nm">{x.task}</span><span className="sub">{x.sno} · {x.team ?? 'Not assigned'}</span></span><span className={x.state === 'Overdue' ? 'late' : ''}>{x.due ? `${x.state === 'Overdue' ? 'Overdue' : 'Due'} ${fmtDate(x.due).slice(0, 6)}` : 'No date'}</span></button></li>)}</ul> : <Empty title="Nothing waiting" body="Every action is closed." />}</section>
        <section className="card p-4"><header className="card-h"><h2>Most reported</h2><span className="card-meta">This month</span></header>
          {d.most.length ? <ul className="ins quiet">{d.most.map((m) => <li key={m.kind}><button onClick={(ev) => onProfile(m.kind, m.id, m.name, ev.currentTarget)}><span><span className="nm ent-name">{m.name}</span><span className="sub">{m.kind === 'location' ? 'Place' : ENTITY[m.kind as keyof typeof ENTITY]}</span></span><span className="num">{m.n}</span></button></li>)}</ul> : <Empty title="Nothing this month" body="The most reported person, vehicle and place show here." />}</section>
      </div>}
    </div>
  )
}

// First run: an empty register can be tried out with made-up entries.
function SampleOffer({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  return <div className="only-bar"><span>The register is empty. Record the first entry, or load made-up sample entries to try the app. Samples can't be removed in one go, so do this on a trial computer.</span>
    <button className="btn sm" disabled={busy} onClick={async () => { setBusy(true); await api.addDemo(); onDone(); dispatchEvent(new Event('links')) }}>Load sample data</button></div>
}
