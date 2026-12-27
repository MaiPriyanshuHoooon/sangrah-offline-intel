import { useEffect, useState } from 'react'
import type { Dashboard as Dash, Entry, LinkPair, LinkStatus, ProfileKind } from '../../preload'
import { CatChip, Count, Empty, Hl, RowMenu, blankClick, Ic, LinkBadge, Seg, Skeleton, fmtDate, toast, fly } from '../ui'

type Go = { onOpen: (id: number) => void; onSelect: (id: number) => void; onPick: (id: number) => void; onProfile: (k: ProfileKind, id: number, name?: string, el?: HTMLElement) => void; onNew: () => void; onReport: () => void; onSearch: () => void; q?: string }
const LABEL: Record<LinkStatus, string> = { confirmed: 'Confirmed', rejected: 'Rejected', later: 'Later', possible: 'To review' }
const KIND: Record<ProfileKind, string> = { location: 'Location', formation: 'Formation', appointment: 'Appointment' }

// ▲/▼ against last week; for entries a rise is shown neutral-up, for duplicates a fall is good.
function Delta({ now, last }: { now: number; last: number }) {
  const d = now - last, dir = d > 0 ? 'up' : d < 0 ? 'down' : 'flat'
  return <span className={`delta ${dir}`}>{d > 0 ? '▲' : d < 0 ? '▼' : '='} {Math.abs(d)} vs last week ({last})</span>
}

export const spark = (v: number[], avg: number) => {
  const mx = Math.max(...v, 1), y = (x: number) => (22 - (x / mx) * 20).toFixed(1)
  return <svg viewBox="0 0 80 24" aria-hidden="true"><path className="base" d={`M0 ${y(avg)}H80`} /><polyline points={v.map((x, i) => `${((i * 80) / (v.length - 1)).toFixed(1)},${y(x)}`).join(' ')} /></svg>
}

