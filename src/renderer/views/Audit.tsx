import { useEffect, useState } from 'react'
import type { AuditRow } from '../../preload'
import { Empty, fmtDate } from '../ui'

const LABEL: Record<string, string> = {
  password_set: 'Password set', login: 'Signed in', lock: 'Locked',
  entry_add: 'Entry added', entry_edit: 'Entry edited', entry_delete: 'Entry deleted',
  attach: 'File attached', export_file: 'File copy saved', list_add: 'List item added',
  link_confirmed: 'Link confirmed', link_rejected: 'Link rejected', link_later: 'Link set for later', link_undo: 'Link decision undone',
  report_pdf: 'Report saved as PDF', report_xlsx: 'Report saved as Excel', backup: 'Backup made', restore: 'Backup restored'
}
const KINDS = [['', 'All'], ['entry', 'Entries'], ['link', 'Links'], ['report', 'Reports'], ['backup', 'Backups'], ['login', 'Sign-in']] as const

// One line of context from the stored JSON detail.
function note(r: AuditRow) {
  const d = r.detail ? JSON.parse(r.detail) : {}
  if (r.action === 'lock') return d.reason === 'idle' ? 'after idle time' : ''
  if (r.action === 'list_add') return `${r.entity}: ${d.name}`
  if (r.action.startsWith('link_')) return `entries ${d.a} and ${d.b}${d.from ? `, was ${d.from}` : ''}`
  if (d.to) return String(d.to)
  if (d.from) return String(d.from)
  return d.name ?? ''
}

export default function Audit({ onOpen }: { onOpen: (id: number) => void }) {
  const [kind, setKind] = useState('')
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [more, setMore] = useState(true)
  const load = async (before?: number) => {
    const r = await window.api.audit({ action: kind || undefined, before, limit: 100 })
    setMore(r.length === 100)
    setRows((x) => (before && x ? [...x, ...r] : r))
  }
  useEffect(() => { setRows(null); load() }, [kind])

  const days = new Map<string, AuditRow[]>()
  for (const r of rows ?? []) { const k = r.at.slice(0, 10); days.set(k, [...(days.get(k) ?? []), r]) }

  return (
    <div>
      <header className="view-head">
        <div><h1>Audit log</h1><div className="sub">Every action on this workstation. It can't be edited or deleted.</div></div>
      </header>
      <div className="groups" style={{ marginBottom: 12 }}>
        {KINDS.map(([k, l]) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}
      </div>
      {!rows ? <div className="card skeleton" style={{ height: 320 }} />
        : !rows.length ? <Empty title="Nothing here yet" body="Actions show up here as they happen." />
          : [...days].map(([day, rs]) => (
            <section key={day} className="audit-day">
              <h2>{fmtDate(day)}</h2>
              <div className="card">
                {rs.map((r, i) => (
                  <div key={r.id} className="audit-row" style={{ animationDelay: `${Math.min(i, 12) * 20}ms` }}>
                    {/* stored in UTC, shown in local time */}
                    <span className="num">{new Date(r.at.replace(' ', 'T') + 'Z').toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span>{LABEL[r.action] ?? r.action}</span>
                    {r.sno ? <button className="mono link" onClick={() => onOpen(r.entity_id!)}>{r.sno}</button> : <span />}
                    <span className="clip sub">{note(r)}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
      {rows && more && <button className="btn" style={{ marginTop: 12 }} onClick={() => load(rows[rows.length - 1].id)}>Load older</button>}
    </div>
  )
}
