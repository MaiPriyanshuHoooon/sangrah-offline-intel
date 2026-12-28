import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDb } from '../src/main/db.ts'
import { listLinks, setLinkStatus } from '../src/main/links.ts'
import { MIGRATIONS } from '../src/police/schema.ts'
import { keyOf, validate, entitiesOf, type PDraft } from '../src/police/shared.ts'
import { createEntry, updateEntry, searchEntries, getEntry, listEntities, listActions, closeAction, updateEntity } from '../src/police/entries.ts'
import { linkEntry } from '../src/police/links.ts'
import { dashboard, profile, timeline } from '../src/police/insight.ts'
import { importLimits } from '../src/police/stations.ts'
import { addDemo } from '../src/police/demo.ts'

const fresh = () => openDb(join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), 'ab'.repeat(32), MIGRATIONS)
const base: PDraft = { date: '2026-12-04', category_id: 2, location_id: 1, input: 'Van seen near the stand' }

test('police entry: number formats, codes only, extra fields, drafts, actions', () => {
  assert.deepEqual(['+91 98765 43210', '098765-43210', '98xxxxxx10', '12345', '490154203237518'].map((v) => keyOf('phone', v)), ['9876543210', '9876543210', '98XXXXXX10', '', '490154203237518'])
  assert.deepEqual(['pb 01-ab 1234', '22 BH 1234 AA', 'van'].map((v) => keyOf('vehicle', v)), ['PB01AB1234', '22BH1234AA', ''])
  assert.deepEqual(['Name.K@bank', '1234567890', '12'].map((v) => keyOf('account', v)), ['name.k@bank', '1234567890', ''])
  assert.ok(validate({ ...base, source_code: 'Ramesh' }).source_code && !validate({ ...base, source_code: 's-014' }).source_code)
  assert.ok(validate({ ...base, entities: [{ kind: 'phone', name: '123' }] }).entities && validate({ ...base, action: { task: '', due: '2026-12-18' } }).action)

  const db = fresh()
  const r = createEntry(db, { ...base, grading: 'B2', persons: 7, shared_with: 'Excise dept', extra: { substance: 'Ganja', leader: 'not a narcotics field' }, entities: [{ kind: 'phone', name: '+91 98765 43210' }, { kind: 'person', name: 'Person  K', role: 'Victim' }], action: { task: 'Trace', due: '2026-12-05' } })
  assert.ok(r.ok && r.sno === 'NAR-0001')
  const e = getEntry(db, 1)
  assert.deepEqual([e.extra, entitiesOf(e).map((x) => [x.name, x.protect])], ['{"substance":"Ganja"}', [['9876543210', 0], ['Person K', 1]]])
  assert.ok(!createEntry(db, base).ok) // very similar input: warned
  // search: part of a number, the extra details, a name
  for (const f of ['98765 4', '4321', 'ganja', 'son k', 'victim', 'b2', '7', 'excise', 'person k, narcotics']) assert.equal(searchEntries(db, { text: f }).length, 1, f)
  assert.equal(searchEntries(db, { text: 'person k, organised' }).length, 0) // every term has to match

  // a draft may be incomplete, stays out of the register, and becomes a normal entry when saved in full
  const d = createEntry(db, { date: '2026-12-06', input: '', draft: true } as PDraft)
  assert.ok(d.ok && searchEntries(db).length === 1 && searchEntries(db, { drafts: true }).length === 1 && !linkEntry(db, d.id).length)
  assert.ok(!updateEntry(db, 2, { ...base, input: '' }).ok && updateEntry(db, 2, { ...base, date: '2026-12-10' }).ok)
  updateEntry(db, 2, { ...base, date: '2026-12-10', draft: true }, true)
  assert.equal(searchEntries(db).length, 2) // can't go back to a draft
  // numbers: each category counts on its own, a draft gets its real one on saving, and changing the category later keeps it
  assert.deepEqual([d.ok && d.sno, getEntry(db, 2).sno], ['DRA-0001', 'NAR-0002'])
  const law = createEntry(db, { ...base, category_id: 4 }, true); updateEntry(db, 3, { ...base, category_id: 1 }, true)
  assert.deepEqual([law.ok && law.sno, getEntry(db, 3).sno, searchEntries(db, { text: 'law0001' }).length], ['LAW-0001', 'LAW-0001', 1])
  updateEntry(db, 1, { ...base, entities: [] }, true)
  assert.deepEqual([listEntities(db, 'phone').length, listEntities(db, 'person').length], [0, 0]) // unused names don't linger

  const [a] = listActions(db, {}, '2026-12-08')
  assert.deepEqual([a.state, a.sno], ['Overdue', 'NAR-0001'])
  closeAction(db, a.id, 'Seizure', '2 kg')
  assert.equal(listActions(db, { state: 'open' }).length, 0)
  assert.throws(() => closeAction(db, a.id, 'Bribe'))
})

