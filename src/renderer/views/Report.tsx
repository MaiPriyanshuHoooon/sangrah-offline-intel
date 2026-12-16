import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lists, ReportOpts } from '../../preload'
import { Ic, Seg, Select, formationPaths, toast } from '../ui'
import { mapImage } from './MapView'

type Parts = 'summary' | 'table' | 'cats' | 'map' | 'timeline'
const PARTS: [Parts, string][] = [['summary', 'Summary paras'], ['table', 'Entries table'], ['cats', 'Category split'], ['map', 'Map extract'], ['timeline', 'Timeline']]
export type Scope = { kind: 'location' | 'formation' | 'appointment'; id: number; name: string }

// Letter details the operator types once; kept on this machine between sessions.
const DEF = { cls: 'RESTRICTED', template: 'intsum' as ReportOpts['template'], file_no: '____/GS(Int)/26', to_addr: 'HQ XIV Corps (GS Int)', hq: 'Headquarters\n3 Infantry Division\n(GS Branch – Int)\nPIN : 912321\nC/o 56 APO', tele: '',
  name: '', rank: '', appt: 'GSO 2 (Int)', for: 'for GOC', parts: { summary: true, table: true, cats: true, map: true, timeline: false } as Record<Parts, boolean> }
const saved = () => { try { return { ...DEF, ...JSON.parse(localStorage.rep ?? '{}') } } catch { return DEF } }

