import { useEffect, useState } from 'react'
import { Ic, Seg, Select, catKey, toast } from '../../renderer/ui'
import A4Preview from '../../renderer/views/A4Preview'
import { mapExtract } from '../../renderer/views/Basemap'
import { mapImage } from '../../renderer/views/MapView'
import { addDays, today } from '../../shared/validate'
import { api } from '../api'
import type { Filter } from '../entries'
import { KINDS, profileFilter, type PKind } from '../profiles'
import type { Part, ReportOpts, Template } from '../reports'
import type { PLists } from '../shared'
import { stationOpts } from './parts'
import { shot } from './Map'
import { useSubjects } from './Profile'

export type Scope = { kind: PKind; id: number; name: string }
const TPL: [Template, string][] = [['input', 'Input summary'], ['profile', 'Profile'], ['area', 'Area'], ['action', 'Action taken']]
const PARTS: [Part, string][] = [['summary', 'Summary'], ['places', 'By place'], ['people', 'Persons and groups'], ['numbers', 'Vehicles, phones, accounts'], ['map', 'Map extract'], ['actions', 'Actions taken'], ['timeline', 'Timeline and links'], ['list', 'Full list']]
const on = (...ks: Part[]) => Object.fromEntries(PARTS.map(([k]) => [k, ks.includes(k)])) as Record<Part, boolean>
// What each report starts with; the checkboxes change it for this report only.
const START: Record<Template, Record<Part, boolean>> = { input: on('summary', 'places', 'people', 'numbers', 'map', 'list'), profile: on('summary', 'people', 'numbers', 'map', 'actions', 'timeline'), area: on('summary', 'places', 'people', 'map', 'actions', 'list'), action: on('summary', 'actions') }

// Unit and signature are typed once and kept on this computer; nothing from the register is.
const DEF = { cls: 'RESTRICTED', unit: '', addressee: '', name: '', rank: '', appt: '' }
const saved = (): typeof DEF => { try { return { ...DEF, ...JSON.parse(localStorage.prep ?? '{}') } } catch { return DEF } }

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
