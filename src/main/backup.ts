import type Database from 'better-sqlite3-multiple-ciphers'
import { cpSync, copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { audit, checkDb } from './db.ts'

// Local date-time as YYYYMMDD-HHMM.
export const stamp = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

// Backup folder: sangrah.db (encrypted copy), files/ (still encrypted), auth.json (salts + hash, no key).
export function backup(db: Database.Database, dataDir: string, destRoot: string, now = new Date()) {
  const dir = join(destRoot, `SANGRAH-backup-${stamp(now)}`)
  if (existsSync(dir)) throw new Error('A backup with this time stamp already exists. Try again in a minute.')
  mkdirSync(dir, { recursive: true })
  // VACUUM INTO keeps the cipher and key; db.backup() refuses an encrypted source.
  db.prepare('VACUUM INTO ?').run(join(dir, 'sangrah.db'))
  if (existsSync(join(dataDir, 'files'))) cpSync(join(dataDir, 'files'), join(dir, 'files'), { recursive: true })
  if (existsSync(join(dataDir, 'auth.json'))) copyFileSync(join(dataDir, 'auth.json'), join(dir, 'auth.json'))
  audit(db, 'backup', undefined, undefined, { to: dir })
  db.prepare(`INSERT INTO setting VALUES ('last_backup', datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run()
  return dir
}

// Swap a checked backup in. The live DB must be closed first; the old data is kept in data/pre-restore-<stamp>.
export function restore(src: string, dataDir: string, keyHex: string, migrations: string[], now = new Date()) {
  const info = checkDb(join(src, 'sangrah.db'), keyHex, migrations) // throws before anything is touched
  const aside = join(dataDir, `pre-restore-${stamp(now)}`)
  mkdirSync(aside, { recursive: true })
  for (const f of ['sangrah.db', 'sangrah.db-wal', 'sangrah.db-shm', 'files']) if (existsSync(join(dataDir, f))) renameSync(join(dataDir, f), join(aside, f))
  copyFileSync(join(src, 'sangrah.db'), join(dataDir, 'sangrah.db'))
  if (existsSync(join(src, 'files'))) cpSync(join(src, 'files'), join(dataDir, 'files'), { recursive: true })
  return { ...info, aside }
}

// What Settings shows: where the register lives, how big it is, and where the last backup went.
export function dataInfo(db: Database.Database, dataDir: string) {
  const size = (f: string) => (existsSync(f) ? statSync(f).size : 0)
  const fdir = join(dataDir, 'files'), files = existsSync(fdir) ? readdirSync(fdir) : []
  const last = db.prepare(`SELECT at, detail FROM audit WHERE action = 'backup' ORDER BY id DESC LIMIT 1`).get() as { at: string; detail: string } | undefined
  return {
    dir: dataDir,
    db_bytes: size(join(dataDir, 'sangrah.db')) + size(join(dataDir, 'sangrah.db-wal')),
    files: files.length, files_bytes: files.reduce((n, f) => n + size(join(fdir, f)), 0),
    last_backup: last ? { at: last.at, to: JSON.parse(last.detail).to as string } : null
  }
}
