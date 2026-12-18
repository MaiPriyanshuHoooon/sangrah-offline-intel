import Database from 'better-sqlite3-multiple-ciphers'
import { seedSql, indiaSql, citiesSql } from './seed.ts'

// Each item = one schema version; appended, never edited.
const MIGRATIONS = [
  `
  CREATE TABLE formation (id INTEGER PRIMARY KEY, name TEXT NOT NULL, parent_id INTEGER REFERENCES formation(id));
  CREATE TABLE arm (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE category (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE appointment (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE location (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, lat REAL, lon REAL, grid_ref TEXT);
  CREATE TABLE entry (
    id INTEGER PRIMARY KEY, sno TEXT NOT NULL UNIQUE, date TEXT NOT NULL,
    location_id INTEGER REFERENCES location(id), formation_id INTEGER REFERENCES formation(id),
    arm_id INTEGER REFERENCES arm(id), category_id INTEGER REFERENCES category(id),
    input TEXT NOT NULL, strength INTEGER, strength_approx INTEGER NOT NULL DEFAULT 0,
    source TEXT, collected_on TEXT, tags TEXT, grid_ref TEXT, remarks TEXT,
    priority TEXT CHECK (priority IN ('Low','Med','High')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT, deleted_at TEXT
  );
  CREATE INDEX entry_date ON entry(date);
  CREATE TABLE entry_appointment (entry_id INTEGER REFERENCES entry(id), appointment_id INTEGER REFERENCES appointment(id), PRIMARY KEY (entry_id, appointment_id));
  CREATE VIRTUAL TABLE entry_fts USING fts5(input, tags, remarks, source, content='entry', content_rowid='id');
  CREATE TRIGGER entry_ai AFTER INSERT ON entry BEGIN
    INSERT INTO entry_fts(rowid, input, tags, remarks, source) VALUES (new.id, new.input, new.tags, new.remarks, new.source);
  END;
  CREATE TRIGGER entry_au AFTER UPDATE ON entry BEGIN
    INSERT INTO entry_fts(entry_fts, rowid, input, tags, remarks, source) VALUES ('delete', old.id, old.input, old.tags, old.remarks, old.source);
    INSERT INTO entry_fts(rowid, input, tags, remarks, source) VALUES (new.id, new.input, new.tags, new.remarks, new.source);
  END;
  CREATE TABLE attachment (id INTEGER PRIMARY KEY, entry_id INTEGER REFERENCES entry(id), name TEXT, mime TEXT, path TEXT);
  CREATE TABLE link (
    a_id INTEGER REFERENCES entry(id), b_id INTEGER REFERENCES entry(id), rule TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'possible' CHECK (status IN ('possible','confirmed','rejected','later')),
    decided_at TEXT, PRIMARY KEY (a_id, b_id, rule), CHECK (a_id < b_id)
  );
  CREATE TABLE audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL DEFAULT (datetime('now')), action TEXT NOT NULL, entity TEXT, entity_id INTEGER, detail TEXT);
  CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
  CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
  CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT);
  INSERT INTO setting VALUES ('idle_minutes','10'), ('classification','SECRET');
  `,
  seedSql(),
  `
  ALTER TABLE link ADD COLUMN reason TEXT;
  CREATE INDEX link_b ON link(b_id);
  INSERT INTO setting VALUES ('link_km','5'), ('link_days','7'), ('link_rules','location,formation,arm,appointment,words,tags,source');
  `,
  `
  INSERT INTO setting VALUES ('link_min','2');
  CREATE INDEX entry_live_location ON entry(location_id, date) WHERE deleted_at IS NULL;
  CREATE INDEX entry_live_formation ON entry(formation_id, date) WHERE deleted_at IS NULL;
  `,
  indiaSql(),
  citiesSql(),
  `ALTER TABLE entry ADD COLUMN grading TEXT;`
]

const keyed = (db: Database.Database, keyHex: string) => {
  db.pragma(`cipher='sqlcipher'`)
  db.pragma(`legacy=4`)
  db.pragma(`key="x'${keyHex}'"`)
  return db
}

// Opens a DB file read-only with the key and reads it; throws on a wrong key, a damaged file or a newer schema.
export function checkDb(file: string, keyHex: string) {
  const db = keyed(new Database(file, { readonly: true, fileMustExist: true }), keyHex)
  try {
    const v = db.pragma('user_version', { simple: true }) as number
    if (v > MIGRATIONS.length) throw new Error('This backup is from a newer version of SANGRAH.')
    const n = (db.prepare('SELECT count(*) n FROM entry').get() as { n: number }).n
    if (db.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('The backup file is damaged.')
    return { version: v, entries: n }
  } finally { db.close() }
}

export function openDb(file: string, keyHex: string) {
  const db = keyed(new Database(file), keyHex)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  const v = db.pragma('user_version', { simple: true }) as number // throws here if the key is wrong
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.transaction(() => { db.exec(MIGRATIONS[i]); db.pragma(`user_version = ${i + 1}`) })()
  }
  return db
}

export function audit(db: Database.Database, action: string, entity?: string, entityId?: number, detail?: unknown) {
  db.prepare('INSERT INTO audit (action, entity, entity_id, detail) VALUES (?,?,?,?)')
    .run(action, entity ?? null, entityId ?? null, detail === undefined ? null : JSON.stringify(detail))
}

export type AuditQuery = { action?: string; from?: string; to?: string; before?: number; limit?: number }

// Newest first; `before` pages back by id. Entry rows carry their S No so history reads "SGR0004 edited".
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
