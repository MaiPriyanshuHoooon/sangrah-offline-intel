# P8-06 — Actions and dashboard

**What:** Work assigned on entries, its results, and the overview.

## Algorithm
1. An action has a task, team, due date and result.
2. Overdue = open and the due date is before today; worked out on reading, never stored.
3. The dashboard counts live entries only.

## Files changed
| File | Change |
|---|---|
| `src/police/views/Actions.tsx` | assign, close, reopen |
| `src/police/views/Dashboard.tsx` | two tabs |
| `src/police/insight.ts` | counts |

## Key function
```ts
export function closeAction(db: DB, id: number, result: string | null, outcome = '') {
  const a = db.prepare('SELECT entry_id, task FROM action WHERE id = ?').get(id) as { entry_id: number; task: string } | undefined
  if (!a) throw new Error('No such action.')
  db.prepare('UPDATE action SET result = ?, outcome = ?, closed_on = ? WHERE id = ?').run(result, outcome.trim().slice(0, 500) || null, result ? today() : null, id)
  audit(db, result ? 'action_close' : 'action_reopen', 'entry', a.entry_id, { name: result ? `${a.task}: ${result}` : a.task })
}
```
`src/police/entries.ts:215`

## How to debug
- Count looks wrong: run the same SQL with `LIVE` from `entries.ts`.
- the check that covers it: `tests/police.test.ts`
