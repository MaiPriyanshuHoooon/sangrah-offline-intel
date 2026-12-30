import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, basename, extname } from 'node:path'

// Attachment key is derived from the DB key, so one password unlocks both.
export const fileKey = (dbKeyHex: string) => Buffer.from(hkdfSync('sha256', Buffer.from(dbKeyHex, 'hex'), Buffer.alloc(0), 'sangrah-attachments', 32))

// File layout: iv(12) | tag(16) | ciphertext
export function encrypt(key: Buffer, plain: Buffer) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([c.update(plain), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body])
}

export function decrypt(key: Buffer, blob: Buffer) {
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12))
  d.setAuthTag(blob.subarray(12, 28))
  return Buffer.concat([d.update(blob.subarray(28)), d.final()])
}

// What the file picker offers. Kept in step with the hint in EntryForm.
export const ATTACH_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'doc', 'docx', 'txt']
const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.pdf': 'application/pdf' }

export const mimeOf = (name: string) => MIME[extname(name).toLowerCase()] ?? 'application/octet-stream'

// Dropped files skip the picker's filter, so the same rule is checked here: a real file (not a folder) of a type we take.
export const canAttach = (src: string) => ATTACH_EXT.includes(extname(src).slice(1).toLowerCase()) && !!statSync(src, { throwIfNoEntry: false })?.isFile()

export function storeFile(dir: string, key: Buffer, src: string) {
  mkdirSync(dir, { recursive: true })
  const path = join(dir, randomUUID() + '.bin')
  writeFileSync(path, encrypt(key, readFileSync(src)))
  return { name: basename(src), mime: mimeOf(src), path }
}