test('police links: one shared detail is enough on any date, weak ones need two', () => {
  const db = fresh()
  const save = (d: Partial<PDraft>) => { const r = createEntry(db, { ...base, ...d }, true); return r.ok ? r.id : 0 }
  const a = save({ date: '2025-01-01', entities: [{ kind: 'vehicle', name: 'PB01AB1234' }, { kind: 'person', name: 'Person A', alias: 'B' }] })
  const b = save({ location_id: 200, input: 'Something else', entities: [{ kind: 'vehicle', name: 'pb01 ab1234' }] })
  const c = save({ location_id: 300, input: 'Courier names a contact', entities: [{ kind: 'person', name: 'B' }] })
  const d = save({ date: '2026-12-05', location_id: 200, input: 'Quiet day' }) // same place as b only
  assert.deepEqual(linkEntry(db, a).map((l) => [l.id, l.rules, l.reasons[0]]), [[b, ['vehicle'], 'same vehicle (PB01AB1234)'], [c, ['person'], 'shared name or alias “b” (Person A – B)']])
  assert.equal(linkEntry(db, d).length, 0)
  setLinkStatus(db, a, b, 'confirmed'); linkEntry(db, b)
  assert.deepEqual(listLinks(db, { status: 'confirmed' }).map((l) => l.why.split(' · ')[0]), ['same vehicle (PB01AB1234)'])
})

test('police dashboard, profiles and sample data', () => {
  const db = fresh(), n = addDemo(db), dash = dashboard(db)
  assert.ok(n === 15 && dash.stats.total === 15 && dash.stats.links > 0 && dash.actions.overdue > 0)
  assert.equal(dash.by_verification.reduce((s, r) => s + r.n, 0), dash.stats.month)
  assert.ok(dash.rising.some((r) => r.name === 'Person A' && r.week === 2 && r.avg === 0.25 && r.pct === 700) && !dash.rising.some((r) => r.name === 'River Ghat')) // once a week isn't rising
  assert.deepEqual(dash.across.map((x) => [x.name, x.stations]).sort(), [['98XXXXXX10', 2], ['Group 1', 2]])
  const id = listEntities(db, 'person', 'person a')[0].id, p = profile(db, 'person', id)
  assert.deepEqual([p.total, p.entity?.status, p.roles, p.seen.some((s) => s.kind === 'vehicle')], [3, 'On bail', ['Courier'], true])
  updateEntity(db, id, { alias: 'B, Bee', protect: true })
  assert.deepEqual([searchEntries(db, { text: 'bee' }).length, timeline(db, { entity_id: id }).length], [3, 3])
  const x = db.prepare(`SELECT id FROM station WHERE name = 'District X'`).get() as { id: number }
  assert.equal(profile(db, 'station', x.id).total, 15) // a district covers its stations
  // station limits: known name updated, new one added under its district, shapeless one skipped
  const ring = [[76, 30], [77, 30], [77, 31], [76, 30]], f = (properties: object, geometry: object | null) => ({ type: 'Feature', properties, geometry })
  const r = importLimits(db, JSON.stringify({ features: [f({ PS_NAME: 'ps town a' }, { type: 'Polygon', coordinates: [ring] }), f({ name: 'PS New', District: 'District Y' }, { type: 'MultiPolygon', coordinates: [[ring]] }), f({ name: 'PS None' }, null)] }))
  assert.deepEqual(r, { set: 2, added: 1, skipped: 1 })
  assert.equal((db.prepare(`SELECT p.name FROM station s JOIN station p ON p.id = s.parent_id WHERE s.name = 'PS New'`).get() as { name: string }).name, 'District Y')
  assert.throws(() => importLimits(db, 'not json'), /GeoJSON/)
})