export function Links({ onSelect, refresh, only }: { onSelect: (id: number) => void; refresh: () => void; only?: Set<number> }) {
  const [tab, setTab] = useState<'review' | 'decided'>('review')
  const [rev, setRev] = useState<LinkPair[]>([]), [dec, setDec] = useState<LinkPair[]>([])
  const load = () => { window.api.links().then(setRev); window.api.links({ decided: true, limit: 20 }).then(setDec) }
  useEffect(() => { load(); const on = () => { load(); refresh() }; addEventListener('links', on); return () => removeEventListener('links', on) }, [])
  const set = async (l: LinkPair, st: LinkStatus) => {
    await (st === 'possible' ? window.api.undoLink(l.a.id, l.b.id) : window.api.setLinkStatus(l.a.id, l.b.id, st))
    load(); refresh()
    if (st !== 'possible') toast(`${l.a.sno} and ${l.b.sno} ${st === 'confirmed' ? 'linked' : st === 'rejected' ? 'marked unrelated' : 'set for later'}.`, ['Undo', () => set(l, 'possible')])
  }
  // The card flies into the Decided tab, then the lists reload.
  const decide = (btn: HTMLElement, l: LinkPair, st: LinkStatus) =>
    fly(btn.closest<HTMLElement>('.lk6'), btn.closest('section')?.querySelector<HTMLElement>('.seg button:nth-of-type(2)') ?? null, () => set(l, st))
  // top search on the dashboard: keep only pairs with a matching entry
  const keep = (ls: LinkPair[]) => (only ? ls.filter((l) => only.has(l.a.id) || only.has(l.b.id)) : ls)
  const why = (l: LinkPair) => l.why.split(' · ').map((w, i) => i === 0 ? <b key={i}>{w}</b> : <span key={i}> · {w}</span>)
  return (
    <section className="w w-links6 card">
      <header className="card-h"><h2>Links to review</h2>
        <Seg sm value={tab} onChange={setTab} items={[['review', `To review ${keep(rev).length}`], ['decided', `Decided ${keep(dec).length}`]]} />
      </header>
      <p className="lk-explain">A link marks two entries that may describe the same activity, unit or person. Confirm to join them in the record; reject if unrelated.</p>
      {tab === 'review' ? (
        <div className="lk6-list stagger">{keep(rev).length ? keep(rev).map((l) => (
          <div key={`${l.a.id}-${l.b.id}`} className="lk6">
            {/* each S No opens that entry's details; the card itself does nothing on click */}
            <div className="lk6-pair"><button className="lnk num" onClick={() => onSelect(l.a.id)}>{l.a.sno}</button><span aria-hidden="true">↔</span><button className="lnk num" onClick={() => onSelect(l.b.id)}>{l.b.sno}</button></div>
            <p className="lk6-why">{why(l)}</p>
            <div className="lk6-t"><span><span className="num">{l.a.sno}</span> {l.a.input}</span><span><span className="num">{l.b.sno}</span> {l.b.input}</span></div>
            <div className="lk-act" onClick={(e) => e.stopPropagation()}>
              <button className="btn sm primary" onClick={(e) => decide(e.currentTarget, l, 'confirmed')}><Ic n="check" />Confirm</button>
              <button className="btn sm" onClick={(e) => decide(e.currentTarget, l, 'rejected')}>Reject</button>
              <button className="btn sm ghost" onClick={(e) => decide(e.currentTarget, l, 'later')}><Ic n="clock" />Later</button>
            </div>
          </div>
        )) : only ? <Empty title="No links for this search" body="None of the matching entries has a link waiting." /> : <Empty title="All links reviewed" body="New possible links appear here as entries are saved." />}</div>
      ) : (
        <div className="lk6-list stagger">{keep(dec).length ? keep(dec).map((l) => (
          <div key={`${l.a.id}-${l.b.id}`} className="dec">
            <div className="dec-top"><span className="num">{l.a.sno} ↔ {l.b.sno}</span><span className={`dec-st st-${l.status}`}>{LABEL[l.status]}</span>
              {l.decided_at && <span className="num" style={{ color: 'var(--ink-3)' }}>{fmtDate(l.decided_at.slice(0, 10))}</span>}</div>
            <p>{why(l)}</p>
            <div className="dec-act">
              <Seg sm value={l.status as Exclude<LinkStatus, 'possible'>} onChange={(v) => set(l, v)} items={[['confirmed', 'Confirm'], ['rejected', 'Reject'], ['later', 'Later']]} />
              <button className="btn sm ghost" onClick={() => set(l, 'possible')}><Ic n="reset" />Undo</button>
            </div>
          </div>
        )) : <Empty title="No decisions yet" body="Confirmed, rejected and deferred links are kept here with an undo." />}</div>
      )}
    </section>
  )
}

