import type Database from 'better-sqlite3-multiple-ciphers'
import { listLinks, type Pair } from '../main/links.ts'
import { workbook } from '../main/xlsx.ts'
import { gradingText, today } from '../shared/validate.ts'
import { filterSql, listActions, SELECT, type Filter } from './entries.ts'
import { profile, type Kind } from './insight.ts'
import { ENTITY, entitiesOf, type Action, type EntityKind, type PEntry } from './shared.ts'

type DB = Database.Database

export const TEMPLATES = { input: 'Input summary', profile: 'Profile report', area: 'Area report', action: 'Action-taken report' } as const
export type Template = keyof typeof TEMPLATES
export type Part = 'summary' | 'people' | 'numbers' | 'places' | 'map' | 'actions' | 'timeline' | 'list'
export type ReportOpts = {
  template: Template; classification: string; scope: string; from: string; to: string
  filter?: Filter; ids?: number[]; subject?: { kind: Kind; id: number } // subject = whose profile it is
  report_no: string; unit: string[]; addressee?: string; date?: string
  parts: Partial<Record<Part, boolean>>; map_image?: string; remarks?: string; mask: boolean
  signatory: { name: string; rank: string; appt: string }
}
type Row = PEntry & { ents: ReturnType<typeof entitiesOf>; extras: [string, string][] }
export type ReportData = { opts: ReportOpts; entries: Row[]; links: Pair[]; pending: number; actions: Action[]; facts: [string, string][] }

export const WITHHELD = '[withheld]'
const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Replaces every name and alias of a protected person (victim, minor) wherever it appears in the report's text.
// `ids` = ID numbers without spaces; they are found with spaces or dashes too.
export function masker(people: { name: string; alias: string | null }[], ids: string[] = []) {
  const names = people.flatMap((p) => [p.name, ...(p.alias ?? '').split(',')]).map((s) => s.trim()).filter(Boolean).sort((a, b) => b.length - a.length)
  if (!names.length && !ids.length) return (s: string) => s
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...ids.map((n) => [...n].join('[ /-]?')), ...names.map((n) => reEsc(n).replace(/\s+/g, '\\s+'))].join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  return (s: string) => s.replace(re, WITHHELD)
}
// Applies the mask to every string inside a value, so no field of the report can be missed.
const deep = <T,>(v: T, m: (s: string) => string): T => (typeof v === 'string' ? m(v) : Array.isArray(v) ? v.map((x) => deep(x, m)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, m)])) : v) as T

