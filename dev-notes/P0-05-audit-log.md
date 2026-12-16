# P0-05 — Append-only audit log

## Algorithm
1. `audit` table + triggers that RAISE on any UPDATE or DELETE, so even direct SQL can't rewrite history.
2. `audit()` helper inserts action, entity, id and JSON detail.

## Files changed
| File | Change |
|---|---|
| `src/main/db.ts` | audit table, triggers, audit() |

## Key function
```ts
export function audit(db: Database.Database, action: string, entity?: string, entityId?: number, detail?: unknown) {
  db.prepare('INSERT INTO audit (action, entity, entity_id, detail) VALUES (?,?,?,?)')
    .run(action, entity ?? null, entityId ?? null, detail === undefined ? null : JSON.stringify(detail))
}
```
`src/main/db.ts:58`

## How to debug
- Check: `tests/foundation.test.ts` (update/delete must throw 'append-only').
