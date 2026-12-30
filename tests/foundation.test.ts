import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mgrs } from '../src/shared/mgrs.ts'
import { setPassword, verifyPassword, makeRecovery, recover, hasRecovery, changePassword, waitMs } from '../src/main/auth.ts'
import { openDb, audit, listAudit } from '../src/main/db.ts'
import { MIGRATIONS } from '../src/army/schema.ts'
import { strongPassword } from '../src/shared/validate.ts'

test('password, encrypted DB and append-only audit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sangrah-'))
  const authFile = join(dir, 'auth.json'), dbFile = join(dir, 'x.db')

  assert.deepEqual(['correct horse', 'Correct h0rse!', 'Sh0rt!'].map(strongPassword), [false, true, false])
  assert.equal(mgrs(48.8584, 2.2945, 5), '31U DQ 48252 11954') // Eiffel Tower, 1 m digits
  const key = setPassword(authFile, 'correct horse')
  assert.equal(verifyPassword(authFile, 'correct horse'), key)
  assert.equal(verifyPassword(authFile, 'wrong pass!'), null)
  // forgot password: recovery key resets it, the DB key stays the same
  assert.equal(recover(authFile, 'AAAA', 'New pass 1!'), null)
  const code = makeRecovery(authFile, key)
  assert.ok(hasRecovery(authFile) && /^([2-9A-HJ-NP-Z]{4}-){5}[2-9A-HJ-NP-Z]{4}$/.test(code))
  assert.equal(recover(authFile, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ', 'New pass 1!'), null)
  assert.equal(recover(authFile, code.toLowerCase().replace(/-/g, ' '), 'New pass 1!'), key)
  assert.deepEqual([verifyPassword(authFile, 'correct horse'), verifyPassword(authFile, 'New pass 1!')], [null, key])
  // change password: needs the current one, keeps the DB key
  assert.deepEqual([changePassword(authFile, 'wrong', 'Other pw 2!'), changePassword(authFile, 'New pass 1!', 'Other pw 2!'), verifyPassword(authFile, 'Other pw 2!')], [false, true, key])

  // brute force: after 5 misses even the right password waits; the wait survives a restart (kept in the file)
  for (let i = 0; i < 5; i++) verifyPassword(authFile, 'guess ' + i)
  assert.ok(waitMs(authFile) > 0)
  assert.equal(verifyPassword(authFile, 'Other pw 2!'), null)
  assert.equal(verifyPassword(authFile, 'Other pw 2!', Date.now() + 60_000), key)
  assert.equal(waitMs(authFile), 0)

  const db = openDb(dbFile, key, MIGRATIONS)
  audit(db, 'login'); audit(db, 'entry_add', 'entry', 9, { sno: 'x' })
  assert.deepEqual(listAudit(db, { action: 'entry' }).map((r) => r.action), ['entry_add'])
  assert.equal(listAudit(db, { before: listAudit(db)[0].id }).length, listAudit(db).length - 1)
  assert.throws(() => db.exec(`UPDATE audit SET action='x'`), /append-only/)
  assert.throws(() => db.exec(`DELETE FROM audit`), /append-only/)
  db.close()

  assert.throws(() => openDb(dbFile, '00'.repeat(32), MIGRATIONS), /not a database|file is not/)
})

