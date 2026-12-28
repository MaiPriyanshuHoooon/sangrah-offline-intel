# P8-21 — Serial number by category

**What:** S No starts with the category: Narcotics → `NAR-0001`, HUMINT → `HUM-0001`. Both editions.

## Algorithm
1. Code = first three English letters of the category name, in capitals. A name with none gets `XXX`.
2. Number = highest number already used with that code, plus 1. Deleted entries still count, so a number is never reused.
3. Two categories with the same first three letters share one count, so numbers stay unique.
4. A police draft gets `DRA-0001`. Saving it to the register gives it the category number.
5. Changing the category of a saved entry keeps its number: it may already be quoted in a report.
6. Entries saved before this keep their `SGR` number.

## Files changed
| File | Change |
|---|---|
| `src/main/entries.ts` | `nextSno`, search without the dash |
| `src/police/entries.ts` | uses `nextSno`, new number when a draft is saved |
| `src/renderer/views/Register.tsx` | same-day order uses the id, not the S No |

## Key function
```ts
export function nextSno(db: DB, categoryId?: number | null) {
  const name = categoryId ? (db.prepare('SELECT name FROM category WHERE id = ?').get(categoryId) as { name: string } | undefined)?.name : 'Draft'
  const code = (name ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).padEnd(3, 'X') // XXX: a name with no English letters
  // The range '-' to '.' covers every "NAR-…", and lets the unique index answer.
  const last = db.prepare('SELECT max(CAST(substr(sno, 5) AS INTEGER)) n FROM entry WHERE sno >= ? AND sno < ?').get(`${code}-`, `${code}.`) as { n: number | null }
  return `${code}-${String((last.n ?? 0) + 1).padStart(4, '0')}`
}
```
`src/main/entries.ts:50`

## How to debug
- Wrong number: `SELECT sno FROM entry WHERE sno LIKE 'NAR-%' ORDER BY sno`
- checks: `tests/foundation.test.ts` (entries), `tests/police.test.ts` (police entry)