export function reportData(db: DB, o: ReportOpts): ReportData {
  if (![o.from, o.to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) || !(o.template in TEMPLATES)) throw new Error('Pick a valid date range.')
  const { sql, args } = filterSql({ ...o.filter, from: o.from, to: o.to })
  const found = (o.ids?.length ? db.prepare(`${SELECT} AND e.id IN (SELECT value FROM json_each(?)) ORDER BY e.date, e.id`).all(JSON.stringify(o.ids)) : db.prepare(`${SELECT}${sql} ORDER BY e.date, e.id`).all(...args)) as PEntry[]
  const ids = found.map((e) => e.id)
  let actions = listActions(db, { entry_ids: ids, limit: 5000 })
  // Action-taken: every action in scope that was due or closed in the period, or is still open, whatever the date of its input.
  if (o.template === 'action' && !o.ids?.length) {
    const all = filterSql(o.filter ?? {}), scope = (db.prepare(`SELECT e.id FROM entry e WHERE e.deleted_at IS NULL AND e.draft = 0${all.sql}`).all(...all.args) as { id: number }[]).map((r) => r.id)
    const inside = (d: string | null) => !!d && d >= o.from && d <= o.to
    actions = listActions(db, { entry_ids: scope, limit: 5000 }).filter((a) => a.state !== 'Closed' || inside(a.closed_on) || inside(a.due))
  }
  let facts: [string, string][] = []
  if (o.template === 'profile' && o.subject) {
    const p = profile(db, o.subject.kind, o.subject.id), of = (k: EntityKind) => p.seen.filter((s) => s.kind === k).slice(0, 8).map((s) => s.name).join(', ')
    facts = ([['Alias', p.entity?.alias], ['Role', p.roles.join(', ')], ['Current status', p.entity?.status], ['Previous cases', p.entity?.previous_cases == null ? '' : String(p.entity.previous_cases)], ['First and latest entry', p.first ? `${longDate(p.first)}, ${longDate(p.last!)}` : ''],
      ['Known with', of('person')], ['Groups', of('gang')], ['Phones', of('phone')], ['Vehicles', of('vehicle')], ['Accounts', of('account')], ['ID numbers', o.mask ? '' : of('idno')], ['Notes', p.entity?.notes]] as [string, string | null | undefined][]).flatMap(([k, v]) => (v ? [[k, v] as [string, string]] : []))
  }
  const entries = found.map((e) => ({ ...e, ents: entitiesOf(e).filter((x) => !(o.mask && x.kind === 'idno')), extras: Object.entries(JSON.parse(e.extra ?? '{}') as Record<string, string>) }))
  const d: ReportData = { opts: o, entries, links: listLinks(db, { status: 'confirmed', entry_ids: ids, limit: 1000 }), pending: listLinks(db, { entry_ids: ids, limit: 100000 }).length, actions, facts }
  if (!o.mask) return d
  // The unit, addressee and signatory are the department's own words; everything from the register is masked.
  const m = masker(db.prepare('SELECT name, alias FROM entity WHERE protect = 1').all() as { name: string; alias: string | null }[], db.prepare(`SELECT key FROM entity WHERE kind = 'idno'`).pluck().all() as string[])
  return { ...deep({ ...d, opts: undefined as never }, m), opts: { ...o, scope: m(o.scope), remarks: o.remarks && m(o.remarks) } }
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longDate = (d: string) => `${d.slice(8, 10)} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const s1 = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

function tally<T>(xs: T[], f: (x: T) => (string | null | undefined)[]) {
  const m = new Map<string, T[]>()
  for (const x of xs) for (const k of new Set(f(x))) if (k) m.set(k, [...(m.get(k) ?? []), x])
  return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
}

const CSS = `
@page { size: A4; }
body { margin: 0; font: 10.5pt/1.45 'Segoe UI', Arial, sans-serif; color: #111; background: #fff; }
.a4 { width: 178mm; margin: 0 auto; padding: 12mm 0; }
.cls { text-align: center; font-weight: bold; letter-spacing: .1em; }
@media print { .cls { display: none; } .a4 { padding: 0; } }
.unit { text-align: center; font-weight: 600; margin-top: 4mm; }
.hd { display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; border-bottom: 1.5pt solid #111; padding-bottom: 2.5mm; margin-top: 5mm; }
h1 { font-size: 15pt; margin: 0; overflow-wrap: anywhere; } .hd small { font-size: 9pt; color: #444; display: block; } .hd .r { text-align: right; white-space: nowrap; }
h2 { font-size: 11.5pt; margin: 6mm 0 1.5mm; break-after: avoid; } p { margin: 0 0 1.5mm; }
table { width: 100%; border-collapse: collapse; font-size: 9pt; } th { text-align: left; color: #444; } th, td { padding: 1.2mm 1.6mm; border-bottom: .5pt solid #bbb; vertical-align: top; overflow-wrap: break-word; } td.w { overflow-wrap: anywhere; } tr { break-inside: avoid; }
td.n { white-space: nowrap; } .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 8mm; } .late { font-weight: 700; color: #a11; }
img { max-width: 100%; border: .5pt solid #999; } .sig { margin: 14mm 0 0 auto; width: 65mm; } .more { font-size: 8.5pt; color: #444; }`

// The whole report as one HTML string: no DB, no Electron, so it is easy to test.
export function reportHtml(d: ReportData): string {
  const o = d.opts, es = d.entries, P = o.parts
  let n = 1
  const h = (t: string) => `<h2>${n++}. ${esc(t)}</h2>`
  const table = (head: string[], rows: unknown[][], raw: number[] = []) => rows.length
    ? `<table><thead><tr>${head.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i === 0 || /date|due|closed|seen|entries|grade/i.test(head[i]) ? ' class="n"' : /^(input|action|outcome|what|detail|recorded|confirmed)/i.test(head[i]) ? ' class="w"' : ''}>${raw.includes(i) ? c : esc(c || '–')}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p>Nil.</p>'
  const counts = (head: string, xs: [string, Row[]][]) => table([head, 'Entries', 'Last seen'], xs.map(([k, v]) => [k, v.length, longDate(v.at(-1)!.date)]))
  const ents = (kinds: EntityKind[]) => table(['Detail', 'Type', 'Entries', 'Last seen', 'Link'], tally(es, (e) => e.ents.filter((x) => kinds.includes(x.kind)).map((x) => `${x.kind}|${x.name}`)).map(([k, v]) => {
    const [kind, name] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)], ids = new Set(v.map((e) => e.id))
    return [name, ENTITY[kind as EntityKind], v.length, longDate(v.at(-1)!.date), v.length < 2 ? '' : d.links.some((l) => ids.has(l.a.id) && ids.has(l.b.id)) ? 'Confirmed' : 'Possible']
  }))
  const state = (a: Action) => (a.state === 'Overdue' ? '<span class="late">Overdue</span>' : esc(a.state === 'Closed' ? a.result : a.state))
  const acts = (xs: Action[]) => table(['Entry', 'Action', 'Assigned to', 'Due', 'Status', 'Outcome'], xs.map((a) => [a.sno, a.task, a.team, a.due && longDate(a.due), state(a), a.outcome]), [4])
  const places = tally(es, (e) => [e.location]), cats = tally(es, (e) => [e.category]), ver = tally(es, (e) => [e.verification])
  const inline = (xs: [string, unknown[]][]) => xs.map(([k, v]) => `${esc(k)} ${v.length}`).join(', ') || 'nil'
  const late = d.actions.filter((a) => a.state === 'Overdue'), closed = d.actions.filter((a) => a.state === 'Closed')

  let b = ''
  if (P.summary) {
    b += h('Summary')
    if (o.template === 'action') b += `<p>${s1(d.actions.length, 'action')}: ${closed.length} completed, ${d.actions.length - closed.length} open, of which ${late.length} overdue. Results: ${inline(tally(closed, (a) => [a.result]))}.</p>`
    else b += `<p>${s1(es.length, 'entry matches', 'entries match')} this report. ${s1(d.links.length, 'link is', 'links are')} confirmed and ${d.pending} ${d.pending === 1 ? 'is' : 'are'} possible.${places[0] ? ` Most entries come from ${esc(places[0][0])} (${places[0][1].length}).` : ''}</p><p>By category: ${inline(cats)}. Verification: ${inline(ver)}.</p>`
    if (o.remarks?.trim()) b += `<p>${esc(o.remarks.trim())}</p>`
    if (d.facts.length) b += table(['Detail', 'Recorded'], d.facts)
  }
  if (o.template === 'input' && P.summary) b += h('By category and source') + `<div class="cols"><div>${counts('Category', cats)}</div><div>${counts('Source', tally(es, (e) => [e.source_type]))}</div></div>`
  if (P.places) b += h('Entries by place') + (o.template === 'area' ? `<div class="cols"><div>${counts('Place', places)}</div><div>${counts('Police station', tally(es, (e) => [e.station]))}</div></div>` : counts('Place', places))
  if (P.people) b += h('Persons and groups') + ents(['person', 'gang'])
  if (P.numbers) b += h('Vehicles, phones, accounts and ID numbers') + ents(['vehicle', 'phone', 'account', 'idno'])
  if (P.map && o.map_image?.startsWith('data:image/')) b += h('Map extract') + `<img src="${esc(o.map_image)}" alt="Map extract">`
  if (P.actions) b += o.template === 'action'
    ? h('Overdue') + acts(late) + h('Assigned, not yet due') + acts(d.actions.filter((a) => a.state === 'Pending')) + h('Completed') + acts(closed)
    : h('Actions taken') + acts(d.actions)
  if (P.timeline) b += h('Timeline and links') + table(['Date', 'Entry', 'What was reported', 'Confirmed links'], es.map((e) => [longDate(e.date), e.sno, e.input, d.links.filter((l) => l.a.id === e.id || l.b.id === e.id).map((l) => `${l.a.id === e.id ? l.b.sno : l.a.sno}: ${l.reasons[0]}`).join('; ')]))
  if (P.list) b += h('Full list of entries') + table(['Entry', 'Date', 'Place', 'Category', 'Input', 'Source', 'Grade', 'Status', 'FIR or GD'], es.map((e) => [e.sno, longDate(e.date), [e.location, e.station].filter(Boolean).join(', '), e.category, e.input, [e.source_type, e.source_code].filter(Boolean).join(' '), e.grading, e.verification, e.fir_no]))

  const g = o.signatory
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(TEMPLATES[o.template])}</title><style>${CSS}</style></head><body><article class="a4">
<div class="cls">${esc(o.classification)}</div>
${o.unit.length ? `<div class="unit">${o.unit.map(esc).join('<br>')}</div>` : ''}
<div class="hd"><div><h1>${esc(TEMPLATES[o.template])}: ${esc(o.scope)}</h1><small>${o.ids?.length ? `${s1(es.length, 'selected entry', 'selected entries')}` : `${o.template === 'action' ? 'Period' : 'Entries from'} ${longDate(o.from)} to ${longDate(o.to)}`}${o.addressee ? `. To: ${esc(o.addressee)}` : ''}</small></div>
<div class="r"><small>${o.report_no ? `Report no. ${esc(o.report_no)}` : ''}</small><small>Date ${longDate(o.date ?? today())}</small></div></div>
${b}
${g.name || g.rank || g.appt ? `<div class="sig">(${esc(g.name)})<br>${esc(g.rank)}<br>${esc(g.appt)}</div>` : ''}
${o.mask ? '<p class="more" style="margin-top:6mm">Names marked as victim or minor, and all ID numbers, are withheld in this report.</p>' : ''}
<div class="cls">${esc(o.classification)}</div></article></body></html>`
}

export const excelBuffer = (d: ReportData) => workbook(d.opts.classification, {
  Entries: d.entries.map((e) => ({ Entry: e.sno, 'Date received': longDate(e.date), 'Date of occurrence': e.occurred_on ? longDate(e.occurred_on) : '', Category: e.category, Input: e.input, Place: e.location, 'Police station': e.station ?? '', District: e.district ?? '',
    ...Object.fromEntries((Object.keys(ENTITY) as EntityKind[]).map((k) => [ENTITY[k], e.ents.filter((x) => x.kind === k).map((x) => x.name).join(', ')])),
    'Modus operandi': e.mo ?? '', Persons: e.persons == null ? '' : `${e.persons_approx ? '~' : ''}${e.persons}`, Source: [e.source_type, e.source_code].filter(Boolean).join(' '), Grading: e.grading ? gradingText(e.grading) : '', Verification: e.verification ?? '', Priority: e.priority ?? '',
    'FIR or GD': e.fir_no ?? '', 'Act and section': e.act_section ?? '', 'Case stage': e.case_stage ?? '', 'Seized items': e.seized ?? '', 'Shared with': e.shared_with ?? '', Details: e.extras.map(([k, v]) => `${k}: ${v}`).join('; ') })),
  Actions: d.actions.map((a) => ({ Entry: a.sno, Action: a.task, 'Assigned to': a.team ?? '', Due: a.due ? longDate(a.due) : '', Status: a.state, Result: a.result ?? '', Outcome: a.outcome ?? '', Closed: a.closed_on ? longDate(a.closed_on) : '' })),
  'Confirmed links': d.links.map((l) => ({ 'Entry (a)': l.a.sno, 'Entry (b)': l.b.sno, Reasons: l.why }))
})
