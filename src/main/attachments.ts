import type Database from 'better-sqlite3-multiple-ciphers'
import XLSX from 'xlsx'
import { extname } from 'node:path'

type DB = Database.Database
// waiting = to be read, reading = being read now (never stored), done = text stored (may be empty), failed = could not be read, none = a type we don't read (.doc)
export type FileState = 'waiting' | 'reading' | 'done' | 'failed' | 'none'
export type FileKind = 'image' | 'pdf' | 'text' | 'other'
export type FileRow = { id: number; name: string; mime: string; state: FileState }
// Something a file mentions that the entry doesn't have yet. `also` = other entries with it.
export type Found = { kind: string; label: string; name: string; also: string[] }

// Next schema version of both editions. `keys` = phone and vehicle numbers in one spelling, so a search finds "98765 43210" too.
export const FILES_SQL = `
  ALTER TABLE attachment ADD COLUMN state TEXT NOT NULL DEFAULT 'waiting';
  ALTER TABLE attachment ADD COLUMN tries INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE attachment ADD COLUMN text TEXT;
  ALTER TABLE attachment ADD COLUMN keys TEXT;
  ALTER TABLE attachment ADD COLUMN ocr INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE attachment ADD COLUMN skipped TEXT NOT NULL DEFAULT '[]';
  CREATE INDEX attachment_entry ON attachment(entry_id);
  CREATE VIRTUAL TABLE attachment_fts USING fts5(text, keys, name, content='attachment', content_rowid='id');
  INSERT INTO attachment_fts(attachment_fts) VALUES ('rebuild');
  CREATE TRIGGER attachment_ai AFTER INSERT ON attachment BEGIN
    INSERT INTO attachment_fts(rowid, text, keys, name) VALUES (new.id, new.text, new.keys, new.name);
  END;
  CREATE TRIGGER attachment_au AFTER UPDATE OF text, keys ON attachment BEGIN
    INSERT INTO attachment_fts(attachment_fts, rowid, text, keys, name) VALUES ('delete', old.id, old.text, old.keys, old.name);
    INSERT INTO attachment_fts(rowid, text, keys, name) VALUES (new.id, new.text, new.keys, new.name);
  END;`

const EXT: Record<string, FileKind> = { '.pdf': 'pdf', '.docx': 'text', '.txt': 'text', '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.gif': 'image', '.webp': 'image' }
export const kindOf = (name: string): FileKind => EXT[extname(name).toLowerCase()] ?? 'other'

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
// A .docx is a zip; the words are in word/document.xml: <w:p> = paragraph, <w:t> = text. Deleted text and field codes are left out.
export function docxText(buf: Buffer): string {
  const f = XLSX.CFB.find(XLSX.CFB.read(buf, { type: 'buffer' }), '/word/document.xml')
  if (!f) throw new Error('Not a Word file.')
  return Buffer.from(f.content as Uint8Array).toString('utf8')
    .replace(/<w:(delText|instrText)\b[^>]*>[^<]*<\/w:\1>/g, '').replace(/<w:tab\/>|<\/w:tc>/g, '\t').replace(/<w:br\b[^>]*>|<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => (h || d ? String.fromCodePoint(h ? parseInt(h, 16) : Number(d)) : ENTITY[n] ?? m)).trim()
}
export const txtText = (b: Buffer) => new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b)

export const listFiles = (db: DB, entryId: number) => db.prepare('SELECT id, name, mime, state FROM attachment WHERE entry_id = ? ORDER BY id').all(entryId) as FileRow[]
export type FileFull = FileRow & { entry_id: number; path: string; text: string | null; ocr: number; skipped: string }
export const getFile = (db: DB, id: number) => {
  const f = db.prepare('SELECT * FROM attachment WHERE id = ?').get(id) as FileFull | undefined
  if (!f) throw new Error('No such file.')
  return f
}

const TRIES = 3 // a file that crashes the reader is not picked up for ever
// The next file to read, oldest first, but `first` before all; `busy` = files other readers are on.
export function nextWaiting(db: DB, busy: number[], first = 0) {
  db.prepare(`UPDATE attachment SET state = 'failed' WHERE state = 'waiting' AND tries >= ? AND id NOT IN (SELECT value FROM json_each(?))`).run(TRIES, JSON.stringify(busy))
  const f = db.prepare(`SELECT id, name, path FROM attachment WHERE state = 'waiting' AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY id = ? DESC, id LIMIT 1`).get(JSON.stringify(busy), first) as { id: number; name: string; path: string } | undefined
  if (f) db.prepare('UPDATE attachment SET tries = tries + 1 WHERE id = ?').run(f.id)
  return f
}
export const saveText = (db: DB, id: number, text: string, keys: string, ocr = false) =>
  db.prepare(`UPDATE attachment SET state = 'done', text = ?, keys = ?, ocr = ? WHERE id = ?`).run(text.slice(0, 5_000_000), keys, ocr ? 1 : 0, id)
export const setState = (db: DB, id: number, s: FileState) => db.prepare('UPDATE attachment SET state = ?, tries = 0 WHERE id = ?').run(s, id)

export const skipFound = (db: DB, id: number, kind: string, name: string) => {
  const s = JSON.parse(getFile(db, id).skipped) as string[]
  db.prepare('UPDATE attachment SET skipped = ? WHERE id = ?').run(JSON.stringify([...new Set([...s, `${kind}:${name}`])]), id)
}

// Search inside files: an extra OR for the entry filter (takes the FTS query).
export const IN_FILES = 'e.id IN (SELECT entry_id FROM attachment WHERE id IN (SELECT rowid FROM attachment_fts WHERE attachment_fts MATCH ?))'
// Rows whose file matched get `file_hit` = "memo.pdf: …the words around it…".
export function withFileHits<T extends { id: number; attachment_count: number }>(db: DB, rows: T[], q?: string) {
  if (!q || !rows.some((r) => r.attachment_count)) return rows
  const hits = new Map((db.prepare(`SELECT a.entry_id, a.name || ': ' || replace(snippet(attachment_fts, -1, '', '', '…', 8), char(10), ' ') hit
    FROM attachment_fts JOIN attachment a ON a.id = attachment_fts.rowid WHERE attachment_fts MATCH ? ORDER BY rank DESC LIMIT 2000`).all(q) as { entry_id: number; hit: string }[]).map((h) => [h.entry_id, h.hit]))
  return rows.map((r) => (hits.has(r.id) ? { ...r, file_hit: hits.get(r.id) } : r))
}
