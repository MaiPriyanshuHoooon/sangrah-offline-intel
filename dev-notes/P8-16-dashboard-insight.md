# P8-16 — Dashboard layout and insight cards

**What:** Links to review fills the right side; two cards show what is rising and what crosses station limits.

## Algorithm
1. Rising: a person, gang, number or place in 2 or more entries this week, above its weekly average of the 4 weeks before. Biggest jump first; "new" = nothing in those 4 weeks.
2. Seen in more than one station: the same person, gang, phone, vehicle or account on entries of 2 or more police stations, all time.
3. Both cards open the profile on click.
4. Entries per day and Due for review were removed; the due count is in the line under the title.

## Files changed
| File | Change |
|---|---|
| `src/police/insight.ts` | `rising`, `across` |
| `src/police/views/Dashboard.tsx` | layout, two cards |
| `src/renderer/theme.css` | `.p-dash`, `.p-cat` |

## Key function
Part of `dashboard()`:
```ts
  // Rising: 2 or more entries this week, above the weekly average of the 4 weeks before; w0–w4 = entries per week, oldest first.
  const weeks = [0, 1, 2, 3, 4].map((i) => `sum(e.date BETWEEN '${addDays(d35, i * 7)}' AND '${addDays(d35, i * 7 + 6)}') w${i}`).join(', ')
  type Rise = { kind: Kind; id: number; name: string; w0: number; w1: number; w2: number; w3: number; w4: number }
  const rising = (db.prepare(`SELECT x.kind, x.id, x.name, ${weeks} FROM entry e JOIN entry_entity ee ON ee.entry_id = e.id JOIN entity x ON x.id = ee.entity_id WHERE ${LIVE} AND e.date BETWEEN ? AND ? GROUP BY x.id HAVING w4 >= 2
    UNION ALL SELECT 'location', x.id, x.name, ${weeks} FROM entry e JOIN location x ON x.id = e.location_id WHERE ${LIVE} AND e.date BETWEEN ? AND ? GROUP BY x.id HAVING w4 >= 2`).all(d35, now, d35, now) as Rise[])
    .map((r) => { const weekly = [r.w0, r.w1, r.w2, r.w3, r.w4], avg = (r.w0 + r.w1 + r.w2 + r.w3) / 4; return { kind: r.kind, id: r.id, name: r.name, week: r.w4, avg, weekly, pct: avg ? Math.round((r.w4 / avg - 1) * 100) : null } })
    .filter((r) => r.week > r.avg).sort((a, b) => b.week - b.avg - (a.week - a.avg) || a.name.localeCompare(b.name)).slice(0, 8)
  // One person, gang or number recorded under two or more police stations: no single station would see it.
  const across = db.prepare(`SELECT x.kind, x.id, x.name, count(DISTINCT e.station_id) stations, count(*) n, max(e.date) last, group_concat(DISTINCT s.name) names FROM entry e JOIN entry_entity ee ON ee.entry_id = e.id JOIN entity x ON x.id = ee.entity_id JOIN station s ON s.id = e.station_id
    WHERE ${LIVE} GROUP BY x.id HAVING stations >= 2 ORDER BY stations DESC, n DESC, last DESC LIMIT 8`).all() as { kind: EntityKind; id: number; name: string; stations: number; n: number; last: string; names: string }[]
```
`src/police/insight.ts:22`

## How to debug
- A name is missing from Rising: it needs 2 entries dated in the last 7 days.
- A name is missing from the station card: check that its entries have a police station set.
- Links below instead of beside: the page is narrower than 740 px.
- the check that covers it: `tests/police.test.ts`
