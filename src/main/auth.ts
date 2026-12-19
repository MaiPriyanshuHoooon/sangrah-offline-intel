import { scryptSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { encrypt, decrypt } from './files.ts'

// wrap: DB key sealed by the password (absent on first-version files, where the DB key is the password-derived key itself).
// rec: the same DB key sealed by the recovery key.
type AuthFile = { salt: string; hash: string; keySalt: string; wrap?: string; rec?: { salt: string; wrap: string }; lastLogin?: string; fails?: number; until?: number }

const read = (file: string): AuthFile => JSON.parse(readFileSync(file, 'utf8'))
const write = (file: string, a: AuthFile) => writeFileSync(file, JSON.stringify(a))

export const lastLogin = (file: string): string | null => (existsSync(file) ? read(file).lastLogin ?? null : null)
export const hasRecovery = (file: string) => existsSync(file) && !!read(file).rec

const derive = (pw: string, saltHex: string) =>
  scryptSync(pw, Buffer.from(saltHex, 'hex'), 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })

export const isFirstRun = (file: string) => !existsSync(file)

// New salts + hash for pw, sealing an existing DB key or, on first run, using the derived key as the DB key.
function seal(pw: string, dbKey?: Buffer, keep?: AuthFile) {
  const a: AuthFile = { ...keep, salt: randomBytes(16).toString('hex'), hash: '', keySalt: randomBytes(16).toString('hex') }
  delete a.wrap
  a.hash = derive(pw, a.salt).toString('hex')
  const kek = derive(pw, a.keySalt)
  if (dbKey) a.wrap = encrypt(kek, dbKey).toString('hex')
  return { a, key: dbKey ?? kek }
}

// Both return the DB key (hex); verify returns null on a wrong password.
export function setPassword(file: string, pw: string): string {
  const { a, key } = seal(pw)
  write(file, a)
  return key.toString('hex')
}

// Wrong-password throttle: from the 5th miss each try waits 30 s, doubling up to 15 min. Kept in the file, so a restart doesn't reset it.
export const waitMs = (file: string, now = Date.now()) => (existsSync(file) ? Math.max(0, (read(file).until ?? 0) - now) : 0)

export function verifyPassword(file: string, pw: string, now = Date.now()): string | null {
  const a = read(file)
  if ((a.until ?? 0) > now) return null
  if (!timingSafeEqual(derive(pw, a.salt), Buffer.from(a.hash, 'hex'))) {
    const fails = (a.fails ?? 0) + 1
    write(file, { ...a, fails, until: fails >= 5 ? now + Math.min(30_000 * 2 ** (fails - 5), 15 * 60_000) : undefined })
    return null
  }
  write(file, { ...a, fails: 0, until: undefined, lastLogin: new Date().toISOString() })
  const kek = derive(pw, a.keySalt)
  return (a.wrap ? decrypt(kek, Buffer.from(a.wrap, 'hex')) : kek).toString('hex')
}

// 24 chars from a 32-letter alphabet (no 0/O/1/I) = 120 bits, shown as 6 groups of 4.
const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const norm = (code: string) => code.toUpperCase().replace(/[^0-9A-Z]/g, '')

// Makes a new recovery key for the unlocked DB key; any older recovery key stops working.
export function makeRecovery(file: string, dbKeyHex: string): string {
  const code = Array.from({ length: 24 }, () => ABC[randomInt(32)]).join('')
  const salt = randomBytes(16).toString('hex')
  write(file, { ...read(file), rec: { salt, wrap: encrypt(derive(code, salt), Buffer.from(dbKeyHex, 'hex')).toString('hex') } })
  return code.match(/.{4}/g)!.join('-')
}

// Forgot password: the recovery key opens the DB key, which is then sealed under the new password. Same DB key, so data and backups still open.
export function recover(file: string, code: string, newPw: string): string | null {
  const a = read(file)
  if (!a.rec) return null
  let key: Buffer
  try { key = decrypt(derive(norm(code), a.rec.salt), Buffer.from(a.rec.wrap, 'hex')) } catch { return null }
  write(file, { ...seal(newPw, key, a).a, fails: 0, until: undefined, lastLogin: new Date().toISOString() }) // a reset clears the wrong-password wait
  return key.toString('hex')
}

// Change password: the old one must open the DB key, which is then sealed under the new one (recovery key keeps working).
export function changePassword(file: string, oldPw: string, newPw: string): boolean {
  const key = verifyPassword(file, oldPw)
  if (!key) return false
  write(file, seal(newPw, Buffer.from(key, 'hex'), read(file)).a)
  return true
}
