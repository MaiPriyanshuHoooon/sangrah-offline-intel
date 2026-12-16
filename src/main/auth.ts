import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

type AuthFile = { salt: string; hash: string; keySalt: string; lastLogin?: string }

export const lastLogin = (file: string): string | null =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as AuthFile).lastLogin ?? null : null

const derive = (pw: string, saltHex: string) =>
  scryptSync(pw, Buffer.from(saltHex, 'hex'), 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })

export const isFirstRun = (file: string) => !existsSync(file)

// Both return the DB key (hex); verify returns null on a wrong password.
export function setPassword(file: string, pw: string): string {
  const a: AuthFile = { salt: randomBytes(16).toString('hex'), hash: '', keySalt: randomBytes(16).toString('hex') }
  a.hash = derive(pw, a.salt).toString('hex')
  writeFileSync(file, JSON.stringify(a))
  return derive(pw, a.keySalt).toString('hex')
}

export function verifyPassword(file: string, pw: string): string | null {
  const a: AuthFile = JSON.parse(readFileSync(file, 'utf8'))
  if (!timingSafeEqual(derive(pw, a.salt), Buffer.from(a.hash, 'hex'))) return null
  writeFileSync(file, JSON.stringify({ ...a, lastLogin: new Date().toISOString() }))
  return derive(pw, a.keySalt).toString('hex')
}