test('police reports: four templates, names of victims withheld everywhere', async () => {
  const { reportData, reportHtml, excelBuffer, masker, WITHHELD } = await import('../src/police/reports.ts')
  const { default: XLSX } = await import('xlsx')
  const db = fresh(); addDemo(db)
  const e = db.prepare(`SELECT id FROM entry WHERE input LIKE 'Shopkeeper%'`).get() as { id: number }
  db.prepare('UPDATE entry SET input = ?, remarks = ? WHERE id = ?').run('Call received by shopkeeper k <at his shop>', 'Shopkeeper K is afraid', e.id)
  db.prepare(`INSERT INTO action (entry_id, task) VALUES (?, 'Protect Shopkeeper K')`).run(e.id)
  const all = { summary: true, people: true, numbers: true, places: true, actions: true, timeline: true, list: true }
  const o = { classification: 'RESTRICTED', scope: 'Shopkeeper K', from: '2020-01-01', to: '2099-01-01', report_no: 'SGR/RPT/1', unit: ['District X Police'], parts: all, mask: true, signatory: { name: '', rank: '', appt: '' } }
  for (const template of ['input', 'profile', 'area', 'action'] as const) {
    const d = reportData(db, { ...o, template }), html = reportHtml(d)
    assert.ok(!/shopkeeper\s+k/i.test(html) && html.includes(WITHHELD) && !html.includes('<at his'), template)
    const wb = XLSX.read(excelBuffer(d)); assert.ok(!/shopkeeper\s+k/i.test(JSON.stringify(wb.Sheets)), template)
  }
  assert.ok(/Shopkeeper K/.test(reportHtml(reportData(db, { ...o, template: 'input', mask: false }))))
  assert.equal(masker([{ name: 'Asha', alias: 'A' }])('Asha met Person B at A Block, Ashanti'), `${WITHHELD} met Person B at ${WITHHELD} Block, Ashanti`)
  const act = reportHtml(reportData(db, { ...o, template: 'action', from: '2099-01-01' }))
  assert.ok(act.includes('Overdue') && !act.includes('Seizure')) // open actions always show, closed ones only in their period
})

test('police files: read, search inside, suggest details, confirm or ignore', async () => {
  const { docxText, nextWaiting, saveText, skipFound, listFiles } = await import('../src/main/attachments.ts')
  const { addFound, findIn } = await import('../src/police/found.ts')
  const { detailsIn, namesIn, numbersIn } = await import('../src/main/details.ts')
  const { default: XLSX } = await import('xlsx')
  const zip = XLSX.CFB.utils.cfb_new(); XLSX.CFB.utils.cfb_add(zip, '/word/document.xml', Buffer.from('<w:p><w:r><w:t>Van &amp; driver</w:t></w:r><w:r><w:delText>gone</w:delText></w:r></w:p><w:p><w:r><w:t>नाम</w:t></w:r></w:p>'))
  assert.equal(docxText(XLSX.CFB.write(zip, { type: 'buffer', fileType: 'zip' } as never) as unknown as Buffer), 'Van & driver\nनाम')
  // spaces, a number cut by a line end, two numbers on two lines; dates and emails are not vehicles or accounts
  assert.deepEqual(numbersIn('Call 98765 43210 or 98123\n45678.\n9000000001\n9000000002 van PB 01 AB 1234 ON 27 DEC 2026, kk@bank, a@b.com, AS 27 DEC 2026').map((n) => n.key).sort(),
    ['9000000001', '9000000002', '9812345678', '9876543210', 'PB01AB1234', 'kk@bank'])

  assert.deepEqual(numbersIn('A/c No. 123456789012, ref 123456789013. Alc No. 12345671001').map((n) => n.key), ['123456789012', '12345671001'])
  assert.deepEqual(namesIn('Name: Ravi Sample S/o Mohan Sample Age: 30\nShri DEV TEST was present. The driver: left\nname of the place'), ['Ravi Sample', 'Mohan Sample', 'DEV TEST'])
  // 2341 2341 2346 has a right check digit, 2341 2341 2345 has not; a bare letter + 7 digits is not a passport
  assert.deepEqual(detailsIn('IDs 2341 2341 2346 and 2341 2341 2345, PAN ABCPS1234K, Passport No: K1234567, code K7654321, a@b.com, R/o House 1, Town A\nRs. 50,000, FIR No. 12/2026, 43S ET 12345 67890, card 4111 1111 1111 1111').map((x) => `${x.label}=${x.value}`),
    ['Aadhaar=2341 2341 2346', 'PAN=ABCPS1234K', 'Passport=K1234567', 'Bank card=4111 1111 1111 1111', 'Email=a@b.com', 'Address=House 1, Town A', 'FIR=12/2026', 'Grid reference=43S ET 12345 67890', 'Amount=Rs. 50,000'])

  const db = fresh()
  createEntry(db, { ...base, entities: [{ kind: 'person', name: 'Person K' }, { kind: 'phone', name: '9876543210' }] })
  createEntry(db, { ...base, date: '2026-12-20', input: 'Memo received' })
  db.prepare(`INSERT INTO attachment (entry_id, name) VALUES (2, 'memo.pdf')`).run()
  assert.deepEqual([nextWaiting(db, [])?.id, nextWaiting(db, [1])], [1, undefined]) // not handed out twice
  nextWaiting(db, []); nextWaiting(db, []); assert.equal(nextWaiting(db, []), undefined); assert.equal(listFiles(db, 2)[0].state, 'failed') // gives up after 3 tries
  const text = 'Statement of PERSON  K about ganja, phone 98765 43210, van PB01AB1234'
  saveText(db, 1, text, numbersIn(text).map((n) => n.key).join(' '))
  for (const q of ['ganja', '9876543210, memo']) assert.deepEqual(searchEntries(db, { text: q }).map((e) => e.id), [2], q)
  assert.match(searchEntries(db, { text: 'ganja' })[0].file_hit!, /^memo\.pdf: .*ganja/)
  assert.deepEqual(findIn(db, 1).map((x) => [x.name, x.also]), [['9876543210', ['NAR-0001']], ['PB01AB1234', []], ['Person K', ['NAR-0001']]])
  assert.equal(addFound(db, 1, 'phone', '9876543210'), 1) // now linked with entry 1
  skipFound(db, 1, 'vehicle', 'PB01AB1234')
  assert.deepEqual(findIn(db, 1).map((x) => x.name), ['Person K'])
  assert.throws(() => addFound(db, 1, 'phone', '12'))
  db.prepare(`INSERT INTO attachment (entry_id, name) VALUES (2, 'a.pdf'), (2, 'b.pdf')`).run()
  assert.equal(nextWaiting(db, [], 3)?.id, 3) // the opened file goes first
})