test('entries: seed lists, S No, validation, soft delete, encrypted files', async () => {
  const { createEntry, listEntries, deleteEntry, undeleteEntry, getLists, searchEntries, similarity } = await import('../src/main/entries.ts')
  const { fileKey, encrypt, decrypt, canAttach } = await import('../src/main/files.ts')
  const { mkdirSync, writeFileSync } = await import('node:fs'), drop = mkdtempSync(join(tmpdir(), 'drop-')); writeFileSync(join(drop, 'A.PDF'), 'x'); writeFileSync(join(drop, 'a.exe'), 'x'); mkdirSync(join(drop, 'dir.pdf'))
  assert.deepEqual(['A.PDF', 'a.exe', 'dir.pdf', 'gone.pdf'].map((n) => canAttach(join(drop, n))).concat(canAttach('')), [true, false, false, false, false]) // dropped files
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), 'ab'.repeat(32), MIGRATIONS)
  const l = getLists(db)
  assert.ok(l.formations.length > 20 && l.locations.length > 500) // North India seed + all-India places + cities

  const d = { date: '2026-12-01', location_id: 1, formation_id: 2, arm_id: 1, category_id: 1, input: ' Movement seen ', appointment_ids: [1, 1, 2] }
  const a = createEntry(db, d), dup = createEntry(db, d), b = createEntry(db, d, true)
  assert.deepEqual([a.ok && a.sno, b.ok && b.sno], ['HUM-0001', 'HUM-0002'])
  assert.ok(!dup.ok && dup.duplicates?.[0].sno === 'HUM-0001')
  assert.ok(createEntry(db, { ...d, date: '2026-12-05' }).ok && similarity('abc def', 'xyz') < 0.2)
  // formation 1 is the parent of 2, word search is prefix + case blind, quotes can't break FTS
  assert.equal(searchEntries(db, { formation_id: 1, text: 'MOVE "' }).length, 3)
  assert.equal(searchEntries(db, { text: 'ridge' }).length, 0)
  assert.deepEqual(searchEntries(db, { text: 'hum0002' }).map((e: any) => e.sno), ['HUM-0002']) // S No search
  assert.equal(searchEntries(db, { text: l.categories.find((c: any) => c.id === 1).name }).length, 3) // any field: category name
  const bad = createEntry(db, { ...d, input: '', date: '2999-01-01' })
  assert.ok(!bad.ok && bad.errors.input && bad.errors.date)
  const big = createEntry(db, { ...d, input: 'x'.repeat(2001), remarks: 'y'.repeat(501) }) // size caps hold in main, not just the form
  assert.ok(!big.ok && big.errors.input && big.errors.remarks)

  deleteEntry(db, 1)
  assert.deepEqual(listEntries(db).map((e: any) => [e.sno, e.input, e.appointments]), [['HUM-0003', 'Movement seen', l.appointments.slice(0, 2).map((x: any) => x.name).join(', ')], ['HUM-0002', 'Movement seen', l.appointments.slice(0, 2).map((x: any) => x.name).join(', ')]])

  undeleteEntry(db, 1); assert.equal(listEntries(db).length, 3); deleteEntry(db, 1)

  const k = fileKey('ab'.repeat(32), MIGRATIONS)
  assert.equal(decrypt(k, encrypt(k, Buffer.from('sketch'))).toString(), 'sketch')
  assert.throws(() => decrypt(fileKey('cd'.repeat(32)), encrypt(k, Buffer.from('x'))))
})

test('links: rules, reasons, window, edit re-runs, decide and undo', async () => {
  const { createEntry, updateEntry, addListItem, removeListItem } = await import('../src/main/entries.ts')
  const { linkEntry, listLinks, setLinkStatus, linkSelected, selectionLinks, unlinkSelected } = await import('../src/main/links.ts')
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), 'ab'.repeat(32), MIGRATIONS)
  const near = addListItem(db, 'location', { name: 'Kargil East', lat: 34.56, lon: 76.15 }) // ~2 km from Kargil (id 2)
  const base = { date: '2026-12-01', location_id: 2, formation_id: 3, arm_id: 1, category_id: 1, input: 'Convoy of trucks crossing bridge', appointment_ids: [5], tags: 'vehicles, night', source: 'SRC-7' }
  const save = (d: object) => { const r = createEntry(db, { ...base, ...d } as never, true); return r.ok ? r.id : 0 }
  const a = save({})
  const b = save({ date: '2026-12-03' })
  // used items stay, unused ones go
  assert.equal(removeListItem(db, 'location', 2).ok, false)
  assert.equal(removeListItem(db, 'arm', addListItem(db, 'arm', { name: 'Spare arm' })).ok, true)
  const c = save({ date: '2026-12-02', location_id: near, formation_id: 4, arm_id: 2, input: 'Patrol only', appointment_ids: [], tags: '', source: '' })
  save({ date: '2026-12-20' }) // outside the 7-day window
  save({ date: '2026-12-02', location_id: 29, formation_id: 19, input: 'Quiet day', appointment_ids: [], tags: '', source: '' }) // same arms only: below link_min

  // all 7 rules hit for b; c is near Kargil and its formation (4) sits under 3
  assert.deepEqual(linkEntry(db, a).map((f) => f.why), [
    'same location (Kargil) · same formation (3 Div) · same arms (Infantry) · both identify CO · both mention ‘crossing’, ‘convoy’, ‘trucks’ · shared tag ‘vehicles’, ‘night’ · same source (SRC-7) · 2 days apart',
    'within 2.2 km (Kargil – Kargil East) · same formation tree (3 Div › 102 Bde) · 1 day apart'])
  assert.equal(db.prepare('SELECT count(*) n FROM link WHERE a_id = ? AND b_id = ?').get(a, b).n, 7)

  // review queue: one item per pair, most rules first; deciding moves the pair to history
  assert.deepEqual(listLinks(db).map((p) => [p.a.id, p.b.id, p.rules.length]), [[a, b, 7], [a, c, 2]])
  setLinkStatus(db, b, a, 'confirmed')
  assert.deepEqual(listLinks(db, { decided: true }).map((p) => [p.b.id, p.status, !!p.decided_at]), [[b, 'confirmed', true]])

  // a decided pair keeps its status; an edit drops undecided rows that no longer match
  updateEntry(db, c, { ...base, date: '2026-12-02', location_id: 30, formation_id: 20 }, true)
  linkEntry(db, c)
  assert.deepEqual(db.prepare('SELECT a_id, b_id, rule, status FROM link WHERE ? IN (a_id, b_id) AND rule = ?').all(c, 'location'), [])
  assert.equal(db.prepare(`SELECT count(*) n FROM link WHERE a_id = ? AND b_id = ? AND status = 'confirmed'`).get(a, b).n, 7)

  setLinkStatus(db, a, b, 'possible')
  assert.equal(listLinks(db, { decided: true }).length, 0)
  assert.deepEqual(db.prepare(`SELECT action FROM audit WHERE entity = 'link'`).all().map((r: any) => r.action), ['link_confirmed', 'link_undo'])

  // operator links a picked set: every pair confirmed, even one no rule found
  assert.equal(linkSelected(db, [c, a, b]), 3)
  assert.equal(listLinks(db, { decided: true }).filter((p) => p.status === 'confirmed').length, 3)
  // picking the same set again reads as linked; unlinking clears every pair
  assert.deepEqual(selectionLinks(db, [a, b, c]), { pairs: 3, linked: 3 })
  assert.equal(unlinkSelected(db, [a, b, c]) > 0, true)
  assert.equal(selectionLinks(db, [a, b]).linked, 0)
})

