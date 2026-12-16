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