export default function Report({ lists, scope: start, ids, onClearIds }: { lists: Lists; scope?: Scope; ids?: number[]; onClearIds?: () => void }) {
  const [r, setR] = useState(saved)
  const [scope, setScope] = useState(start ? `${start.kind}:${start.id}` : '')
  const [from, setFrom] = useState(() => new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10))
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10))
  const [html, setHtml] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string>()
  useEffect(() => { if (start) setScope(`${start.kind}:${start.id}`) }, [start])
  useEffect(() => { localStorage.rep = JSON.stringify(r) }, [r])
  const set = <K extends keyof typeof DEF>(k: K, v: (typeof DEF)[K]) => setR((x: typeof DEF) => ({ ...x, [k]: v }))

  const scopes = useMemo(() => [
    ...lists.locations.map((l) => ({ value: `location:${l.id}`, label: l.name })),
    ...formationPaths(lists.formations).map((f) => ({ value: `formation:${f.id}`, label: f.label })),
    ...lists.appointments.map((a) => ({ value: `appointment:${a.id}`, label: a.name }))
  ], [lists])

  // The map extract is drawn here from the same entries the letter lists.
  const opts = async (): Promise<ReportOpts> => {
    const [k, id] = scope.split(':')
    const filter = k ? { [`${k}_id`]: Number(id) } : {}
    const es = r.parts.map ? (await window.api.search(ids?.length ? {} : { ...filter, from, to })).filter((e) => !ids?.length || ids.includes(e.id)) : []
    return {
      map_image: r.parts.map && es.length ? mapImage(lists.locations, es) : undefined,
      template: r.template, classification: r.cls, scope: scopes.find((s) => s.value === scope)?.label ?? 'All inputs', from, to,
      filter: k ? { [`${k}_id`]: Number(id) } : undefined, ids: ids?.length ? ids : undefined, file_no: r.file_no,
      header: { tele: r.tele || undefined, lines: r.hq.split('\n').filter(Boolean) }, addressees: r.to_addr.split('\n').filter(Boolean),
      parts: r.parts, signatory: { name: r.name, rank: r.rank, appt: r.appt, for: r.for || undefined }, distr: ['Int Sec (Office copy)']
    }
  }
  const gen = useRef<HTMLButtonElement>(null)
  const generate = async () => {
    const b = gen.current, w = b?.offsetWidth, slow = !matchMedia('(prefers-reduced-motion: reduce)').matches
    if (b && slow) { b.style.width = `${w}px`; requestAnimationFrame(() => { b.style.width = `${b.offsetHeight}px` }) }
    setBusy(true); setMsg(undefined); setHtml(undefined)
    // short floor so the morph and skeleton read as feedback, not a flicker
    const [h] = await Promise.all([window.api.reportHtml(await opts()), new Promise((r) => setTimeout(r, slow ? 700 : 0))])
    setHtml(h); setBusy(false)
    if (b && slow) { b.style.width = `${w}px`; setTimeout(() => { b.style.width = '' }, 460) }
  }
  useEffect(() => { generate() }, [ids])
  const out = async (kind: 'pdf' | 'xlsx') => {
    const o = await opts(), ok = kind === 'pdf' ? await window.api.savePdf(o) : await window.api.saveExcel(o)
    setMsg(undefined); if (ok) toast(`Report saved as ${kind === 'pdf' ? 'PDF' : 'Excel'}.`)
  }
  const field = (id: string, label: string, el: React.ReactNode) => <div className="field"><label htmlFor={id}>{label}</label>{el}</div>

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Report builder</h1><p className="sub">Choose the contents, then generate a formal A4 letter.</p></div></header>
      <div className="rep-grid">
        <form className="card rep-form" onSubmit={(e) => { e.preventDefault(); generate() }}>
          <div className="field"><label>Security classification</label><Seg sm value={r.cls} onChange={(v) => set('cls', v)} items={[['RESTRICTED', 'Restricted'], ['CONFIDENTIAL', 'Confidential'], ['SECRET', 'Secret']]} /></div>
          <div className="field"><label>Format</label><Seg sm value={r.template} onChange={(v) => set('template', v)} items={[['intsum', 'INTSUM'], ['consolidated', 'Consolidated']]} /></div>
          {field('rScope', 'Scope', <Select id="rScope" placeholder="All entries" value={scope} onChange={setScope} options={scopes} />)}
          <div className="f-row" style={{ gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {field('rFrom', 'From', <input id="rFrom" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />)}
            {field('rTo', 'To', <input id="rTo" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />)}
          </div>
          {field('rFile', 'File no', <input id="rFile" className="num" value={r.file_no} onChange={(e) => set('file_no', e.target.value)} />)}
          {field('rAddr', 'Addressed to', <textarea id="rAddr" rows={2} value={r.to_addr} onChange={(e) => set('to_addr', e.target.value)} />)}
          <fieldset className="field"><legend>Contents</legend><div className="checks">{PARTS.map(([k, l]) => (
            <label key={k}><input type="checkbox" checked={!!r.parts[k]} onChange={(e) => set('parts', { ...r.parts, [k]: e.target.checked })} />{l}</label>
          ))}</div></fieldset>
          <details className="more"><summary>Letterhead</summary>
            {field('rHq', 'Headquarters (one line each)', <textarea id="rHq" rows={5} value={r.hq} onChange={(e) => set('hq', e.target.value)} />)}
            {field('rTele', 'Tele', <input id="rTele" className="num" value={r.tele} onChange={(e) => set('tele', e.target.value)} />)}
          </details>
          {field('rName', 'Signatory', <input id="rName" value={r.name} placeholder="Name" onChange={(e) => set('name', e.target.value)} />)}
          <div className="f-row" style={{ gridTemplateColumns: '1fr 1.6fr', gap: 8 }}>
            {field('rRank', 'Rank', <input id="rRank" value={r.rank} placeholder="Maj" onChange={(e) => set('rank', e.target.value)} />)}
            {field('rAppt', 'Appointment', <input id="rAppt" value={r.appt} onChange={(e) => set('appt', e.target.value)} />)}
          </div>
          {!!ids?.length && <p className="tag rep-picks">{ids.length} selected {ids.length > 1 ? 'entries' : 'entry'} from search are in this report.<button type="button" className="lnk" onClick={onClearIds}>Use scope instead</button></p>}
          <div className="rep-actions">
            <button ref={gen} type="submit" className={`btn primary gen-btn ${busy ? 'busy' : ''}`} aria-busy={busy}><span className="g-lbl">Generate</span><span className="sb-spin" aria-hidden="true" /></button>
            <button type="button" className="btn" onClick={() => out('pdf')}><Ic n="download" />PDF</button>
            <button type="button" className="btn" onClick={() => out('xlsx')}><Ic n="sheet" />Excel</button>
          </div>
          {msg && <p key={msg + Date.now()} className="hint reveal" role="status">{msg}</p>}
        </form>
        <div className="preview-wrap">
          {/* Report HTML comes from main; sandboxed so it can't run anything */}
          {html ? <iframe className="a4-frame reveal" title="A4 report preview" sandbox="" srcDoc={html} /> : <div className="sk" style={{ width: '100%', maxWidth: 794, aspectRatio: '1/1.414' }} />}
        </div>
      </div>
    </div>
  )
}
