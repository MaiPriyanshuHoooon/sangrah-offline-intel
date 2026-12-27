# P8-02 — Police register and entry form

**What:** Police entry with category fields, people and numbers, drafts and an action.

## Algorithm
1. The form and the main process run the same `validate`.
2. A phone, vehicle or account is turned into one spelling (`keyOf`), so the same number is stored once.
3. A draft may be incomplete and stays out of lists, links and totals. A saved entry can't become a draft again.
4. The station fills itself in when the place lies inside loaded station limits.

## Files changed
| File | Change |
|---|---|
| `src/police/schema.ts` | tables |
| `src/police/shared.ts` | fields, formats, validation |
| `src/police/entries.ts` | save, search, actions |
| `src/police/views/EntryForm.tsx` | form |

## Key function
```ts
export function createEntry(db: DB, d: PDraft, force = false) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  const duplicates = force || d.draft ? [] : findDuplicates(db, d)
  if (duplicates.length) return { ok: false as const, errors, duplicates }
  return db.transaction(() => {
    const sno = nextSno(db)
    const id = Number(db.prepare(`INSERT INTO entry (sno, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})`).run(sno, ...row(db, d)).lastInsertRowid)
    setEntities(db, id, d.entities)
    audit(db, d.draft ? 'entry_draft' : 'entry_add', 'entry', id, { sno })
    if (d.action?.task?.trim()) addAction(db, id, d.action)
    return { ok: true as const, id, sno }
  })()
}
```
`src/police/entries.ts:103`

## How to debug
- Number refused: log `keyOf(kind, value)`; empty means wrong format.
- Entry missing from the list: check `draft` and `deleted_at`.
- the check that covers it: `tests/police.test.ts`
