# P5-03 — Timeline view

**What:** `api.timeline(filter)` returns entries in date order grouped by day, each with its links, for the profile timeline tab and the timeline beside the map.

## Algorithm
1. Entries: `searchEntries(filter)` (max 500), re-sorted newest date first so word search (ranked by bm25) still reads as a timeline. A profile's timeline is the profile's filter, e.g. `{ location_id: 2 }`.
2. Links: `listLinks({ status, entry_ids })` for `confirmed` and then `possible` pairs touching those entries (rejected and later are left out). Each pair is filed under both of its entries as `{ id, sno, status, why }` of the other entry.
3. Group: walk the sorted list and start a new `{ date, entries }` bucket whenever the date changes.

## Files changed
| File | Change |
|---|---|
| `src/main/insight.ts` | timeline |
| `src/main/index.ts` | insight:timeline |
| `src/preload/index.ts` | timeline, TimelineDay, TimelineLink |
| `tests/foundation.test.ts` | dashboard and profiles test: timeline checks |

## Key function
```ts
export function timeline(db: DB, f: Filter = {}) {
  const entries = (searchEntries(db, f) as { id: number; date: string }[]).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const ids = entries.map((e) => e.id), byEntry = new Map<number, { id: number; sno: string; status: string; why: string }[]>()
  for (const status of ['confirmed', 'possible'] as const) {
    for (const p of listLinks(db, { status, entry_ids: ids, limit: 5000 })) {
      for (const [me, other] of [[p.a, p.b], [p.b, p.a]]) byEntry.set(me.id, [...(byEntry.get(me.id) ?? []), { id: other.id, sno: other.sno, status: p.status, why: p.why }])
    }
  }
  const days: { date: string; entries: (typeof entries[number] & { links: NonNullable<ReturnType<typeof byEntry.get>> })[] }[] = []
  for (const e of entries) {
    if (days.at(-1)?.date !== e.date) days.push({ date: e.date, entries: [] })
    days.at(-1)!.entries.push({ ...e, links: byEntry.get(e.id) ?? [] })
  }
  return days
}
```
`src/main/insight.ts:115`

## How to debug
- `await api.timeline({ location_id: 2 })` in DevTools.
- An entry shows no links? Check `listLinks({ entry_id })`: a link to a deleted entry is hidden on purpose.
- Check: `tests/foundation.test.ts` › dashboard and profiles (day grouping, confirmed link on both sides).
