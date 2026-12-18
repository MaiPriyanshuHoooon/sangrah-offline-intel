import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lists, ReportOpts } from '../../preload'
import { Ic, Seg, Select, catKey, formationPaths, toast } from '../ui'
import { mapImage } from './MapView'
import { mapExtract } from './Basemap'

type Parts = 'summary' | 'table' | 'cats' | 'map' | 'timeline'
const PARTS: [Parts, string][] = [['summary', 'Summary paras'], ['table', 'Entries table'], ['cats', 'Category split'], ['map', 'Map extract'], ['timeline', 'Timeline']]
export type Scope = { kind: 'location' | 'formation' | 'appointment'; id: number; name: string }
type Tpl = ReportOpts['template']
const SIGNAL = (t: Tpl) => t === 'spotrep' || t === 'intrep'

// Letter details the operator types once; kept on this machine between sessions.
const DEF = { cls: 'RESTRICTED', template: 'intsum' as Tpl, file_no: '____/GS(Int)/26', to_addr: 'HQ XIV Corps (GS Int)', hq: 'Headquarters\n3 Infantry Division\n(GS Branch – Int)\nPIN : 912321\nC/o 56 APO', tele: '',
  name: '', rank: '', appt: 'GSO 2 (Int)', for: 'for GOC', parts: { summary: true, table: true, cats: true, map: true, timeline: false } as Record<Parts, boolean>,
  cats: [] as number[], comments: '', assessment: '', recommendations: '', precedence: 'IMMEDIATE', msg_from: '3 Inf Div (Int Cell)', info: '' }
const saved = (): typeof DEF => { try { return { ...DEF, ...JSON.parse(localStorage.rep ?? '{}') } } catch { return DEF } }

