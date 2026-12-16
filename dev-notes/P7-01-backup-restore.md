# P7-01 — Backup and restore

**What:** One-click backup to a chosen drive or folder (`SANGRAH-backup-YYYYMMDD-HHMM`), and a restore that refuses any backup the current key can't open. Both are audited.

## Algorithm
1. Backup: make `<dest>/SANGRAH-backup-<local YYYYMMDD-HHMM>` (refuse if it exists).
2. `VACUUM INTO ?` writes a consistent copy of the live DB that keeps the SQLCipher cipher and key. **Not `db.backup()`**: better-sqlite3-multiple-ciphers rejects it (`backup is not supported with incompatible source and target databases`) because the target connection has no key. Checked here: the copy has no `SQLite format` header and fails to open without the key.
3. Copy `data/files/` (already AES-GCM) and `auth.json` (salts + scrypt hash, no key) beside it. Audit `backup`; set `setting.last_backup` (the dashboard shows it).
4. Restore check: `checkDb(file, key)` opens the backup **read-only** with the current key, reads `user_version` (refuses a newer schema), counts entries and runs `PRAGMA quick_check`. A wrong key throws `file is not a database` before anything is touched.
5. Swap (live DB closed first): move `sangrah.db`, `-wal`, `-shm` and `files/` into `data/pre-restore-<stamp>/` (nothing is deleted), copy the backup's DB and files in, reopen with `openDb` (which runs any newer migrations), and audit `restore` in the restored DB with source, entry count and the aside folder.
6. Main keeps the DB key in memory only while unlocked (`dkey`, cleared on lock, like the attachment key) so restore can check backups without asking for the password again.

## Files changed
| File | Change |
|---|---|
| `src/main/backup.ts` | new: stamp, backup, restore |
| `src/main/db.ts` | keyed (shared pragmas), checkDb |
| `src/main/index.ts` | backup:run, backup:restore, dkey |
| `src/preload/index.ts` | backup, restore |
| `docs/TECH-SPEC.md` | §6: VACUUM INTO instead of db.backup() |
| `tests/foundation.test.ts` | backup and restore test |

## Key function
```ts
export function restore(src: string, dataDir: string, keyHex: string, now = new Date()) {
  const info = checkDb(join(src, 'sangrah.db'), keyHex) // throws before anything is touched
  const aside = join(dataDir, `pre-restore-${stamp(now)}`)
  mkdirSync(aside, { recursive: true })
  for (const f of ['sangrah.db', 'sangrah.db-wal', 'sangrah.db-shm', 'files']) if (existsSync(join(dataDir, f))) renameSync(join(dataDir, f), join(aside, f))
  copyFileSync(join(src, 'sangrah.db'), join(dataDir, 'sangrah.db'))
  if (existsSync(join(src, 'files'))) cpSync(join(src, 'files'), join(dataDir, 'files'), { recursive: true })
  return { ...info, aside }
}
```
`src/main/backup.ts:27`

Backup:
```ts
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
```
`src/main/backup.ts:13`

## How to debug
- The IPC handlers (folder dialogs, close → swap → reopen) are **untested here** because Electron can't run. `backup`, `restore` and `checkDb` are unit-tested.
- Restore went wrong? The previous data is untouched in `data/pre-restore-<stamp>/`: close the app and move it back.
- Attachment rows store absolute paths under `data/files/`. Restoring on the same machine keeps them valid; restoring onto a machine with a different user-data folder would need the paths rewritten (not done yet).
- Check: `tests/foundation.test.ts` › backup and restore (encrypted copy, wrong key refused with nothing touched, swap, old data kept aside).
