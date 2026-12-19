import type Database from 'better-sqlite3-multiple-ciphers'
import { SELECT, filterSql, type Filter } from './entries.ts'
import { formationPaths } from './insight.ts'
import { listLinks, type Pair } from './links.ts'
import { today } from '../shared/validate.ts'
import * as XLSX from 'xlsx'
import { mgrs } from '../shared/mgrs.ts'
import { gradingText } from '../shared/validate.ts'

type DB = Database.Database

export type ReportOpts = {
  template: 'intsum' | 'consolidated' | 'spotrep' | 'intrep'
  classification: string
  scope: string // shown in the subject, e.g. 'Kargil' or 'All'
  from: string; to: string
  filter?: Filter // location / formation / appointment etc.; ignored when ids are given
  ids?: number[] // entries picked in search
  date?: string // letter date, default today
  file_no: string; ref?: string
  header: { tele?: string; lines: string[] } // HQ, unit, PIN, c/o APO
  addressees: string[]
  parts?: { summary?: boolean; table?: boolean; cats?: boolean; map?: boolean; timeline?: boolean }
  map_image?: string // data: URL of the map extract
  comments?: string // operator's own summary words
  assessment?: string; recommendations?: string // operator's paras, shown when written
  msg?: { precedence: string; from: string; info?: string } // signal-message header (SPOTREP / INTREP)
  signatory: { name: string; rank: string; appt: string; for?: string }
  encls?: string[]; copy_to?: string[]; distr?: string[]
}

export type ReportEntry = {
  id: number; sno: string; date: string; location: string; formation: string; arm: string; category: string; appointments: string | null
  input: string; strength: number | null; strength_approx: number; priority: string | null; source: string | null; link: string
  grid_ref: string | null; grading: string | null; lat: number | null; lon: number | null
}
export type ReportData = { opts: ReportOpts; entries: ReportEntry[]; links: Pair[]; pending: number }

