# P1-04 — Encrypted attachments

## Algorithm
1. Attachment key = HKDF-SHA256(DB key, 'sangrah-attachments'), kept in memory only while unlocked.
2. Each file → AES-256-GCM, stored as `iv(12) | tag(16) | ciphertext` in `data/files/<uuid>.bin`.
3. Preview: main decrypts images in memory and returns a data URL, so plaintext never touches disk. Other files: 'Save a copy' writes a decrypted copy where the operator chooses (audited).

## Files changed
| File | Change |
|---|---|
| `src/main/files.ts` | fileKey, encrypt, decrypt, storeFile |
| `src/main/index.ts` | files:* IPC |

## Key function
```ts
export function encrypt(key: Buffer, plain: Buffer) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([c.update(plain), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), body])
}
```
`src/main/files.ts:9`

## How to debug
- The GCM tag makes a wrong key or a changed file throw instead of returning garbage.
- Check: `tests/foundation.test.ts` (round trip + wrong key throws).
