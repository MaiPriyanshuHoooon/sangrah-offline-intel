# P1-06 — Settings: formation tree, long lists, change password, demo data

**What:** formations open downward with "+" under any row; long lists scroll inside their card with a find box; 501 Indian cities seeded; password can be changed; dev-only demo entries.

## Algorithm
1. Tree: an `open` Set of formation ids; children render under their parent row; `adding` holds the parent of the inline add form.
2. Lists over 20 items get a find box; at most 300 rows render, inside a card that scrolls.
3. Change password: verify the old password → re-seal the same DB key with the new one. The data is never re-encrypted.
4. Demo: seeded RNG, 90 entries over the last 45 days across 22 places; button shows only when the app is not packaged.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/Settings.tsx` | tree, list scroll, `ChangePassword`, demo button |
| `src/main/auth.ts`, `src/main/index.ts` | `changePassword`, `auth:change`, `dev:demo` |
| `src/main/seed.ts`, `src/main/cities.ts`, `src/main/db.ts` | all-India commands, cities migration |
| `src/main/demo.ts` | demo entries |

## Key function
```ts
export function changePassword(file: string, oldPw: string, newPw: string): boolean {
  const key = verifyPassword(file, oldPw)
  if (!key) return false
  write(file, seal(newPw, Buffer.from(key, 'hex'), read(file)).a)
  return true
}```
`src/main/auth.ts:68`

## How to debug
- Old password then fails and new one works: `tests/foundation.test.ts` checks both.
- Demo button missing: `data:info` returns `dev: !app.isPackaged`.