// Everything the report needs from the DB, oldest input first.
export function reportData(db: DB, opts: ReportOpts): ReportData {
  if (![opts.from, opts.to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new Error('Pick a valid date range.') // dates go into the letter as text
  const paths = formationPaths(db)
  const { sql, args } = filterSql({ ...opts.filter, from: opts.from, to: opts.to })
  const rows = (opts.ids?.length
    ? db.prepare(`${SELECT} AND e.id IN (SELECT value FROM json_each(?)) ORDER BY e.date, e.id`).all(JSON.stringify(opts.ids))
    : db.prepare(`${SELECT}${sql} ORDER BY e.date, e.id`).all(...args)) as (ReportEntry & { formation_id: number })[]
  const entries = rows.map((e) => ({ ...e, formation: paths.get(e.formation_id) ?? e.formation }))
  const ids = entries.map((e) => e.id)
  return { opts, entries, links: listLinks(db, { status: 'confirmed', entry_ids: ids, limit: 1000 }), pending: listLinks(db, { entry_ids: ids, limit: 100000 }).length }
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// 2026-12-16 → 16 Dec 2026
export const longDate = (d: string) => `${d.slice(8, 10)} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const str = (e: ReportEntry) => e.strength == null ? '–' : `${e.strength_approx ? '~' : ''}${e.strength}`

// Count by a field, biggest first.
export function tally(es: ReportEntry[], f: (e: ReportEntry) => string[]) {
  const m = new Map<string, number>()
  for (const e of es) for (const k of f(e)) m.set(k, (m.get(k) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
const appts = (e: ReportEntry) => e.appointments ? e.appointments.split(', ') : []
const gr = (e: ReportEntry) => e.grid_ref || (e.lat != null && e.lon != null ? mgrs(e.lat, e.lon) : '–')
const MONS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
// Date-time group, e.g. 181230Z DEC 26
export const dtg = (d = new Date()) => `${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}Z ${MONS[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`

const CSS = `
@page { size: A4; }
body { margin: 0; font: 12pt/1.45 'Times New Roman', Times, serif; color: #000; background: #fff; }
.a4 { width: 170mm; margin: 0 auto; padding: 12mm 0; }
.cls { text-align: center; font-weight: bold; letter-spacing: .1em; }
@media print { .cls { display: none; } .a4 { padding: 0; } }
.hd, .fileno { display: flex; justify-content: space-between; }
.hd .r { text-align: left; }
.fileno, .to, .subj { margin-top: 1.2em; }
.subj { font-weight: bold; text-decoration: underline; text-transform: uppercase; }
.para, .sp { display: grid; grid-template-columns: 2.2em 1fr; margin-top: .8em; }
.sp { margin-top: .4em; }
.quote { margin: .4em 0 0 2.2em; font-style: italic; }
table { width: 100%; border-collapse: collapse; margin-top: .5em; font-size: 10pt; }
th, td { border: 1px solid #000; padding: 2px 4px; text-align: left; vertical-align: top; }
td:nth-child(3) { white-space: nowrap; }
.mx img { max-width: 100%; border: 1px solid #000; }
.cap { font-size: 10pt; text-align: center; }
.sig { margin: 3em 0 0 auto; width: 60mm; }
.sig .s { height: 2.5em; }
.foot { margin-top: 2em; }
.foot .ln { display: grid; grid-template-columns: 5.5em 1fr; margin-top: .4em; }
.appx { break-before: page; }
.appx h2 { font-size: 12pt; text-align: center; text-decoration: underline; }
.msg { display: grid; grid-template-columns: 6.5em 1fr; gap: .15em .5em; margin-top: 1em; font-family: 'Courier New', monospace; font-size: 11pt; }
.msg b { font-weight: bold; }
.sigmsg + .sigmsg { break-before: page; }`

// Builds the whole letter as one HTML string: no DB, no Electron, so it is easy to test.
export function reportHtml(d: ReportData): string {
  const o = d.opts, es = d.entries, P = o.parts ?? {}, s0 = o.signatory
  let n = 1
  const para = (head: string, body: string) => `<div class="para"><span>${n++}.</span><div>${head ? `<b>${esc(head)}.</b> ` : ''}${body}</div></div>`
  const subs = (items: string[]) => items.map((t, i) => `<div class="sp"><span>(${String.fromCharCode(97 + i)})</span><div>${t}</div></div>`).join('')
  const list = (xs: [string, number][]) => xs.map(([k, v]) => `${esc(k)} – ${v}`).join(', ') || 'Nil'
  const cats = tally(es, (e) => [e.category]), allAppts = tally(es, appts).map(([k]) => k)
  const period = `${longDate(o.from)} to ${longDate(o.to)}`
  const row = (e: ReportEntry, i: number) => `<tr><td>${i + 1}.</td><td>${esc(e.sno)}</td><td>${esc(longDate(e.date))}</td><td>${esc(e.location)}</td><td>${esc(e.category)}</td><td>${esc(e.input)}</td><td>${str(e)}</td></tr>`
  const table = (xs: ReportEntry[]) => `<table><thead><tr><th>Ser</th><th>S No</th><th>Date</th><th>Location</th><th>Category</th><th>Input</th><th>Str</th></tr></thead><tbody>${xs.map(row).join('')}</tbody></table>`
  const linkLines = d.links.map((l) => `${esc(l.a.sno)} and ${esc(l.b.sno)} : ${esc(l.why)}.`)
  const appxA = P.table && es.length > (o.template === 'consolidated' ? 10 : 0)
  // INTSUM puts the map on its own page as Appx B; consolidated has it inline in the body.
  const map = P.map && o.map_image?.startsWith('data:image/') ? o.map_image : undefined, appxB = !!map && o.template === 'intsum'
  const encls = [...(appxA ? ['Appx A (List of inputs)'] : []), ...(appxB ? [`Appx ${appxA ? 'B' : 'A'} (Map extract)`] : []), ...(o.encls ?? [])]

  let body = ''
  if (o.template === 'intsum') {
    body += para('Period Covered', `${period}.`)
    body += para('General', `A total of ${es.length} inputs were recorded during the period. Distribution by category : ${list(cats)}.`)
    body += para('Activity by Location', es.length ? 'Salient aspects are as under :-' + subs(tally(es, (e) => [e.location]).slice(0, 8).map(([loc, c]) => {
      const last = es.filter((e) => e.location === loc).at(-1)!
      return `<b>${esc(loc)}</b> – ${c} input${c > 1 ? 's' : ''}; latest ${esc(longDate(last.date))} (${esc(last.sno)}) : “${esc(last.input)}”`
    })) : 'Nil.')
    body += para('Formations', es.length ? subs(tally(es, (e) => [e.formation]).slice(0, 8).map(([f, c]) => `${esc(f)} – ${c}.`)) : 'Nil.')
    body += para('Appointments Identified', `${esc(allAppts.join(', ') || 'Nil')}.`)
    body += para('Linked Inputs', linkLines.length ? subs(linkLines) : `Nil. ${d.pending} possible links await confirmation.`)
    const hi = es.filter((e) => e.priority === 'High')
    body += para('High Priority Inputs', hi.length ? subs(hi.map((e) => `${esc(e.sno)} of ${esc(longDate(e.date))}, ${esc(e.location)} : “${esc(e.input)}”`)) : 'Nil.')
    if (o.comments?.trim()) body += para('Comments', esc(o.comments.trim()))
    if (o.assessment?.trim()) body += para('Assessment', esc(o.assessment.trim()))
    if (o.recommendations?.trim()) body += para('Recommendations', esc(o.recommendations.trim()))
    if (appxA) body += para('', 'List of inputs is att as Appx A.')
    if (appxB) body += para('', `Map extract showing location of inputs is att as Appx ${appxA ? 'B' : 'A'}.`)
  } else {
    if (o.ref) body += para('', `Ref ${esc(o.ref)}.`)
    if (P.summary) {
      const q = es.find((e) => e.priority === 'High') ?? es.at(-1)
      body += para('', `A total of ${es.length} inputs pertaining to ${esc(o.scope)} were recorded in the input register during the period ${period}. Salient aspects are as under :-` + subs([
        cats[0] ? `${esc(cats[0][0])} inputs form the largest share (${cats[0][1]} of ${es.length}).` : 'No inputs recorded.',
        `Appointments identified include ${esc(allAppts.slice(0, 4).join(', ') || 'nil')}.`,
        `${d.links.length} pair${d.links.length === 1 ? ' of inputs has' : 's of inputs have'} been linked; ${d.pending} possible links await confirmation.`,
        ...(q ? [`Input ${esc(q.sno)} of ${esc(longDate(q.date))} reads :-<p class="quote">“${esc(q.input)}”</p>`] : [])
      ]))
    }
    if (P.table) body += para('', `Details of inputs are as under :-${table(es.slice(0, 10))}${es.length > 10 ? `<i>(${es.length - 10} further inputs att as Appx A.)</i>` : ''}`)
    if (P.cats) body += para('', `Distribution by category : ${list(cats)}.`)
    if (P.map && o.map_image?.startsWith('data:image/')) body += para('', `Map extract showing location of inputs is placed below.<div class="mx"><img src="${esc(o.map_image)}" alt="Map extract"></div><div class="cap">Map extract (not to scale)</div>`)
    if (P.timeline) {
      const sig = (es.some((e) => e.priority === 'High') ? es.filter((e) => e.priority === 'High') : es).slice(-6)
      body += para('', `Sequence of significant inputs :-${subs(sig.map((e) => `${esc(longDate(e.date))} – ${esc(e.sno)} : ${esc(e.input)}`))}`)
    }
    if (o.comments?.trim()) body += para('', esc(o.comments.trim()))
    if (o.assessment?.trim()) body += para('Assessment', esc(o.assessment.trim()))
    if (o.recommendations?.trim()) body += para('Recommendations', esc(o.recommendations.trim()))
    body += para('', 'Further inputs will be fwd on receipt.')
  }

  // SPOTREP / INTREP: signal-message header, then numbered paras (one SPOTREP per input).
  if (o.template === 'spotrep' || o.template === 'intrep') {
    n = 1 // the letter body above already used the counter
    const m = o.msg ?? { precedence: 'IMMEDIATE', from: o.header.lines.slice(0, 2).join(' ') }
    const head = (subj: string) => `<div class="msg"><b>PRECEDENCE</b><span>${esc(m.precedence)}</span><b>DTG</b><span>${esc(dtg())}</span><b>FROM</b><span>${esc(m.from)}</span><b>TO</b><span>${o.addressees.map(esc).join('<br>')}</span>${m.info ? `<b>INFO</b><span>${esc(m.info)}</span>` : ''}<b>SUBJ</b><span>${esc(subj.toUpperCase())}</span></div>`
    const own = (t?: string) => (t?.trim() ? esc(t.trim()) : 'Nil.')
    const logged = `${esc(s0.rank)} ${esc(s0.name)}, ${esc(s0.appt)}`
    let msgs = ''
    if (o.template === 'spotrep') msgs = (es.length ? es : []).map((e) => { n = 1; return `<section class="sigmsg">${head(`SPOTREP : ${e.location} : ${e.category}`)}
      ${para('Formation and Reporting Unit', `${esc(e.formation)}; ${esc(e.arm)}.`)}
      ${para('Reported by and Category', `${esc(e.appointments || 'Not identified')}; ${esc(e.category)}${e.source ? `; source ${esc(e.source)}` : ''}.`)}
      ${para('Location', `${esc(e.location)}. GR ${esc(gr(e))}${e.lat != null ? ` (${e.lat.toFixed(4)}° N, ${e.lon!.toFixed(4)}° E)` : ''}.`)}
      ${para('Activity', `${esc(e.input)}${e.strength != null ? ` Strength ${str(e)}.` : ''} Seen ${esc(longDate(e.date))}.`)}
      ${para('Source Grading', e.grading ? esc(gradingText(e.grading)) + '.' : 'Not graded.')}
      ${para('Assessment and Action Taken', own(o.assessment))}
      ${para('Registry Reference', `${esc(e.sno)}. Logged by ${logged}.`)}</section>` }).join('') || `<section class="sigmsg">${head('SPOTREP')}${para('', 'Nil inputs in scope.')}</section>`
    else msgs = `<section class="sigmsg">${head(`INTREP : ${o.scope} : ${period}`)}
      ${para('Period', `${period}.`)}
      ${para('Summary', `${es.length} inputs : ${list(cats)}.${o.comments?.trim() ? ' ' + esc(o.comments.trim()) : ''}`)}
      ${para('Inputs', es.length ? `<table><thead><tr><th>S No</th><th>Date</th><th>Location / GR</th><th>Category</th><th>Input</th><th>Grading</th></tr></thead><tbody>${es.map((e) => `<tr><td>${esc(e.sno)}</td><td>${esc(longDate(e.date))}</td><td>${esc(e.location)}<br>${esc(gr(e))}</td><td>${esc(e.category)}</td><td>${esc(e.input)}</td><td>${esc(e.grading ?? '–')}</td></tr>`).join('')}</tbody></table>` : 'Nil.')}
      ${para('Linked Inputs', linkLines.length ? subs(linkLines) : 'Nil.')}
      ${para('Assessment', own(o.assessment))}
      ${para('Recommendations', own(o.recommendations))}
      ${para('Logged by', logged + '.')}</section>`
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(o.template.toUpperCase())}</title><style>${CSS}</style></head><body><article class="a4">
<div class="cls">${esc(o.classification)}</div>${msgs}
${map ? `<section class="appx"><h2>Map extract</h2><div class="mx"><img src="${esc(map)}" alt="Map extract"></div><div class="cap">Map extract (not to scale)</div></section>` : ''}
<div class="cls">${esc(o.classification)}</div></article></body></html>`
  }

  const subject = o.template === 'intsum' ? `Intelligence summary : ${o.scope} (${period})` : `Consolidated input report : ${o.scope} (${period})`
  const s = o.signatory
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(subject)}</title><style>${CSS}</style></head><body><article class="a4">
<div class="cls">${esc(o.classification)}</div>
<div class="hd"><div>${o.header.tele ? `Tele : ${esc(o.header.tele)}` : ''}</div><div class="r">${o.header.lines.map(esc).join('<br>')}</div></div>
<div class="fileno"><span>No. ${esc(o.file_no)}</span><span>${esc(longDate(o.date ?? today()))}</span></div>
<div class="to">${o.addressees.map(esc).join('<br>')}</div>
<div class="subj">${esc(subject)}</div>
${body}
<div class="sig"><div class="s"></div>(${esc(s.name)})<br>${esc(s.rank)}<br>${esc(s.appt)}${s.for ? `<br>${esc(s.for)}` : ''}</div>
<div class="foot">
<div class="ln"><span>Encls :</span><span>${encls.map(esc).join('<br>') || 'Nil'}</span></div>
${o.copy_to?.length ? `<div class="ln"><span>Copy to :</span><span>${o.copy_to.map(esc).join('<br>')}</span></div>` : ''}
${o.distr?.length ? `<div class="ln"><span>Distr :</span><span>${o.distr.map(esc).join('<br>')}</span></div>` : ''}
</div>
${appxA ? `<section class="appx"><h2>Appx A : List of inputs</h2>${table(es)}</section>` : ''}
${appxB ? `<section class="appx"><h2>Appx ${appxA ? 'B' : 'A'} : Map extract</h2><div class="mx"><img src="${esc(map)}" alt="Map extract"></div><div class="cap">Map extract (not to scale)</div></section>` : ''}
<div class="cls">${esc(o.classification)}</div>
</article></body></html>`
}

// printToPDF header/footer: classification on every page (templates need their own font size), page n of N below.
export function pdfOptions(classification: string) {
  const mark = `<div style="width:100%;text-align:center;font:bold 10pt 'Times New Roman',serif;letter-spacing:.1em">${esc(classification)}</div>`
  return {
    pageSize: 'A4' as const, printBackground: true, displayHeaderFooter: true,
    margins: { top: 0.9, bottom: 0.9, left: 0.8, right: 0.8 }, // inches
    headerTemplate: mark,
    footerTemplate: `<div style="width:100%">${mark}<div style="text-align:center;font:9pt 'Times New Roman',serif">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div></div>`
  }
}

// The report's tables as plain rows, one sheet each (same data as the letter).
export function reportTables(d: ReportData) {
  const es = d.entries
  return {
    Inputs: es.map((e, i) => ({ Ser: i + 1, 'S No': e.sno, Date: longDate(e.date), Location: e.location, Formation: e.formation, Arms: e.arm, Category: e.category,
      Appointments: e.appointments ?? '', Input: e.input, Strength: str(e), Priority: e.priority ?? '', Source: e.source ?? '' })),
    'By category': tally(es, (e) => [e.category]).map(([Category, Entries]) => ({ Category, Entries })),
    'By location': tally(es, (e) => [e.location]).map(([Location, Entries]) => ({ Location, Entries })),
    'Linked inputs': d.links.map((l) => ({ 'S No (a)': l.a.sno, 'S No (b)': l.b.sno, Reasons: l.why, Decided: l.decided_at ?? '' }))
  }
}

// .xlsx bytes; the first row of a sheet holds the classification.
export function excelBuffer(d: ReportData): Buffer {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(reportTables(d))) {
    const ws = XLSX.utils.aoa_to_sheet([[d.opts.classification]])
    XLSX.utils.sheet_add_json(ws, rows as object[], { origin: 'A2' })
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
}
