# P8-14 — Map view in a report

**What:** The map as it is on screen can go into any report.

## Algorithm
1. `shoot` hides panels, switches to light colours and asks main for a picture of the map's part of the window.
2. The picture is kept in memory (`shot`) and replaces the report's own map until removed there.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/MapView.tsx` | `shoot` |
| `src/main/index.ts` | `map:shot` |
| `src/police/views/Report.tsx` | uses the picture |

## Key function
```ts
export default function Report({ lists, scope, ids, onClearIds }: { lists: PLists; scope?: Scope; ids?: number[]; onClearIds: () => void }) {
  const [r, setR] = useState(saved), [tpl, setTpl] = useState<Template>(scope ? (scope.kind === 'station' ? 'area' : 'profile') : 'input'), [parts, setParts] = useState(START[tpl])
  const [kind, setKind] = useState<PKind>(scope && scope.kind !== 'station' ? scope.kind : 'person'), [who, setWho] = useState(scope && scope.kind !== 'station' ? String(scope.id) : ''), [area, setArea] = useState(scope?.kind === 'station' ? String(scope.id) : '')
  const [from, setFrom] = useState(() => (scope ? '2000-01-01' : addDays(today(), -29))), [to, setTo] = useState(today), [cats, setCats] = useState<number[]>([])
  const [mask, setMask] = useState(true), [no, setNo] = useState('SGR/RPT/'), [remarks, setRemarks] = useState(''), [open, setOpen] = useState(''), [html, setHtml] = useState<string>(), [pack, setPack] = useState<string | null>(null)
  const [view, setView] = useState(shot.image)
  useEffect(() => { if (view) setParts((x) => ({ ...x, map: true })); api.mapPack().then(setPack) }, [])
  useEffect(() => { localStorage.prep = JSON.stringify(r) }, [r])
  const subjects = useSubjects(kind, lists), stations = stationOpts(lists)
  useEffect(() => { if (!who && subjects?.length) setWho(subjects[0].value) }, [subjects, who])
  const set = (x: Partial<typeof DEF>) => setR({ ...r, ...x }), pickTpl = (t: Template) => { setTpl(t); setParts({ ...START[t], ...(view && { map: true }) }) }
  const clean = (l?: string) => l?.replace(/ · \d+$/, '')
  const subject = tpl === 'profile' && who ? { kind, id: Number(who) } : undefined
  const scopeName = ids?.length ? 'Selected entries' : tpl === 'profile' ? clean(subjects?.find((s) => s.value === who)?.label) ?? scope?.name ?? '' : area ? stations.find((s) => s.value === area)?.label ?? '' : cats.length ? lists.categories.filter((c) => cats.includes(c.id)).map((c) => c.name).join(', ') : 'All entries'

  const opts = async (): Promise<ReportOpts> => {
    const filter: Filter = { ...(subject ? profileFilter(kind, subject.id) : area && tpl !== 'profile' ? { station_id: Number(area) } : {}), ...(cats.length ? { category_ids: cats } : {}) }
    let map_image: string | undefined
    if (parts.map && view) map_image = view
    else if (parts.map) {
      const es = (await api.search(ids?.length ? {} : { ...filter, from, to })).filter((e) => !ids?.length || ids.includes(e.id)), css = getComputedStyle(document.documentElement), used = new Set(es.map((e) => e.location_id))
      const pins = es.filter((e) => e.lat != null && e.lon != null).map((e) => ({ lat: e.lat!, lon: e.lon!, name: e.location, colour: css.getPropertyValue(`--cat-${catKey(e.category)}`).trim() || '#333' }))
      if (pins.length) map_image = (pack && (await mapExtract(pack, pins))) || mapImage(lists.locations.filter((l) => used.has(l.id)) as never, es as never)
    }
    return { template: tpl, classification: r.cls, scope: scopeName, from, to, filter, ids: ids?.length ? ids : undefined, subject, report_no: no === 'SGR/RPT/' ? '' : no, unit: r.unit.split('\n').filter(Boolean), addressee: r.addressee || undefined, parts, map_image, remarks, mask, signatory: { name: r.name, rank: r.rank, appt: r.appt } }
  }
  useEffect(() => {
    if (tpl === 'profile' && !who) return
    let off = false
    const t = setTimeout(async () => { const h = await api.reportHtml(await opts()); if (!off) setHtml(h) }, 250)
    return () => { off = true; clearTimeout(t) }
  }, [r, tpl, parts, kind, who, area, from, to, cats, mask, no, remarks, ids, lists, pack, scopeName, view])
  const out = async (k: 'pdf' | 'xlsx') => { const o = await opts(); if (k === 'pdf' ? await api.savePdf(o) : await api.saveExcel(o)) toast(`Report saved as ${k === 'pdf' ? 'PDF' : 'Excel'}.`) }

  const inp = (label: string, v: string, f: (v: string) => void, cls = '') => <input className={cls} aria-label={label} placeholder={label} value={v} onChange={(e) => f(e.target.value)} />
  const tabs: [string, string, string][] = [['scope', 'Scope', scopeName], ['contents', 'Contents', `${PARTS.filter(([k]) => parts[k]).length}/${PARTS.length}`], ['letter', 'Heading', no === 'SGR/RPT/' ? '' : no], ['remarks', 'Remarks', remarks ? '✓' : ''], ['sign', 'Signature', r.name]]
  const panel = () => {
    if (open === 'scope') return <div className="rb-row">
      {tpl === 'profile' ? <><Seg sm value={kind} onChange={(k) => { setKind(k); setWho('') }} items={KINDS.filter(([k]) => k !== 'station')} /><div className="rs-scope"><Select label="Whose profile" placeholder="Choose…" value={who} onChange={(v) => v && setWho(v)} options={subjects ?? []} /></div></>
        : <div className="rs-scope"><Select label="Police station" placeholder="All stations" value={area} onChange={setArea} options={stations} /></div>}
      <input aria-label="From" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /><span className="rs-to">to</span><input aria-label="To" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
      <div className="chips rs-cats" role="group" aria-label="Categories">{lists.categories.map((c) => <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}><input type="checkbox" checked={cats.includes(c.id)} onChange={() => setCats(cats.includes(c.id) ? cats.filter((x) => x !== c.id) : [...cats, c.id])} /><span>{c.name}</span></label>)}</div></div>
    if (open === 'contents') return <div className="rb-row checks">{PARTS.map(([k, l]) => <label key={k}><input type="checkbox" checked={parts[k]} onChange={(e) => setParts({ ...parts, [k]: e.target.checked })} />{l}</label>)}</div>
    if (open === 'letter') return <div className="rb-row">{inp('Report number', no, setNo, 'num')}{inp('Addressed to', r.addressee, (v) => set({ addressee: v }))}<textarea className="rb-hq" aria-label="Unit, one line each" placeholder={'Unit, one line each'} rows={3} value={r.unit} onChange={(e) => set({ unit: e.target.value })} /></div>
    if (open === 'remarks') return <textarea className="rb-text" aria-label="Remarks" rows={4} autoFocus placeholder="Remarks in your words, added to the summary" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
    return <div className="rb-row">{inp('Name', r.name, (v) => set({ name: v }))}{inp('Rank', r.rank, (v) => set({ rank: v }))}{inp('Appointment', r.appt, (v) => set({ appt: v }))}</div>
  }
  return (
    <div className="view-inner rep-view">
      <header className="card rep-top"><h1>Reports</h1><Seg sm value={tpl} onChange={pickTpl} items={TPL} />
        <Seg sm value={r.cls} onChange={(v) => set({ cls: v })} items={[['RESTRICTED', 'Restricted'], ['CONFIDENTIAL', 'Confidential'], ['SECRET', 'Secret']]} />
        <label className="p-check"><input type="checkbox" checked={mask} onChange={(e) => setMask(e.target.checked)} />Mask victims and minors</label><span className="spacer" />
        <button className="btn" onClick={() => out('xlsx')}><Ic n="sheet" />Excel</button><button className="btn primary" onClick={() => out('pdf')}><Ic n="download" />PDF</button></header>
      <div className="card rep-bar"><div className="rb-tabs" role="tablist" aria-label="Report settings">{tabs.map(([k, l, m]) => <button key={k} role="tab" aria-selected={open === k} className="rb-tab" onClick={() => setOpen(open === k ? '' : k)}><span>{l}</span>{m && <span className="rb-meta">{m}</span>}<Ic n="chevron" /></button>)}</div>
        {!!ids?.length && <p className="tag rep-picks">{ids.length} selected {ids.length > 1 ? 'entries' : 'entry'} from search are in this report.<button type="button" className="lnk" onClick={onClearIds}>Use scope instead</button></p>}
        {view && <p className="tag rep-picks">The map view you added is in this report.<button type="button" className="lnk" onClick={() => { shot.image = undefined; setView(undefined) }}>Use the map of the entries instead</button></p>}
        {open && <div className="rb-panel reveal" role="tabpanel">{panel()}</div>}</div>
      <div className="rep-body"><A4Preview html={html} /></div>
    </div>
  )
}
```
`src/police/views/Report.tsx:27`

## How to debug
- Part of the map missing: only what fits in the window is in the picture.
- the check that covers it: by hand: add a view, open Reports
