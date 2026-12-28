import Database from 'better-sqlite3-multiple-ciphers'

const keyed = (db: Database.Database, keyHex: string) => {
  db.pragma(`cipher='sqlcipher'`)
  db.pragma(`legacy=4`)
  db.pragma(`key="x'${keyHex}'"`)
  return db
}

// Opens a DB file read-only with the key and reads it; throws on a wrong key, a damaged file or a newer schema.
export function checkDb(file: string, keyHex: string, migrations: string[]) {
  const db = keyed(new Database(file, { readonly: true, fileMustExist: true }), keyHex)
  try {
    const v = db.pragma('user_version', { simple: true }) as number
    if (v > migrations.length) throw new Error('This backup is from a newer version of SANGRAH.')
    const n = (db.prepare('SELECT count(*) n FROM entry').get() as { n: number }).n
    if (db.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('The backup file is damaged.')
    return { version: v, entries: n }
  } finally { db.close() }
}

// `migrations` = the edition's schema versions, one string each.
export function openDb(file: string, keyHex: string, migrations: string[]) {
  const db = keyed(new Database(file), keyHex)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  const v = db.pragma('user_version', { simple: true }) as number // throws here if the key is wrong
  for (let i = v; i < migrations.length; i++) {
    db.transaction(() => { db.exec(migrations[i]); db.pragma(`user_version = ${i + 1}`) })()
  }
  return db
}

export function audit(db: Database.Database, action: string, entity?: string, entityId?: number, detail?: unknown) {
  db.prepare('INSERT INTO audit (action, entity, entity_id, detail) VALUES (?,?,?,?)')
    .run(action, entity ?? null, entityId ?? null, detail === undefined ? null : JSON.stringify(detail))
}

export type AuditQuery = { action?: string; from?: string; to?: string; before?: number; limit?: number }

// Newest first; `before` pages back by id. Entry rows carry their S No so history reads "NAR-0004 edited".
export function listAudit(db: Database.Database, q: AuditQuery = {}) {
  const w: string[] = [], a: unknown[] = []
  if (q.action) { w.push('x.action LIKE ?'); a.push(`${q.action}%`) }
  if (q.from) { w.push('date(x.at) >= ?'); a.push(q.from) }
  if (q.to) { w.push('date(x.at) <= ?'); a.push(q.to) }
  if (q.before) { w.push('x.id < ?'); a.push(q.before) }
  return db.prepare(`SELECT x.*, e.sno FROM audit x LEFT JOIN entry e ON x.entity = 'entry' AND e.id = x.entity_id
    ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY x.id DESC LIMIT ?`).all(...a, Math.min(q.limit ?? 100, 500)) as
    { id: number; at: string; action: string; entity: string | null; entity_id: number | null; detail: string | null; sno: string | null }[]
}
