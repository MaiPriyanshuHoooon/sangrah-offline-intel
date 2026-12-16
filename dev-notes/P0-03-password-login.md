# P0-03 — First-run password + scrypt login

## Algorithm
1. First run (no auth.json): random salt + keySalt, store scrypt(pw, salt) as the hash.
2. Login: scrypt again, compare with timingSafeEqual.
3. DB key = scrypt(pw, keySalt): a different salt, so the stored hash can't be used as the key.

## Files changed
| File | Change |
|---|---|
| `src/main/auth.ts` | setPassword, verifyPassword |
| `src/main/index.ts` | auth:unlock IPC |
| `src/renderer/App.tsx` | LockScreen |

## Key function
```ts
export function verifyPassword(file: string, pw: string): string | null {
  const a: AuthFile = JSON.parse(readFileSync(file, 'utf8'))
  const ok = timingSafeEqual(derive(pw, a.salt), Buffer.from(a.hash, 'hex'))
  return ok ? derive(pw, a.keySalt).toString('hex') : null
}
```
`src/main/auth.ts:19`

## How to debug
- Forgotten password = data can't be recovered (by design). Delete `data/` only in dev.
- Check: `tests/foundation.test.ts`.
- Last login time is kept in auth.json (written on each successful verify) and shown on the lock screen footer.
