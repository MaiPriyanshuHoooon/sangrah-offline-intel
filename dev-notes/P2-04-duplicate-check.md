# P2-04 — Duplicate check on save

## Algorithm
1. Candidates: live entries dated within ±1 day (SQL `date(?, '±1 day')`).
2. Keep those at the same location, or within 1 km by haversine on the location lat/lon.
3. Keep those whose input is ≥ 80 % alike: Jaccard of character trigrams (shared 3-letter pieces ÷ all pieces).
4. If any remain, save is refused with the list; the form shows them with '% alike' and 'Save anyway' (sends `force`). Editing any field hides the warning.

## Files changed
| File | Change |
|---|---|
| `src/main/entries.ts` | similarity, findDuplicates, createEntry/updateEntry force |
| `src/renderer/views/EntryForm.tsx` | warning card |

## Key function
```ts
export function findDuplicates(db: DB, d: Draft, excludeId = 0) {
  const here = db.prepare('SELECT lat, lon FROM location WHERE id = ?').get(d.location_id) as { lat: number | null; lon: number | null } | undefined
  const rows = db.prepare(`SELECT e.id, e.sno, e.date, e.input, e.location_id, l.name location, l.lat, l.lon FROM entry e
    LEFT JOIN location l ON l.id = e.location_id
    WHERE e.deleted_at IS NULL AND e.id != ? AND e.date BETWEEN date(?, '-1 day') AND date(?, '+1 day')`).all(excludeId, d.date, d.date) as Cand[]
  const near = (r: Cand) => r.location_id === d.location_id ||
    (here?.lat != null && here.lon != null && r.lat != null && r.lon != null && km(here as never, r as never) <= 1)
  return rows.filter((r) => near(r) && similarity(r.input, d.input) >= 0.8)
    .map((r) => ({ id: r.id, sno: r.sno, date: r.date, location: r.location, input: r.input, score: Math.round(similarity(r.input, d.input) * 100) }))
}
```
`src/main/entries.ts:141`

## How to debug
- Check: `tests/foundation.test.ts` (2nd identical entry is flagged; force saves it; 4 days later is not flagged).
- Tune the 0.8 / 1 km / ±1 day thresholds here if the unit wants looser matching.
