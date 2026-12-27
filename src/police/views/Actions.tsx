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

function Assign({ lists, onDone }: { lists: PLists; onDone: () => void }) {
  const [q, setQ] = useState(''), [hits, setHits] = useState<PEntry[]>([]), [entry, setEntry] = useState('')
  const [task, setTask] = useState(''), [team, setTeam] = useState(''), [due, setDue] = useState('')
  useEffect(() => { const t = setTimeout(() => api.search({ text: q || undefined }).then((r) => { const s = r.slice(0, 50); setHits(s); setEntry((x) => (s.some((e) => String(e.id) === x) ? x : '')) }), 150); return () => clearTimeout(t) }, [q])
  const save = async (e: React.FormEvent) => { e.preventDefault(); if (!entry || !task.trim()) return; await api.addAction(Number(entry), { task, team_id: team ? Number(team) : null, due: due || null }); toast('Action assigned.'); onDone() }
  return (
    <form className="card entry-form reveal" onSubmit={save}>
      <div className="f-row">
        <div className="field"><label htmlFor="aq">Find the entry</label><input id="aq" autoFocus placeholder="Entry number, person or word" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="field"><label htmlFor="ae">Entry *</label><Select id="ae" placeholder="Select…" value={entry} onChange={setEntry} options={hits.map((e) => ({ value: String(e.id), label: `${e.sno} · ${e.input.slice(0, 60)}` }))} /></div>
      </div>
      <div className="act-row"><input aria-label="Action to be taken" maxLength={300} placeholder="What is to be done *" value={task} onChange={(e) => setTask(e.target.value)} />
        <Select label="Assigned to" placeholder="Assign to" value={team} onChange={setTeam} options={opts(lists.teams)} /><input type="date" aria-label="Due date" value={due} onChange={(e) => setDue(e.target.value)} />
        <button className="btn primary" disabled={!entry || !task.trim()}>Assign</button></div>
    </form>
  )
}
