import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setPassword, verifyPassword } from '../src/main/auth.ts'
import { openDb, audit } from '../src/main/db.ts'

test('password, encrypted DB and append-only audit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sangrah-'))
  const authFile = join(dir, 'auth.json'), dbFile = join(dir, 'x.db')

  const key = setPassword(authFile, 'correct horse')
  assert.equal(verifyPassword(authFile, 'correct horse'), key)
  assert.equal(verifyPassword(authFile, 'wrong pass!'), null)

  const db = openDb(dbFile, key)
  audit(db, 'login')
  assert.throws(() => db.exec(`UPDATE audit SET action='x'`), /append-only/)
  assert.throws(() => db.exec(`DELETE FROM audit`), /append-only/)
  db.close()

  assert.throws(() => openDb(dbFile, '00'.repeat(32)), /not a database|file is not/)
})

test('entries: seed lists, S No, validation, soft delete, encrypted files', async () => {
  const { createEntry, listEntries, deleteEntry, getLists, searchEntries, similarity } = await import('../src/main/entries.ts')
  const { fileKey, encrypt, decrypt } = await import('../src/main/files.ts')
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'sangrah-')), 'x.db'), 'ab'.repeat(32))
  const l = getLists(db)
  assert.ok(l.formations.length > 20 && l.locations.length >= 30)

  const d = { date: '2026-12-01', location_id: 1, formation_id: 2, arm_id: 1, category_id: 1, input: ' Movement seen ', appointment_ids: [1, 1, 2] }
  const a = createEntry(db, d), dup = createEntry(db, d), b = createEntry(db, d, true)
  assert.deepEqual([a.ok && a.sno, b.ok && b.sno], ['SGR0001', 'SGR0002'])
  assert.ok(!dup.ok && dup.duplicates?.[0].sno === 'SGR0001')
  assert.ok(createEntry(db, { ...d, date: '2026-12-05' }).ok && similarity('abc def', 'xyz') < 0.2)
  // formation 1 is the parent of 2, word search is prefix + case blind, quotes can't break FTS
  assert.equal(searchEntries(db, { formation_id: 1, text: 'MOVE "' }).length, 3)
  assert.equal(searchEntries(db, { text: 'ridge' }).length, 0)
  const bad = createEntry(db, { ...d, input: '', date: '2999-01-01' })
  assert.ok(!bad.ok && bad.errors.input && bad.errors.date)

  deleteEntry(db, 1)
  assert.deepEqual(listEntries(db).map((e: any) => [e.sno, e.input, e.appointments]), [['SGR0003', 'Movement seen', l.appointments.slice(0, 2).map((x: any) => x.name).join(', ')], ['SGR0002', 'Movement seen', l.appointments.slice(0, 2).map((x: any) => x.name).join(', ')]])

  const k = fileKey('ab'.repeat(32))
  assert.equal(decrypt(k, encrypt(k, Buffer.from('sketch'))).toString(), 'sketch')
  assert.throws(() => decrypt(fileKey('cd'.repeat(32)), encrypt(k, Buffer.from('x'))))
})
