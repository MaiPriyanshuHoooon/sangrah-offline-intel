import { useEffect, useState } from 'react'
import type { Entry } from '../../preload'
import { Empty, fmtDate } from '../ui'

// Phase 1: latest entries. Phase 2 adds filters and word search here.
export default function Register({ onOpen, onNew }: { onOpen: (id: number) => void; onNew: () => void }) {
  const [rows, setRows] = useState<Entry[] | null>(null)
  useEffect(() => { window.api.entries().then(setRows) }, [])

  return (
    <div>
      <header className="view-head">
        <div><h1>Search and link</h1><div className="sub">{rows ? `${rows.length} entries` : ' '}</div></div>
        <button className="btn primary" onClick={onNew}>New entry</button>
      </header>
      {!rows ? <div className="card skeleton" style={{ height: 320 }} />
        : !rows.length ? <Empty title="Record your first input" body="Entries you save show up here, newest first." />
          : (
            <div className="card" style={{ overflow: 'hidden' }}>
              <table className="register">
                <thead><tr><th>S No</th><th>Date</th><th>Location</th><th>Formation</th><th>Category</th><th>Input</th><th>Appointments</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={r.id} tabIndex={0} style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                      onClick={() => onOpen(r.id)} onKeyDown={(e) => e.key === 'Enter' && onOpen(r.id)}>
                      <td className="mono">{r.sno}</td>
                      <td className="num">{fmtDate(r.date)}</td>
                      <td>{r.location}</td>
                      <td>{r.formation}</td>
                      <td><span className="pill">{r.category}</span></td>
                      <td className="clip">{r.input}</td>
                      <td>{r.appointments ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
    </div>
  )
}
