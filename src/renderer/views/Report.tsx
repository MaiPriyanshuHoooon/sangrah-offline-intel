import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lists, ReportOpts } from '../../preload'
import { Ic, Seg, Select, catKey, formationPaths, toast } from '../ui'
import { mapImage } from './MapView'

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
  const [open, setOpen] = useState('scope')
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
    return {
      map_image: r.parts.map && es.length ? mapImage(lists.locations, es) : undefined,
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
  }, [r, scope, from, to, ids, lists])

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
  const measure = () => { const d = frame.current?.contentDocument; if (d) setPh(Math.max(1123, d.documentElement.scrollHeight)) }

  const field = (id: string, label: string, el: React.ReactNode) => <div className="field"><label htmlFor={id}>{label}</label>{el}</div>
  const sec = (id: string, title: string, body: React.ReactNode, meta?: React.ReactNode) => (
    <section className={`rep-sec ${open === id ? 'open' : ''}`}>
      <button className="rep-sec-h" aria-expanded={open === id} onClick={() => setOpen(open === id ? '' : id)}><Ic n="chevron" /><span>{title}</span>{meta && <span className="card-meta">{meta}</span>}</button>
      {open === id && <div className="rep-sec-b reveal">{body}</div>}
    </section>
  )
  const text = (key: 'comments' | 'assessment' | 'recommendations', hint: string) => <textarea id={`r-${key}`} rows={5} value={r[key]} placeholder={hint} onChange={(e) => set(key, e.target.value)} />
  const sig = SIGNAL(r.template)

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
      <div className="rep-body">
        <div className="rep-outline">
          {!!ids?.length && <p className="tag rep-picks">{ids.length} selected {ids.length > 1 ? 'entries' : 'entry'} from search are in this report.<button type="button" className="lnk" onClick={onClearIds}>Use scope instead</button></p>}
          {sec('scope', 'Scope and period', <>
            {field('rScope', 'Location, formation or appointment', <Select id="rScope" placeholder="All entries" value={scope} onChange={setScope} options={scopes} />)}
            <fieldset className="field"><legend>Categories {r.cats.length ? '' : '(all)'}</legend><div className="chips">{lists.categories.map((c) => {
              const on = r.cats.includes(c.id)
              return <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}><input type="checkbox" checked={on} onChange={() => set('cats', on ? r.cats.filter((x) => x !== c.id) : [...r.cats, c.id])} /><span>{c.name}</span></label>
            })}</div></fieldset>
            <div className="f-row" style={{ gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {field('rFrom', 'From', <input id="rFrom" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />)}
              {field('rTo', 'To', <input id="rTo" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />)}
            </div>
          </>, scopes.find((s) => s.value === scope)?.label ?? 'All entries')}
          {sec('letter', sig ? 'Message header' : 'Letterhead and file no', sig ? <>
            <div className="field"><label>Precedence</label><Seg sm value={r.precedence} onChange={(v) => set('precedence', v)} items={[['FLASH', 'Flash'], ['IMMEDIATE', 'Immediate'], ['PRIORITY', 'Priority'], ['ROUTINE', 'Routine']]} /></div>
            {field('rMsgFrom', 'From', <input id="rMsgFrom" value={r.msg_from} onChange={(e) => set('msg_from', e.target.value)} />)}
            {field('rAddr', 'To', <textarea id="rAddr" rows={2} value={r.to_addr} onChange={(e) => set('to_addr', e.target.value)} />)}
            {field('rInfo', 'Info', <input id="rInfo" value={r.info} placeholder="e.g. HQ Northern Comd (GS Int)" onChange={(e) => set('info', e.target.value)} />)}
          </> : <>
            {field('rFile', 'File no', <input id="rFile" className="num" value={r.file_no} onChange={(e) => set('file_no', e.target.value)} />)}
            {field('rHq', 'Headquarters (one line each)', <textarea id="rHq" rows={5} value={r.hq} onChange={(e) => set('hq', e.target.value)} />)}
            {field('rTele', 'Tele', <input id="rTele" className="num" value={r.tele} onChange={(e) => set('tele', e.target.value)} />)}
            {field('rAddr', 'Addressed to', <textarea id="rAddr" rows={2} value={r.to_addr} onChange={(e) => set('to_addr', e.target.value)} />)}
          </>, sig ? r.precedence : r.file_no)}
          {sig ? sec('contents', 'Map extract', <div className="checks"><label><input type="checkbox" checked={r.parts.map} onChange={(e) => set('parts', { ...r.parts, map: e.target.checked })} />Attach the map extract</label></div>, r.parts.map ? 'on' : 'off')
            : sec('contents', 'Contents', <div className="checks">{PARTS.map(([key, l]) => (
              <label key={key}><input type="checkbox" checked={!!r.parts[key]} onChange={(e) => set('parts', { ...r.parts, [key]: e.target.checked })} />{l}</label>
            ))}</div>, `${PARTS.filter(([key]) => r.parts[key]).length} of ${PARTS.length}`)}
          {r.template !== 'spotrep' && sec('summary', 'Summary (your words)', text('comments', 'Added after the automatic summary line…'), r.comments ? 'written' : '')}
          {sec('assess', 'Assessment', text('assessment', 'What do the inputs mean? Likely intent, threat, timing…'), r.assessment ? 'written' : '')}
          {r.template !== 'spotrep' && sec('recom', 'Recommendations', text('recommendations', 'Action recommended…'), r.recommendations ? 'written' : '')}
          {sec('sign', sig ? 'Logged by' : 'Signature', <>
            {field('rName', 'Name', <input id="rName" value={r.name} placeholder="Name" onChange={(e) => set('name', e.target.value)} />)}
            <div className="f-row" style={{ gridTemplateColumns: '1fr 1.6fr', gap: 8 }}>
              {field('rRank', 'Rank', <input id="rRank" value={r.rank} placeholder="Maj" onChange={(e) => set('rank', e.target.value)} />)}
              {field('rAppt', 'Appointment', <input id="rAppt" value={r.appt} onChange={(e) => set('appt', e.target.value)} />)}
            </div>
          </>, r.name)}
        </div>
        <div className="rep-page" ref={pane}>
          {/* Report HTML comes from main; no scripts may run in it */}
          {html ? <div style={{ width: 794 * k, height: ph * k }}>
            <iframe ref={frame} className="a4-frame" title="A4 report preview" sandbox="allow-same-origin" srcDoc={html} onLoad={measure}
              style={{ width: 794, height: ph, transform: `scale(${k})`, transformOrigin: '0 0' }} />
          </div> : <div className="sk" style={{ width: 794 * k, aspectRatio: '1/1.414' }} />}
        </div>
      </div>
    </div>
  )
}