export default function Report({ lists, scope: start, ids, onClearIds }: { lists: Lists; scope?: Scope; ids?: number[]; onClearIds?: () => void }) {
  const [r, setR] = useState<typeof DEF>(saved)
  const [scope, setScope] = useState(start ? `${start.kind}:${start.id}` : '')
  const [from, setFrom] = useState(() => new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10))
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10))
  const [html, setHtml] = useState<string>()
  const [open, setOpen] = useState(''), [pack, setPack] = useState<string | null>()
  useEffect(() => { window.api.mapPack().then(setPack) }, [])
  useEffect(() => { if (start) setScope(`${start.kind}:${start.id}`) }, [start])
  useEffect(() => { localStorage.rep = JSON.stringify(r) }, [r])
  const set = <K extends keyof typeof DEF>(k: K, v: (typeof DEF)[K]) => setR((x) => ({ ...x, [k]: v }))

  const scopes = useMemo(() => [
    ...lists.locations.map((l) => ({ value: `location:${l.id}`, label: l.name })),
    ...formationPaths(lists.formations).map((f) => ({ value: `formation:${f.id}`, label: f.label })),
    ...lists.appointments.map((a) => ({ value: `appointment:${a.id}`, label: a.name }))
  ], [lists])

  // The map extract is drawn here from the same entries the letter lists.
  const opts = async (): Promise<ReportOpts> => {
    const [k, id] = scope.split(':')
    const filter = { ...(k ? { [`${k}_id`]: Number(id) } : {}), ...(r.cats.length ? { category_ids: r.cats } : {}) }
    const es = r.parts.map ? (await window.api.search(ids?.length ? {} : { ...filter, from, to })).filter((e) => !ids?.length || ids.includes(e.id)) : []
    const css = getComputedStyle(document.documentElement)
    const pins = es.filter((e) => e.lat != null && e.lon != null).map((e) => ({ lat: e.lat!, lon: e.lon!, name: e.location, colour: css.getPropertyValue(`--cat-${catKey(e.category)}`).trim() || '#333' }))
    const img = !r.parts.map || !es.length ? undefined : (pack && (await mapExtract(pack, pins))) || mapImage(lists.locations, es)
    return {
      map_image: img,
      template: r.template, classification: r.cls, scope: scopes.find((s) => s.value === scope)?.label ?? 'All inputs', from, to,
      filter, ids: ids?.length ? ids : undefined, file_no: r.file_no,
      header: { tele: r.tele || undefined, lines: r.hq.split('\n').filter(Boolean) }, addressees: r.to_addr.split('\n').filter(Boolean),
      parts: r.parts, signatory: { name: r.name, rank: r.rank, appt: r.appt, for: r.for || undefined }, distr: ['Int Sec (Office copy)'],
      comments: r.comments, assessment: r.assessment, recommendations: r.recommendations, msg: { precedence: r.precedence, from: r.msg_from, info: r.info || undefined }
    }
  }
  // Live preview: rebuilt shortly after any change, so the page always matches the form.
  useEffect(() => {
    let off = false
    const t = setTimeout(async () => { const h = await window.api.reportHtml(await opts()); if (!off) setHtml(h) }, 250)
    return () => { off = true; clearTimeout(t) }
  }, [r, scope, from, to, ids, lists, pack])

  const out = async (kind: 'pdf' | 'xlsx') => {
    const o = await opts(), ok = kind === 'pdf' ? await window.api.savePdf(o) : await window.api.saveExcel(o)
    if (ok) toast(`Report saved as ${kind === 'pdf' ? 'PDF' : 'Excel'}.`)
  }

  // The A4 page is drawn at full size and scaled to the pane width; its height follows the content.
  const pane = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null)
  const [k, setK] = useState(1), [ph, setPh] = useState(1123)
  useEffect(() => {
    const p = pane.current; if (!p) return
    const ro = new ResizeObserver(() => setK(Math.min(1, (p.clientWidth - 48) / 794))); ro.observe(p)
    return () => ro.disconnect()
  }, [])
  // Page height = bottom of the last block (appendices sit after the letter); scrollHeight can't shrink below the frame.
  const measure = () => { const d = frame.current?.contentDocument; if (d) setPh(Math.max(1123, Math.ceil(Math.max(0, ...[...d.body.children].map((c) => c.getBoundingClientRect().bottom)) + 24))) }

  const text = (key: 'comments' | 'assessment' | 'recommendations', hint: string) => <textarea className="rb-text" aria-label={hint} rows={4} value={r[key]} placeholder={hint} onChange={(e) => set(key, e.target.value)} autoFocus />
  const sig = SIGNAL(r.template)
  const scopeName = scopes.find((s) => s.value === scope)?.label ?? 'All entries'
  const tabs: [string, string, string][] = [
    ['scope', 'Scope', `${scopeName}${r.cats.length ? ` · ${r.cats.length} cat` : ''}`],
    ['letter', sig ? 'Message' : 'Letter', sig ? r.precedence : r.file_no],
    ['contents', sig ? 'Map extract' : 'Contents', sig ? (r.parts.map ? 'on' : 'off') : `${PARTS.filter(([key]) => r.parts[key]).length}/${PARTS.length}`],
    ...(r.template !== 'spotrep' ? [['summary', 'Summary', r.comments ? '✓' : ''] as [string, string, string]] : []),
    ['assess', 'Assessment', r.assessment ? '✓' : ''],
    ...(r.template !== 'spotrep' ? [['recom', 'Recommendations', r.recommendations ? '✓' : ''] as [string, string, string]] : []),
    ['sign', sig ? 'Logged by' : 'Signature', r.name]
  ]
  const panel = () => {
    if (!tabs.some(([t]) => t === open)) return null // tab hidden by the chosen format
    if (open === 'scope') return <div className="rb-row">
      <div className="rs-scope"><Select id="rScope" placeholder="All entries" value={scope} onChange={setScope} options={scopes} /></div>
      <input aria-label="From" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /><span className="rs-to">to</span>
      <input aria-label="To" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
      <div className="chips rs-cats" role="group" aria-label="Categories">{lists.categories.map((c) => {
        const on = r.cats.includes(c.id)
        return <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}><input type="checkbox" checked={on} onChange={() => set('cats', on ? r.cats.filter((x) => x !== c.id) : [...r.cats, c.id])} /><span>{c.name}</span></label>
      })}</div></div>
    if (open === 'letter') return sig ? <div className="rb-row">
      <Seg sm value={r.precedence} onChange={(v) => set('precedence', v)} items={[['FLASH', 'Flash'], ['IMMEDIATE', 'Immediate'], ['PRIORITY', 'Priority'], ['ROUTINE', 'Routine']]} />
      <input aria-label="From" placeholder="From" value={r.msg_from} onChange={(e) => set('msg_from', e.target.value)} />
      <input aria-label="To" placeholder="To" value={r.to_addr} onChange={(e) => set('to_addr', e.target.value)} />
      <input aria-label="Info" placeholder="Info (optional)" value={r.info} onChange={(e) => set('info', e.target.value)} /></div>
      : <div className="rb-row">
      <input aria-label="File no" className="num" placeholder="File no" value={r.file_no} onChange={(e) => set('file_no', e.target.value)} />
      <input aria-label="Addressed to" placeholder="Addressed to" value={r.to_addr} onChange={(e) => set('to_addr', e.target.value)} />
      <input aria-label="Tele" className="num rs-tele" placeholder="Tele" value={r.tele} onChange={(e) => set('tele', e.target.value)} />
      <textarea className="rb-hq" aria-label="Headquarters, one line each" rows={3} value={r.hq} onChange={(e) => set('hq', e.target.value)} /></div>
    if (open === 'contents') return <div className="rb-row checks">{(sig ? PARTS.filter(([key]) => key === 'map') : PARTS).map(([key, l]) => (
      <label key={key}><input type="checkbox" checked={!!r.parts[key]} onChange={(e) => set('parts', { ...r.parts, [key]: e.target.checked })} />{l}</label>))}</div>
    if (open === 'summary') return text('comments', 'Summary in your words, added after the automatic summary line…')
    if (open === 'assess') return text('assessment', 'Assessment: what do the inputs mean? Likely intent, threat, timing…')
    if (open === 'recom') return text('recommendations', 'Recommendations: action recommended…')
    if (open === 'sign') return <div className="rb-row">
      <input aria-label="Name" value={r.name} placeholder="Name" onChange={(e) => set('name', e.target.value)} />
      <input aria-label="Rank" className="rs-tele" value={r.rank} placeholder="Rank" onChange={(e) => set('rank', e.target.value)} />
      <input aria-label="Appointment" value={r.appt} placeholder="Appointment" onChange={(e) => set('appt', e.target.value)} /></div>
    return null
  }

  return (
    <div className="view-inner rep-view">
      <header className="card rep-top">
        <h1>Report builder</h1>
        <Seg sm value={r.template} onChange={(v) => set('template', v)} items={[['intsum', 'INTSUM'], ['consolidated', 'Consolidated'], ['spotrep', 'SPOTREP'], ['intrep', 'INTREP']]} />
        <Seg sm value={r.cls} onChange={(v) => set('cls', v)} items={[['RESTRICTED', 'Restricted'], ['CONFIDENTIAL', 'Confidential'], ['SECRET', 'Secret']]} />
        <span className="spacer" />
        <button className="btn" onClick={() => out('xlsx')}><Ic n="sheet" />Excel</button>
        <button className="btn primary" onClick={() => out('pdf')}><Ic n="download" />PDF</button>
      </header>
      {/* Every setting is one tab in a single bar; its panel opens under the bar (pushing the page down, never over it). Click again to close. */}
      <div className="card rep-bar">
        <div className="rb-tabs" role="tablist" aria-label="Report settings">{tabs.map(([id, label, meta]) => (
          <button key={id} role="tab" aria-selected={open === id} className="rb-tab" onClick={() => setOpen(open === id ? '' : id)}>
            <span>{label}</span>{meta && <span className="rb-meta">{meta}</span>}<Ic n="chevron" /></button>
        ))}</div>
        {!!ids?.length && <p className="tag rep-picks">{ids.length} selected {ids.length > 1 ? 'entries' : 'entry'} from search are in this report.<button type="button" className="lnk" onClick={onClearIds}>Use scope instead</button></p>}
        {open && <div className="rb-panel reveal" role="tabpanel">{panel()}</div>}
      </div>
      <div className="rep-body">
        <div className="rep-page" ref={pane}>
          {/* Report HTML comes from main; no scripts may run in it */}
          {html ? <div style={{ width: 794 * k, height: ph * k }}>
            <iframe ref={frame} className="a4-frame" title="A4 report preview" sandbox="allow-same-origin" srcDoc={html} onLoad={() => { measure(); const d = frame.current?.contentDocument; if (d) new ResizeObserver(() => requestAnimationFrame(measure)).observe(d.body) /* images decode after load */ }}
              style={{ width: 794, height: ph, transform: `scale(${k})`, transformOrigin: '0 0' }} />
          </div> : <div className="sk" style={{ width: 794 * k, aspectRatio: '1/1.414' }} />}
        </div>
      </div>
    </div>
  )
}