test('police ID numbers: one spelling, linked, offered from a file, hidden in masked reports, old registers upgraded', async () => {
  const { reportData, reportHtml, excelBuffer } = await import('../src/police/reports.ts')
  const { saveText } = await import('../src/main/attachments.ts'), { addFound, detailsIn, findIn } = await import('../src/police/found.ts')
  assert.deepEqual(['Aadhaar 2341 2341 2346', '234123412346', 'aadhaar 2341', 'PAN: abcps1234k', 'DL-01 2019 0001234', 'Aadhaar XXXX XXXX 2346', 'none'].map((v) => keyOf('idno', v)), ['234123412346', '234123412346', '', 'ABCPS1234K', 'DL0120190001234', '', ''])

  // a register from before this kind existed keeps its details and links
  const file = join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), key = 'ab'.repeat(32), old = openDb(file, key, MIGRATIONS.slice(0, 3))
  createEntry(old, { ...base, entities: [{ kind: 'phone', name: '9876543210', role: 'Suspect' }] }); old.close()
  const db = openDb(file, key, MIGRATIONS)
  assert.deepEqual(entitiesOf(getEntry(db, 1)!).map((x) => [x.name, x.role]), [['9876543210', 'Suspect']])
  assert.deepEqual(db.pragma('foreign_key_check'), [])

  updateEntry(db, 1, { ...base, entities: [{ kind: 'idno', name: 'Aadhaar 2341 2341 2346' }] })
  createEntry(db, { ...base, input: 'Holder of 2341 2341 2346 seen', location_id: 2, date: '2026-06-01' })
  db.prepare(`INSERT INTO attachment (entry_id, name) VALUES (2, 'id.pdf')`).run()
  const text = 'Aadhaar No: 2341 2341 2346, Aadhaar XXXX XXXX 9999, Rs. 500'
  saveText(db, 1, text, '')
  assert.deepEqual(findIn(db, 1).map((x) => [x.kind, x.name, x.also]), [['idno', 'Aadhaar 2341 2341 2346', ['NAR-0001']]])
  assert.deepEqual(detailsIn(text).map((x) => x.value), ['XXXX XXXX 9999', 'Rs. 500'])
  assert.equal(addFound(db, 1, 'idno', '234123412346'), 1)
  assert.deepEqual(searchEntries(db, { text: '234123412346' }).map((e) => e.id).sort(), [1, 2])
  setLinkStatus(db, 1, 2, 'confirmed')
  const parts = { summary: true, places: true, people: true, numbers: true, actions: true, timeline: true, list: true, map: false }
  const html = (mask: boolean) => reportHtml(reportData(db, { template: 'input', classification: 'RESTRICTED', scope: 'All', from: '2020-01-01', to: '2099-01-01', unit: [], parts, mask, signatory: { name: '', rank: '', appt: '' } } as never))
  assert.match(html(false), /2341 2341 2346/); assert.doesNotMatch(html(true), /2341 ?2341 ?2346/)
})
