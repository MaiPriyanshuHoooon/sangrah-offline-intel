# P8-25 — Faster word search (army)

**What:** a word search asked the word index again for every entry. 20,000 entries: 2.4 s before, 25 ms after.

## Algorithm
1. Matches and their rank are collected once (`MATERIALIZED`).
2. Entries are joined to that list.

## Files changed
| File | Change |
|---|---|
| `src/main/entries.ts` | `searchEntries` |

## Key function
```ts
export function searchEntries(db: DB, f: Filter = {}) {
  const { sql, args, q } = filterSql(f)
  if (!q) return db.prepare(`${SELECT}${sql} ORDER BY e.date DESC, e.id DESC LIMIT 500`).all(...args)
  // Rank in one FTS pass (joined), not one FTS query per row.
  // LEFT JOIN keeps S No / place hits; their null rank sorts them first.
  // MATERIALIZED: ask the word index once, not again for every row.
  const ranked = 'WITH f AS MATERIALIZED (SELECT rowid fid, rank frank FROM entry_fts WHERE entry_fts MATCH ?) ' + SELECT.replace('FROM entry e', 'FROM entry e LEFT JOIN f ON f.fid = e.id')
  return withFileHits(db, db.prepare(`${ranked}${sql} ORDER BY f.frank, e.date DESC, e.id DESC LIMIT 500`).all(q, ...args) as { id: number; attachment_count: number }[], q)
}
```
`src/main/entries.ts:158`

## How to debug
- `EXPLAIN QUERY PLAN` must not show `SCAN entry_fts ... LEFT-JOIN`
- check: `npm run perf`
