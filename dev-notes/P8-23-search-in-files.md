# P8-23 — Search inside attachments

**What:** the search box also finds words in attached files. Both editions.

## Algorithm
1. `attachment_fts` indexes the text, the file name and the numbers in one spelling; triggers keep it current.
2. The entry filter gets one more OR: entries with a matching file.
3. A row that matched in a file shows the file name and the words around the match.

## Files changed
| File | Change |
|---|---|
| `src/main/attachments.ts` | `IN_FILES`, `withFileHits` |
| `src/main/entries.ts, src/police/entries.ts` | filter and rows |
| `src/renderer/views/Register.tsx, src/police/views/parts.tsx` | show the match |

## Key function
```ts
export function withFileHits<T extends { id: number; attachment_count: number }>(db: DB, rows: T[], q?: string) {
  if (!q || !rows.some((r) => r.attachment_count)) return rows
  const hits = new Map((db.prepare(`SELECT a.entry_id, a.name || ': ' || replace(snippet(attachment_fts, -1, '', '', '…', 8), char(10), ' ') hit
    FROM attachment_fts JOIN attachment a ON a.id = attachment_fts.rowid WHERE attachment_fts MATCH ? ORDER BY rank DESC LIMIT 2000`).all(q) as { entry_id: number; hit: string }[]).map((h) => [h.entry_id, h.hit]))
  return rows.map((r) => (hits.has(r.id) ? { ...r, file_hit: hits.get(r.id) } : r))
}
```
`src/main/attachments.ts:74`

## How to debug
- rebuild the index: `INSERT INTO attachment_fts(attachment_fts) VALUES ('rebuild')`
- check: `tests/police.test.ts` (police files)
