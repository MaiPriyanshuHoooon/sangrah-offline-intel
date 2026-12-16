# P6-01 — Report builder + A4 preview (service writing format)

**What:** `api.reportHtml(opts)` returns the whole A4 letter as one HTML string (INTSUM-style or consolidated). The renderer shows it as the preview, and P6-02 prints the same string to PDF.

## Algorithm
1. `reportData(db, opts)`: entries in scope, oldest first. Either `opts.ids` (picked in search), or `filterSql({ ...opts.filter, from, to })` with no 500 limit. Formations become full paths. Also returns the confirmed pairs among them and the count of possible ones.
2. `reportHtml(data)` is pure (no DB, no Electron). Layout follows SRS §4: classification centred top and bottom; Tele (left) and HQ / unit / PIN / c/o APO (right); `No. <file no>` (left) and date `16 Dec 2026` (right); addressees; subject in capitals, underlined; numbered paras `1.` with sub-paras `(a)`; signature block on the right `(Name)`, rank, appointment, optional 'for GOC'; Encls / Copy to / Distr.
3. INTSUM template, fixed paras: Period Covered, General (total + category split), Activity by Location (top 8, latest input of each), Formations, Appointments Identified, Linked Inputs (confirmed pairs with their reasons, else Nil + pending count), High Priority Inputs, optional Comments (the operator's own words; the app writes no assessment).
4. Consolidated template, paras by `parts`, like the mockup: Ref, summary (a)–(d) with a quoted input, entries table (first 10 in the body), category split, map extract (a `data:image/` URL from the renderer, since the map is phase 4), sequence of significant inputs, 'Further inputs will be fwd on receipt.'
5. Appx A: with the table on, the full list goes on its own page (`break-before: page`) and 'Appx A (List of inputs)' is added to Encls.
6. Classification: shown top and bottom in the preview, hidden in `@media print`. The PDF prints it in the page header and footer instead, so it appears on every page without doubling on page 1.
7. Every value goes through `esc()`. The print CSS uses plain black on white and Times; it is a document, not app UI, so it doesn't use `theme.css`.

## Files changed
| File | Change |
|---|---|
| `src/main/reports.ts` | new: ReportOpts, reportData, longDate, tally, reportHtml |
| `src/main/index.ts` | reports:html |
| `src/preload/index.ts` | reportHtml, ReportOpts |
| `tests/foundation.test.ts` | report test |

## Key function
```ts
export function reportHtml(d: ReportData): string {
  const o = d.opts, es = d.entries, P = o.parts ?? {}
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
  const encls = [...(appxA ? ['Appx A (List of inputs)'] : []), ...(P.map && o.map_image ? ['Appx B (Map extract)'] : []), ...(o.encls ?? [])]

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
    if (appxA) body += para('', 'List of inputs is att as Appx A.')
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
    body += para('', 'Further inputs will be fwd on receipt.')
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
<div class="cls">${esc(o.classification)}</div>
</article></body></html>`
}
```
`src/main/reports.ts:85`

## How to debug
- Write `reportHtml(...)` to a file and open it in Chrome: print preview shows the A4 pages.
- A para is missing in the consolidated report? Check `opts.parts`: each para has its own flag.
- Check: `tests/foundation.test.ts` › report (both templates, para numbering, signature, escaping, reportData scope).