export default function Dashboard(go: Go) {
  const [d, setD] = useState<Dash>()
  const [mType, setMType] = useState<ProfileKind>('location'), [mView, setMView] = useState<'bars' | 'tree'>('bars')
  const [qn, setQn] = useState<'3' | '5' | '7'>('3')
  const load = () => window.api.dashboard({ quietDays: +qn }).then(setD)
  // The top search filters Latest entries and Links to review in place.
  const [hits, setHits] = useState<Entry[]>()
  useEffect(() => { const t = go.q?.trim(); if (!t) return setHits(undefined); const k = setTimeout(() => window.api.search({ text: t }).then(setHits), 200); return () => clearTimeout(k) }, [go.q])
  useEffect(() => { load() }, [qn])
  if (!d) return <div className="view-inner"><header className="vh"><div><h1>Dashboard</h1></div></header><Skeleton stats rows={6} /></div>

  const s = d.stats, most = d.most[mType], mx = most[0]?.total || 1
  const backup = d.last_backup ? `last backup ${fmtDate(d.last_backup.slice(0, 10))}` : 'no backup yet'
  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Dashboard</h1><p className="sub">Input register. Offline, {backup}.</p></div>
        <div className="vh-act"><button className="btn" onClick={go.onReport}><Ic n="report" />Report</button><button className="btn primary" onClick={go.onNew}><Ic n="entry" />New entry</button></div>
      </header>
      <div className="dash">
        <section className="w w-stats stagger">
          <button className="card stat" onClick={go.onSearch}><span className="stat-l">Total entries</span><span className="stat-v num"><Count to={s.entries.total} /></span><span className="stat-d">+{s.entries.week} this week</span></button>
          <button className="card stat" onClick={go.onSearch}><span className="stat-l">Entries this week</span><span className="stat-v num"><Count to={s.entries.week} /></span><span className="stat-d"><Delta now={s.entries.week} last={s.entries.last_week} /></span></button>
          <button className="card stat warn" onClick={() => document.querySelector('.w-quiet')?.scrollIntoView({ behavior: 'smooth' })}><span className="stat-l">Gone quiet</span><span className="stat-v num"><Count to={d.quiet.length} /></span><span className="stat-d quiet-names">{d.quiet.length ? d.quiet.slice(0, 3).map((q) => q.name).join(', ') + (d.quiet.length > 3 ? ` +${d.quiet.length - 3}` : '') : `none in ${qn} days`}</span></button>
          <button className="card stat alert" onClick={go.onSearch}><span className="stat-l">Possible duplicates</span><span className="stat-v num"><Count to={s.duplicates.week} /></span><span className="stat-d"><Delta now={s.duplicates.week} last={s.duplicates.last_week} /></span></button>
        </section>

        <section className="w w-latest card">
          <header className="card-h"><h2>{hits ? `Matches for "${go.q?.trim()}"` : 'Latest entries'}</h2><span className="card-meta">{hits ? `${hits.length} found` : `${d.latest.length} of ${s.entries.total}`}</span><button className="btn sm ghost" onClick={go.onSearch}>View all <Ic n="chevron" /></button></header>
          <div className="rows compact stagger">{(hits ?? d.latest).length ? (hits ?? d.latest).map((e) => (
            <div key={e.id} data-id={e.id} className="row" tabIndex={0} onClick={(k) => blankClick(k) && go.onPick(e.id)} onKeyDown={(k) => k.key === 'Enter' && go.onOpen(e.id)}>
              <span className="r-id num"><Hl s={e.sno} q={go.q} /></span><span className="r-date num">{fmtDate(e.date).slice(0, 6)}</span>
              <span className="r-loc"><span className="ent-name"><Hl s={e.location} q={go.q} /></span></span><span className="r-form"><Hl s={e.formation} q={go.q} /></span>
              <span className="r-cat"><CatChip c={e.category} /></span><span className="r-text"><Hl s={e.input} q={go.q} /></span><span className="r-st"><LinkBadge l={e.link} /></span>
              <RowMenu sno={e.sno} onEdit={() => go.onOpen(e.id)} onDelete={async () => { await window.api.deleteEntry(e.id); load(); toast(`${e.sno} deleted.`, ['Undo', async () => { await window.api.undeleteEntry(e.id); load() }]) }} />
            </div>
          )) : hits ? <Empty title="No matching entries" body="Try another S No, place or word." /> : <Empty title="No entries yet" body="Inputs you record appear here, newest first."><button className="btn primary" onClick={go.onNew}><Ic n="entry" />New entry</button></Empty>}</div>
        </section>

        <Links onSelect={go.onSelect} refresh={load} only={hits && new Set(hits.map((e) => e.id))} />

        <section className="w w-most6 card">
          <header className="card-h"><h2>Most reported</h2><span className="card-meta">All time · this week</span></header>
          <div className="mr-tools">
            <Seg sm value={mType} onChange={setMType} items={[['location', 'Locations'], ['formation', 'Formations'], ['appointment', 'Appointments']]} />
            <Seg sm value={mView} onChange={setMView} items={[['bars', 'Ranked'], ['tree', 'Treemap']]} />
          </div>
          <div className="card-b">{!most.length ? <Empty title="Nothing reported yet" body="Counts appear once entries are saved." />
            : mView === 'bars' ? (
              <ol className="bars">{most.map((r, i) => (
                <li key={r.id}><button onClick={(ev) => go.onProfile(mType, r.id, r.name, ev.currentTarget)}><span className="nm ent-name">{r.name}</span>
                  <span className="track"><span className="fill" style={{ display: 'block', width: `${(r.total / mx) * 100}%`, ['--i' as string]: i }} /></span>
                  <span className="num">{r.total}</span><span className="wk">+{r.week} this wk</span></button></li>
              ))}</ol>
            ) : (
              <div className="tree">{most.map((r, i) => {
                const p = Math.round(12 + (r.total / mx) * 70)
                return <button key={r.id} onClick={(ev) => go.onProfile(mType, r.id, r.name, ev.currentTarget)} title={`${r.name}: ${r.total} entries`}
                  style={{ flex: `${r.total} 1 ${Math.max(96, (r.total / mx) * 260)}px`, ['--p' as string]: `${p}%`, ['--tx' as string]: p > 46 ? 'var(--accent-ink)' : 'var(--ink)', ['--i' as string]: i }}>
                  <span className="nm ent-name">{r.name}</span><span className="num">{r.total}</span></button>
              })}</div>
            )}</div>
        </section>

        <section className="w w-rising card">
          <header className="card-h"><h2>Rising activity</h2><span className="card-meta">This week vs 4-week avg</span></header>
          {d.rising.length ? <ul className="ins">{d.rising.map((r) => (
            <li key={r.kind + r.id}><button title={r.name} onClick={(ev) => go.onProfile(r.kind, r.id, r.name, ev.currentTarget)}>
              <span><span className="nm ent-name">{r.name.split(' / ').slice(-2).join(' / ')}</span><span className="sub">{KIND[r.kind]} · {r.week} this wk, avg {r.avg}</span></span>
              {spark(Array.from({ length: 5 }, (_, w) => r.daily.slice(w * 7, w * 7 + 7).reduce((a, b) => a + b, 0)), r.avg)}
              <span className="pct">{r.pct == null ? 'new' : `+${r.pct}%`}</span></button></li>
          ))}</ul> : <Empty title="Nothing rising" body="Places, formations and appointments reporting above their usual rate show here." />}
        </section>

        <section className="w w-quiet card">
          <header className="card-h"><h2>Gone quiet</h2><Seg sm value={qn} onChange={setQn} items={[['3', '3 days'], ['5', '5 days'], ['7', '7 days']]} /></header>
          <p className="lk-explain">Places that usually report every week but have sent nothing recently.</p>
          {d.quiet.length ? <ul className="ins quiet">{d.quiet.map((q) => (
            <li key={q.id}><button title={q.name} onClick={(ev) => go.onProfile('location', q.id, q.name, ev.currentTarget)}>
              <span><span className="nm ent-name">{q.name}</span><span className="sub">Usually {q.avg} inputs / week · last input {fmtDate(q.last)}</span></span>
              <span className="quiet-ago">{q.days} days</span></button></li>
          ))}</ul> : <Empty title="Nothing has gone quiet" body={`Every regular source has reported in the last ${qn} days.`} />}
        </section>

        <section className="w w-hipri card">
          <header className="card-h"><h2>High priority, not yet linked</h2><span className="card-meta num">{d.high_unlinked.count}</span></header>
          <div className="rows compact stagger">{d.high_unlinked.entries.length ? d.high_unlinked.entries.map((e) => (
            <div key={e.id} data-id={e.id} className="row" tabIndex={0} onClick={(k) => blankClick(k) && go.onPick(e.id)}>
              <span className="r-id num">{e.sno}</span><span className="pri Flash">High</span>
              <span className="r-loc"><span className="ent-name">{e.location}</span></span><span className="r-text">{e.input}</span>
            </div>
          )) : <Empty title="Nothing outstanding" body="Every high-priority input is linked." />}</div>
        </section>
      </div>
    </div>
  )
}