test('dashboard and profiles', async () => {
  const { createEntry } = await import('../src/main/entries.ts')
  const { dashboard, addDays, profile, timeline } = await import('../src/main/insight.ts')
  const { linkEntry, setLinkStatus } = await import('../src/main/links.ts')
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), 'ab'.repeat(32), MIGRATIONS)
  const now = '2026-12-16'
  const save = (days: number, d: object = {}) => createEntry(db, { date: addDays(now, -days), location_id: 1, formation_id: 3, arm_id: 1, category_id: 1, input: `Input ${days} ${Math.random()}`, ...d } as never, true)
  // Kargil (2): one a week for 4 weeks, then 4 this week → rising. Leh (1): 2 a week, nothing in 5 days → gone quiet.
  for (const w of [1, 2, 3, 4]) { save(w * 7 + 1, { location_id: 2 }); save(w * 7, {}); save(w * 7 + 2, {}) }
  for (const d of [0, 1, 2, 3]) save(d, { location_id: 2, priority: 'High' })
  save(0, { location_id: 2, input: 'Two trucks at the bridge' })
  const last = save(1, { location_id: 2, input: 'Two trucks at the bridge.' })
  linkEntry(db, last.ok ? last.id : 0) // 7 entries fall within ±7 days of it

  const x = dashboard(db, { now, quietDays: 5 })
  assert.equal(addDays('2026-03-01', -1), '2026-02-28')
  assert.deepEqual(x.stats.entries, { total: 18, week: 6, last_week: 3 })
  assert.deepEqual(x.stats.links, { total: 7, week: 7, last_week: 0 })
  assert.deepEqual(x.stats.duplicates, { week: 1, last_week: 0 })
  assert.deepEqual(x.most.location.map((r) => [r.name, r.total, r.week]), [['Kargil', 10, 6], ['Leh', 8, 0]])
  assert.equal(x.most.formation[0].name, 'Northern Command / XIV Corps / 3 Div')
  const r = x.rising.find((r) => r.kind === 'location')!
  assert.deepEqual([r.name, r.week, r.avg, r.pct, r.daily.length, r.daily.at(-1)], ['Kargil', 6, 1, 500, 35, 2])
  assert.deepEqual(x.quiet.map((q) => [q.name, q.avg, q.days]), [['Leh', 2, 7]])
  assert.equal(x.high_unlinked.count, 4)
  assert.equal(x.latest[0].link, 'pending')

  // profile: counts, first/last, confirmed links touching it; a formation includes its sub-formations
  setLinkStatus(db, last.ok ? last.id : 0, 1, 'confirmed') // entry 1 is at Kargil
  const p = profile(db, 'location', 2)
  assert.deepEqual([p.name, p.total, p.first, p.last, p.high, p.linked, p.entries.length, p.links.length], ['Kargil', 10, '2026-11-17', '2026-12-16', 4, 2, 10, 1])
  assert.deepEqual([p.by_category[0].n, p.by_location[0].name, p.by_formation[0].name], [10, 'Kargil', 'Northern Command / XIV Corps / 3 Div'])
  assert.deepEqual([profile(db, 'formation', 2).total, profile(db, 'formation', 4).total], [18, 0])

  // timeline: newest day first, entries of a day together, each with its links (both sides)
  const t = timeline(db, { location_id: 2 })
  assert.deepEqual(t.slice(0, 2).map((d) => [d.date, d.entries.length]), [['2026-12-16', 2], ['2026-12-15', 2]])
  const linked = t.flatMap((d) => d.entries).filter((e) => e.links.some((l) => l.status === 'confirmed')).map((e) => e.id)
  assert.deepEqual(linked.sort(), [1, last.ok ? last.id : 0].sort())
})

