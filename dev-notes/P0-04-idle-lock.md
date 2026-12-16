# P0-04 — Idle auto-lock

## Algorithm
1. Every 15 s main reads the OS idle time (`powerMonitor.getSystemIdleTime`).
2. If it's ≥ `setting.idle_minutes` × 60 → audit 'lock', close the DB, send 'locked' to the renderer.
3. The OS lock-screen event also locks.
4. The renderer shows LockScreen; unlocking reopens the DB.

## Files changed
| File | Change |
|---|---|
| `src/main/index.ts` | lock() + interval |

## Key function
```ts
function lock(reason: string) {
  if (!db) return
  audit(db, 'lock', undefined, undefined, { reason })
  db.close()
  db = null
  win.webContents.send('locked')
}
```
`src/main/index.ts:16`

## How to debug
- To test fast: `UPDATE setting SET value='1' WHERE key='idle_minutes'` then leave the machine idle for 1 minute.
