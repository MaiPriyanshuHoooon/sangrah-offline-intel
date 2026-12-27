# P5-04 — Audit log view

## Algorithm
1. `listAudit(q)` reads the append-only `audit` table newest first, with optional filters: action prefix (`entry`, `link`, `report`…), date range, and `before` (an id) for paging.
2. A `LEFT JOIN entry` adds the S No when the row is about an entry, so a line reads "Entry edited · SGR0004".
3. The view groups rows by day, maps action codes to plain labels, and pulls one line of context from the JSON `detail` (file path, list item, link pair).
4. "Load older" asks for 100 more with `before` = the last id shown. Times are stored in UTC and shown in local time.

## Files changed
| File | Change |
|---|---|
| `src/main/db.ts` | listAudit, AuditQuery |
| `src/main/index.ts` | `audit:list` IPC |
| `src/preload/index.ts` | `api.audit`, AuditRow |
| `src/renderer/views/Audit.tsx` | view |
| `src/renderer/App.tsx` | sidebar button above Settings |

## Key function
```ts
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
```
`src/main/db.ts`

## How to debug
- Check: `tests/foundation.test.ts` (action filter + paging).
- A new action with no label shows its raw code: add it to `LABEL` in `Audit.tsx`.

## Fix: "entries undefined and undefined" (0d6b5ce)
- Linking selected entries stores `{ ids }` in the audit detail, one link stores `{ a, b }`; `note()` in `Audit.tsx` only read `a`/`b`. It now lists either.
- Restored entries read "Entry restored" instead of the raw action name.