test('report: service-writing letter as a pure function', async () => {
  const { reportHtml, reportData, longDate, excelBuffer } = await import('../src/main/reports.ts')
  const { pdfOptions } = await import('../src/main/pdf.ts')
  const { createEntry } = await import('../src/main/entries.ts')
  const e = (i: number, x: object = {}) => ({ id: i, sno: `SGR000${i}`, date: `2026-12-0${i}`, location: 'Kargil', formation: 'XIV Corps / 3 Div', arm: 'Infantry', category: 'HUMINT', appointments: 'CO', input: `Input <${i}>`, strength: 12, strength_approx: 1, priority: null, source: null, link: 'none', grid_ref: null, grading: 'B2', lat: 34.557, lon: 76.126, ...x })
  const opts = { template: 'consolidated' as const, classification: 'SECRET', scope: 'Kargil', from: '2026-12-01', to: '2026-12-16', date: '2026-12-16', file_no: '1234/GS(Int)/26',
    header: { tele: '4417', lines: ['HQ 3 Inf Div', 'PIN : 912321', 'C/o 56 APO'] }, addressees: ['HQ XIV Corps (GS Int)'], parts: { summary: true, table: true, cats: true, timeline: true },
    signatory: { name: 'A Sharma', rank: 'Maj', appt: 'GSO 2 (Int)', for: 'for GOC' }, copy_to: ['HQ 102 Inf Bde'], distr: ['Int Sec (Office copy)'] }
  const html = reportHtml({ opts, entries: [e(1), e(2, { priority: 'High' })], links: [], pending: 3 })
  assert.equal(longDate('2026-02-05'), '05 Feb 2026')
  const pdf = pdfOptions('TOP <SECRET>')
  assert.ok(pdf.pageSize === 'A4' && pdf.headerTemplate.includes('TOP &#60;SECRET&#62;') && pdf.footerTemplate.includes('TOP &#60;SECRET&#62;') && pdf.footerTemplate.includes('pageNumber'))
  assert.equal(html.match(/<div class="cls">SECRET<\/div>/g)?.length, 2) // top and bottom
  for (const s of ['No. 1234/GS(Int)/26', '16 Dec 2026', 'Consolidated input report : Kargil (01 Dec 2026 to 16 Dec 2026)', '<span>(c)</span>', '0 pairs of inputs have been linked; 3 possible links await confirmation',
    'Input SGR0002 of 02 Dec 2026', '~12', '(A Sharma)<br>Maj<br>GSO 2 (Int)<br>for GOC', 'Encls :</span><span>Nil', 'Copy to :', 'Input &#60;1&#62;'])
    assert.ok(html.includes(s), s)
  assert.deepEqual(html.match(/<span>\d+\.<\/span>/g), ['<span>1.</span>', '<span>2.</span>', '<span>3.</span>', '<span>4.</span>', '<span>5.</span>'])
  // Excel: one sheet per table, classification in the first row
  const XLSX = await import('xlsx')
  const wb = XLSX.read(excelBuffer({ opts, entries: [e(1), e(2)], links: [], pending: 0 }))
  assert.deepEqual(wb.SheetNames, ['Inputs', 'By category', 'By location', 'Linked inputs'])
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Inputs, { header: 1 }) as unknown[][]
  assert.deepEqual([rows[0], rows[1].slice(0, 3), rows[3].slice(8)], [['SECRET'], ['Ser', 'S No', 'Date'], ['Input <2>', '~12', '', '']])

  // INTSUM: fixed paras, every input in Appx A when the table is on
  const intsum = reportHtml({ opts: { ...opts, template: 'intsum', parts: { ...opts.parts, map: true }, map_image: 'data:image/svg+xml;base64,AA' }, entries: [e(1)], links: [], pending: 0 })
  assert.ok(intsum.includes('<b>Linked Inputs.</b> Nil.') && intsum.includes('Appx A : List of inputs') && intsum.includes('Appx A (List of inputs)'))
  assert.ok(intsum.includes('Appx B : Map extract') && intsum.includes('Appx B (Map extract)')) // map printed, not just listed
  // SPOTREP: one signal message per input, GR worked out from lat/long, grading spelt out, operator's assessment
  const spot = reportHtml({ opts: { ...opts, template: 'spotrep', assessment: 'Likely recce.', msg: { precedence: 'FLASH', from: '3 Inf Div' } }, entries: [e(1), e(2)], links: [], pending: 0 })
  assert.equal(spot.match(/class="sigmsg"/g)?.length, 2)
  for (const t of ['FLASH', 'SPOTREP : KARGIL : HUMINT', 'GR 43S', 'B2 · Usually reliable, probably true', 'Likely recce.']) assert.ok(spot.includes(t), t)
  // every format numbers its paras from 1 (INTREP used to carry on from the letter body)
  const intrep = reportHtml({ opts: { ...opts, template: 'intrep' }, entries: [e(1)], links: [], pending: 0 })
  for (const h of [intsum, spot, intrep]) assert.equal(h.match(/<span>\d+\.<\/span>/)?.[0], '<span>1.</span>')

  // data: date range + filter, or the picked ids; formations as full paths
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), 'ab'.repeat(32), MIGRATIONS)
  for (const date of ['2026-12-02', '2026-11-01']) createEntry(db, { date, location_id: 2, formation_id: 3, arm_id: 1, category_id: 1, input: 'x' + date }, true)
  assert.deepEqual(reportData(db, { ...opts, filter: { location_id: 2 } }).entries.map((x) => [x.sno, x.formation]), [['HUM-0001', 'Northern Command / XIV Corps / 3 Div']])
  assert.deepEqual(reportData(db, { ...opts, ids: [2] }).entries.map((x) => x.sno), ['HUM-0002'])
  assert.equal(reportData(db, { ...opts, filter: { category_ids: [2, 3] } }).entries.length, 0)
})

