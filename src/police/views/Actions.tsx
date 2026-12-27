import { useEffect, useState } from 'react'
import { Empty, Ic, Seg, Select, Skeleton, fmtDate, toast } from '../../renderer/ui'
import { api } from '../api'
import type { ActionQuery } from '../entries'
import { RESULTS, type Action, type PEntry, type PLists } from '../shared'
import { names, opts } from './parts'

type State = 'open' | 'overdue' | 'closed' | 'all'

// What was assigned on which entry, to whom, by when, and what came of it.
export default function Actions({ lists, onSelect }: { lists: PLists; onSelect: (id: number) => void }) {
  const [state, setState] = useState<State>('open'), [team, setTeam] = useState(''), [rows, setRows] = useState<Action[]>()
  const [closing, setClosing] = useState<{ id: number; result: string; outcome: string }>(), [adding, setAdding] = useState(false)
  const load = () => api.actions({ state: state === 'all' ? undefined : state, team_id: team ? Number(team) : undefined } as ActionQuery).then(setRows)
  useEffect(() => { load() }, [state, team])
  const close = async () => {
    if (!closing?.result) return
    const id = closing.id
    await api.closeAction(id, closing.result, closing.outcome); setClosing(undefined); load()
    toast('Action closed.', ['Undo', async () => { await api.closeAction(id, null); load() }])
  }
  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Actions</h1><p className="sub">Work assigned on entries. Overdue actions come first.</p></div>
        <div className="vh-act"><button className="btn primary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Ic n="entry" />Assign action</button></div></header>
      {adding && <Assign lists={lists} onDone={() => { setAdding(false); load() }} />}
      <div className="filters fbar p-fbar"><Seg sm value={state} onChange={setState} items={[['open', 'Open'], ['overdue', 'Overdue'], ['closed', 'Closed'], ['all', 'All']]} />
        <Select label="Team" placeholder="All teams" value={team} onChange={setTeam} options={opts(lists.teams)} /></div>
      {!rows ? <Skeleton /> : !rows.length ? <div className="card"><Empty title="No actions here" body="Assign one from an entry, or with the button above." /></div> : (
        <section className="card"><table className="p-table"><thead><tr><th>Entry</th><th>Action</th><th>Assigned to</th><th>Due</th><th>Status</th><th /></tr></thead>
          <tbody>{rows.map((a) => [
            <tr key={a.id} className={a.state === 'Overdue' ? 'late' : ''}>
              <td><button className="lnk num" title={a.input} onClick={() => onSelect(a.entry_id)}>{a.sno}</button></td><td>{a.task}{a.outcome && <span className="hint"> {a.outcome}</span>}</td><td>{a.team ?? 'Not assigned'}</td><td className="num">{a.due ? fmtDate(a.due) : '–'}</td>
              <td><span className={`badge ${a.state === 'Overdue' ? 'false' : a.state === 'Closed' ? 'linked' : 'pending'}`}>{a.result ?? a.state}</span></td>
              <td>{a.state === 'Closed' ? <button className="btn sm ghost" onClick={async () => { await api.closeAction(a.id, null); load() }}>Open again</button>
                : <button className="btn sm" aria-expanded={closing?.id === a.id} onClick={() => setClosing(closing?.id === a.id ? undefined : { id: a.id, result: '', outcome: '' })}>Close</button>}</td>
            </tr>,
            closing?.id === a.id && <tr key={`c${a.id}`}><td colSpan={6}><div className="act-row">
              <input aria-label="Outcome" autoFocus placeholder="What came of it (optional)" value={closing.outcome} onChange={(e) => setClosing({ ...closing, outcome: e.target.value })} />
              <Select label="Result" placeholder="Result" value={closing.result} onChange={(v) => setClosing({ ...closing, result: v })} options={names(RESULTS)} />
              <button className="btn primary" disabled={!closing.result} onClick={close}><Ic n="check" />Close action</button></div></td></tr>
          ])}</tbody></table></section>)}
    </div>
  )
}

// Click to see the entries, type to narrow them. After a pick, clicking lists every entry again.
function EntryPick({ onPick }: { onPick: (id?: number) => void }) {
  const [q, setQ] = useState(''), [picked, setPicked] = useState(''), [hits, setHits] = useState<PEntry[]>(), [open, setOpen] = useState(false), [hi, setHi] = useState(0)
  useEffect(() => { let off = false; const t = setTimeout(() => api.search({ text: q === picked ? undefined : q || undefined }).then((r) => { if (!off) { setHits(r.slice(0, 30)); setHi(0) } }), 150); return () => { off = true; clearTimeout(t) } }, [q, picked])
  const go = (e: PEntry) => { const t = `${e.sno} · ${e.input}`; onPick(e.id); setQ(t); setPicked(t); setOpen(false) }
  return (
    <div className="msearch" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}><Ic n="search" />
      <input id="ae" autoFocus autoComplete="off" role="combobox" aria-expanded={open} placeholder="Type an entry number, name, place or word" value={q} onClick={(e) => { setOpen(true); if (q === picked) e.currentTarget.select() }}
        onChange={(e) => { setQ(e.target.value); setPicked(''); onPick(undefined); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); setHi((i) => Math.max(0, Math.min((hits?.length ?? 1) - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))) }
          if (e.key === 'Enter' && open) { e.preventDefault(); if (hits?.[hi]) go(hits[hi]) }
          if (e.key === 'Escape') setOpen(false)
        }} />
      {open && hits && <ul className="msearch-list" role="listbox">{hits.map((e, i) => <li key={e.id} role="option" aria-selected={i === hi} ref={(el) => { if (i === hi) el?.scrollIntoView({ block: 'nearest' }) }}>
        <button type="button" tabIndex={-1} onMouseDown={(k) => k.preventDefault()} onClick={() => go(e)}><b><span className="num">{e.sno}</span> · {e.location}</b><span>{e.input}</span></button></li>)}
        {!hits.length && <li className="none">No entry matches.</li>}</ul>}
    </div>
  )
}

function Assign({ lists, onDone }: { lists: PLists; onDone: () => void }) {
  const [entry, setEntry] = useState<number>(), [task, setTask] = useState(''), [team, setTeam] = useState(''), [due, setDue] = useState('')
  const save = async (e: React.FormEvent) => { e.preventDefault(); if (!entry || !task.trim()) return; await api.addAction(entry, { task, team_id: team ? Number(team) : null, due: due || null }); toast('Action assigned.'); onDone() }
  return (
    <form className="card entry-form reveal p-assign" onSubmit={save}>
      <div className="field p-find"><label htmlFor="ae">Entry *</label><EntryPick onPick={setEntry} /></div>
      <div className="act-row"><input aria-label="Action to be taken" maxLength={300} placeholder="What is to be done *" value={task} onChange={(e) => setTask(e.target.value)} />
        <Select label="Assigned to" placeholder="Assign to" value={team} onChange={setTeam} options={opts(lists.teams)} /><input type="date" aria-label="Due date" value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="btn primary" disabled={!entry || !task.trim()}>Assign</button></div>
    </form>
  )
}
