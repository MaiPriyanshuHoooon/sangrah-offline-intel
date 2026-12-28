import { useEffect, useState } from 'react'
import type { AuditRow } from '../../preload'
import cfg from '@edition/config'
import { Empty, Ic, Seg, Skeleton, fmtDate } from '../ui'

const LABEL: Record<string, string> = {
  password_set: 'Password set', password_reset: 'Password reset with the recovery key', password_change: 'Password changed', demo: 'Demo entries added', recovery_key: 'New recovery key made', login: 'Signed in', lock: 'Locked',
  entry_add: 'Entry added', entry_edit: 'Entry edited', entry_delete: 'Entry deleted', entry_restore: 'Entry restored',
  attach: 'File attached', entry_found: 'Detail added from a file', export_file: 'File copy saved', list_add: 'List item added', list_remove: 'List item removed',
  link_confirmed: 'Link confirmed', link_rejected: 'Link rejected', link_later: 'Link set for later', link_undo: 'Link decision undone',
  report_pdf: 'Report saved as PDF', report_xlsx: 'Report saved as Excel', backup: 'Backup made', restore: 'Backup restored',
  entry_draft: 'Draft saved', action_add: 'Action assigned', action_close: 'Action closed', action_reopen: 'Action opened again', entity_edit: 'Profile details changed', list_limits: 'Station limits loaded'
}
type Kind = 'all' | 'action' | 'entry' | 'link' | 'report' | 'backup' | 'list' | 'login'
const KINDS: [Kind, string][] = [['all', 'All'], ['entry', 'Entries'], ...(cfg.id === 'police' ? [['action', 'Actions'] as [Kind, string]] : []), ['link', 'Links'], ['report', 'Reports'], ['backup', 'Backups'], ['list', 'Lists'], ['login', 'Sign-in']]
const ICON: Record<string, string> = { entry: 'entry', link: 'link', report: 'report', backup: 'download', restore: 'reset', list: 'layers', login: 'lock', lock: 'lock', password: 'shield', recovery: 'shield', attach: 'entry', export: 'download', action: 'check', entity: 'user' }

// One line of context from the stored JSON detail.
function note(r: AuditRow) {
  const d = r.detail ? JSON.parse(r.detail) : {}
  if (r.action === 'lock') return d.reason === 'idle' ? 'after idle time' : ''
  if (r.action.startsWith('list_')) return `${r.entity}: ${d.name}`
  if (r.action.startsWith('link_')) return `entries ${(d.ids ?? [d.a, d.b]).join(', ')}${d.from ? `, was ${d.from}` : ''}`
  if (d.to) return String(d.to)
  if (d.from) return String(d.from)
  return d.name ?? ''
}
const time = (at: string) => new Date(at.replace(' ', 'T') + 'Z').toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

export default function Audit({ onShow }: { onShow: (id: number) => void }) {
  const [kind, setKind] = useState<Kind>('all')
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [more, setMore] = useState(true)
  const load = async (before?: number) => {
    // Sign-in covers both login and lock rows
    const action = kind === 'all' ? undefined : kind
    const r = await window.api.audit({ action, before, limit: 100 })
    const keep = kind === 'login' ? [...r, ...(before ? [] : await window.api.audit({ action: 'lock', limit: 100 }))].sort((a, b) => b.id - a.id) : r
    setMore(r.length === 100)
    setRows((x) => (before && x ? [...x, ...keep] : keep))
  }
  useEffect(() => { setRows(null); load() }, [kind])

  const days = new Map<string, AuditRow[]>()
  for (const r of rows ?? []) { const k = r.at.slice(0, 10); days.set(k, [...(days.get(k) ?? []), r]) }

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Audit log</h1><p className="sub">Every action on this workstation. It can't be edited or deleted.</p></div></header>
      <Seg value={kind} onChange={setKind} items={KINDS} />
      {!rows ? <Skeleton rows={8} />
        : !rows.length ? <div className="card"><Empty title="Nothing here yet" body="Actions of this kind show up here as they happen." /></div>
          : <div className="stagger">{[...days].map(([day, rs]) => (
            <section key={day} className="card grp">
              <header className="grp-h"><span className="ent-name">{fmtDate(day)}</span><span className="card-meta"><span className="num">{rs.length}</span> actions</span></header>
              <div className="rows">{rs.map((r) => (
                <div key={r.id} className="row audit-row">
                  <span className="num au-t">{time(r.at)}</span>
                  <span className="au-ic"><Ic n={ICON[r.action.split('_')[0]] ?? 'clock'} /></span>
                  <span className="au-a">{LABEL[r.action] ?? r.action}</span>
                  {r.sno ? <button className="lnk num" onClick={() => onShow(r.entity_id!)}>{r.sno}</button> : <span className="au-sno" />}
                  <span className="r-text">{note(r)}</span>
                </div>
              ))}</div>
            </section>
          ))}</div>}
      {rows && more && <button className="btn" onClick={() => load(rows[rows.length - 1].id)}>Load older</button>}
    </div>
  )
}