test('backup and restore: encrypted copy, key check, swap', async () => {
  const { createEntry } = await import('../src/main/entries.ts')
  const { encrypt } = await import('../src/main/files.ts')
  const { backup, restore, stamp, dataInfo } = await import('../src/main/backup.ts')
  const { checkDb } = await import('../src/main/db.ts')
  const { readFileSync, writeFileSync, mkdirSync, existsSync } = await import('node:fs')
  const data = mkdtempSync(join(tmpdir(), 'sangrah-')), drive = mkdtempSync(join(tmpdir(), 'drive-')), key = 'ab'.repeat(32)
  let db = openDb(join(data, 'sangrah.db'), key, MIGRATIONS)
  const add = (input: string) => createEntry(db, { date: '2026-12-01', location_id: 1, formation_id: 1, arm_id: 1, category_id: 1, input }, true)
  mkdirSync(join(data, 'files')); writeFileSync(join(data, 'files', 'x.bin'), encrypt(Buffer.alloc(32), Buffer.from('photo')))
  add('before backup')

  const dir = backup(db, data, drive, new Date(2026, 11, 16, 14, 2))
  assert.equal(stamp(new Date(2026, 0, 5, 9, 7)), '20260105-0907')
  assert.ok(dir.endsWith('SANGRAH-backup-20261216-1402') && existsSync(join(dir, 'files', 'x.bin')))
  assert.ok(!readFileSync(join(dir, 'sangrah.db')).subarray(0, 15).toString().startsWith('SQLite format')) // still encrypted
  assert.ok(db.prepare(`SELECT value FROM setting WHERE key = 'last_backup'`).get())
  const info = dataInfo(db, data)
  assert.deepEqual([info.files, info.db_bytes > 0, info.last_backup?.to], [1, true, dir])
  assert.throws(() => checkDb(join(dir, 'sangrah.db'), 'cd'.repeat(32), MIGRATIONS), /not a database/)

  add('after backup'); db.close()
  assert.throws(() => restore(dir, data, 'cd'.repeat(32), MIGRATIONS), /not a database/) // wrong key: nothing touched
  assert.ok(existsSync(join(data, 'sangrah.db')))
  const r = restore(dir, data, key, MIGRATIONS)
  db = openDb(join(data, 'sangrah.db'), key, MIGRATIONS)
  assert.deepEqual([r.entries, db.prepare('SELECT input FROM entry').all().map((e: any) => e.input)], [1, ['before backup']])
  assert.ok(existsSync(join(r.aside, 'sangrah.db')) && existsSync(join(data, 'files', 'x.bin')))
  db.close()
})
