# P2-03 — Grouped results with counts

## Algorithm
1. The renderer counts the current results by category (one pass, a Map).
2. Each group is a chip with its count, largest first; clicking it narrows the search to that category, clicking again clears it.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/Register.tsx` | counts + chips |

## Key function
```ts
export default function Register({ lists, onOpen, onNew }: { lists: Lists; onOpen: (id: number) => void; onNew: () => void }) {
  const [f, setF] = useState<Filter>({})
  const [text, setText] = useState('')
  const [rows, setRows] = useState<Entry[] | null>(null)
  const formations = useMemo(() => formationPaths(lists.formations), [lists])

  // Debounce typing so each key press doesn't hit the DB.
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, text: text || undefined })), 200); return () => clearTimeout(t) }, [text])
  useEffect(() => { window.api.search(f).then(setRows) }, [f])

  const set = (k: keyof Filter, v: string) => setF((x) => ({ ...x, [k]: v === '' ? undefined : k === 'from' || k === 'to' || k === 'priority' ? v : Number(v) }))
  const active = Object.values(f).some((v) => v != null)
  const counts = useMemo(() => {
    const m = new Map<string, { id: number; n: number }>()
    for (const r of rows ?? []) m.set(r.category, { id: r.category_id, n: (m.get(r.category)?.n ?? 0) + 1 })
    return [...m].sort((a, b) => b[1].n - a[1].n)
  }, [rows])

  const pick = (k: keyof Filter, label: string, items: { id: number; name: string; depth?: number }[]) => (
    <select className="field" aria-label={label} value={(f[k] as number) ?? ''} onChange={(e) => set(k, e.target.value)}>
      <option value="">{label}</option>
      {items.map((i) => <option key={i.id} value={i.id}>{' '.repeat(i.depth ?? 0)}{i.name}</option>)}
    </select>
  )

  return (
    <div>
      <header className="view-head">
        <div><h1>Search and link</h1><div className="sub">{rows ? `${rows.length} ${active ? 'matching' : ''} entries` : ' '}</div></div>
        <button className="btn primary" onClick={onNew}>New entry</button>
      </header>

      <div className="card filters">
        <input className="field search" type="search" placeholder="Search words in input, tags, remarks, source…" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        <div className="filter-row">
          <label className="range">From <input className="field" type="date" value={f.from ?? ''} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="range">To <input className="field" type="date" value={f.to ?? ''} onChange={(e) => set('to', e.target.value)} /></label>
          {pick('location_id', 'Any location', lists.locations)}
          {pick('formation_id', 'Any formation (incl. sub)', formations)}
          {pick('arm_id', 'Any arms', lists.arms)}
          {pick('category_id', 'Any category', lists.categories)}
          {pick('appointment_id', 'Any appointment', lists.appointments)}
          <select className="field" aria-label="Priority" value={f.priority ?? ''} onChange={(e) => set('priority', e.target.value)}>
            <option value="">Any priority</option>{['High', 'Med', 'Low'].map((p) => <option key={p}>{p}</option>)}
          </select>
          {active && <button className="btn" onClick={() => { setF({}); setText('') }}>Clear</button>}
        </div>
        {counts.length > 0 && (
          <div className="groups">
            {counts.map(([name, c]) => (
              <button key={name} className={`chip ${f.category_id === c.id ? 'on' : ''}`} aria-pressed={f.category_id === c.id}
                onClick={() => setF((x) => ({ ...x, category_id: x.category_id === c.id ? undefined : c.id }))}>
                {name} <span className="num">{c.n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!rows ? <div className="card skeleton" style={{ height: 320 }} />
        : !rows.length ? (active ? <Empty title="No matches" body="Try fewer filters or other words." />
          : <Empty title="Record your first input" body="Entries you save show up here, newest first." />)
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
```
`src/renderer/views/Register.tsx:5`

## How to debug
- Counts are over the shown results (max 500).

## Update: group index
- Result bar says "N entries in M locations"; a row of chips (name + count) under it jumps to each group (`#grp-<name>`, smooth scroll).

- The chips are now toggle filters in a boxed card: click to show only that group, click again to undo, several at once; "Show all" clears. Resets when "Group by" changes.

## Update: filter row and order
- Filters are one row of compact Select buttons (Location, Formation tree, Arms, Priority, From–to); the top bar is the only text search. Appointment filter removed from the UI (the search box matches appointment names).
- Order: Newest first (default) sorts groups by their newest entry, so a new entry and a new place show on top; Most entries = old behaviour.
- Filter card: row 1 = Arms, Priority, Clear | From–to, Newest first/Most entries; row 2 = category chips | Group by. Location/Formation filters removed: Group by + chips cover them.
- Rows: ⋯ menu (RowMenu in ui.tsx, portalled) with Edit / Delete (+Undo). Category and status in fixed-width columns.
- Row clicks: blankClick() in ui.tsx: ignores controls/chips/badges, and any text node whose rects contain the pointer. Only empty space selects.
- Filter line: chips + Group by | dates + Clear (margin-left:auto keeps dates right after wrap). Count + Newest/Most above the results. Chip card, arms and priority removed.
