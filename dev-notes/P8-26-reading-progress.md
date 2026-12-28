# P8-26 — Reading progress

**What:** a spinner and "12 of 50 done" while attachments are read; an opened file is read before the others. Both editions.

## Algorithm
1. Main knows which files are handed out (`reading`), so a listed file is Waiting, Reading or done. `reading` is never stored.
2. The reader sends the `files` event when a file starts and when all are done; the list and viewer load again.
3. Opening a file remembers it as `wanted`; the queue gives it out next.

## Files changed
| File | Change |
|---|---|
| `src/main/index.ts` | `stateOf`, `wanted` |
| `src/main/attachments.ts` | `nextWaiting(…, first)` |
| `src/renderer/reader.ts` | event when a file starts |
| `src/renderer/views/Files.tsx` | spinner and progress |

## Key function
```ts
export function nextWaiting(db: DB, busy: number[], first = 0) {
  db.prepare(`UPDATE attachment SET state = 'failed' WHERE state = 'waiting' AND tries >= ? AND id NOT IN (SELECT value FROM json_each(?))`).run(TRIES, JSON.stringify(busy))
  const f = db.prepare(`SELECT id, name, path FROM attachment WHERE state = 'waiting' AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY id = ? DESC, id LIMIT 1`).get(JSON.stringify(busy), first) as { id: number; name: string; path: string } | undefined
  if (f) db.prepare('UPDATE attachment SET tries = tries + 1 WHERE id = ?').run(f.id)
  return f
}
```
`src/main/attachments.ts:56`

## How to debug
- stuck on Reading: look for a token in `reading` with no `files:text`
- check: `tests/police.test.ts` (police files)
