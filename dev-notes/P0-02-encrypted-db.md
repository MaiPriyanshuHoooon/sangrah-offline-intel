# P0-02 — SQLCipher DB open + schema migrations

## Algorithm
1. Set cipher = sqlcipher (v4) and the key = the raw 32-byte key from the password.
2. Read `user_version`. A wrong key throws here ("file is not a database").
3. Run every migration after `user_version`, each in a transaction, then bump `user_version`.

## Files changed
| File | Change |
|---|---|
| `src/main/db.ts` | MIGRATIONS + openDb |

## Key function
```ts
export function openDb(file: string, keyHex: string) {
  const db = new Database(file)
  db.pragma(`cipher='sqlcipher'`)
  db.pragma(`legacy=4`)
  db.pragma(`key="x'${keyHex}'"`)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  const v = db.pragma('user_version', { simple: true }) as number // throws here if the key is wrong
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.transaction(() => { db.exec(MIGRATIONS[i]); db.pragma(`user_version = ${i + 1}`) })()
  }
  return db
}
```
`src/main/db.ts:44`

## How to debug
- Schema change = append a new string to `MIGRATIONS`, never edit an old one.
- Check: `tests/foundation.test.ts` (wrong key must throw).
