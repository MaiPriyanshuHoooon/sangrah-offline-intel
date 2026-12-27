# P5-01 — Dashboard

**What:** One call (`api.dashboard()`) returns every number and list the option 6 dashboard widgets show.

## Algorithm
1. Weeks are rolling: this week = today-6 … today, last week = today-13 … today-7 (by entry `date`, local today).
2. Stats: `entries {total, week, last_week}`; `links {total, week, last_week}` = pairs still `possible`, each dated by its newer entry; `duplicates {week, last_week}`.
3. Duplicates: one pass over the last 14 days (+1 day) sorted by date; for each entry, look ahead while the date is ≤ +1 day; a pair counts if `near()` (same location or ≤ 1 km) and `similarity()` ≥ 0.8, which is the same test as `findDuplicates`.
4. Latest: `listEntries(top)`. Every entry row now carries `link`: `linked` (has a confirmed link), `pending` (has a possible one) or `none`.
5. Most reported: `GROUP BY` location / formation / appointment over live entries, all-time count + `sum(date >= week start)`. Formations show the full path (`Northern Command / XIV Corps / 3 Div`).
6. Rising: over the last 35 days, `week` = this week's count, `avg` = the 4 earlier weeks ÷ 4; keep week ≥ 3 and week > avg; `pct` = week/avg − 1 (null if avg 0, sorted first). Top 6, each with 35 daily counts (`daily`) for the sparkline.
7. Gone quiet: locations with avg ≥ 1 input / week in the 28 days before the gap, and none in the last `quietDays` (3/5/7 in the mockup). Returns avg, last date, days since.
8. High priority, not yet linked: `priority = 'High'` without a confirmed link: count + newest 6.
9. `last_backup` comes from the `setting` row that P7-01 writes.

## Files changed
| File | Change |
|---|---|
| `src/main/insight.ts` | new: addDays, formationPaths, duplicateDates, dashboard |
| `src/main/entries.ts` | `link` column on every entry row, linkedWith, near (shared with findDuplicates), export SELECT |
| `src/main/index.ts` | insight:dashboard |
| `src/preload/index.ts` | dashboard, Dashboard type, Entry.link |
| `tests/foundation.test.ts` | dashboard test |

## Key function
```ts
export function dashboard(db: DB, o: { now?: string; top?: number; quietDays?: number } = {}) {
  const now = o.now ?? today(), top = o.top ?? 8, w0 = addDays(now, -6), l0 = addDays(now, -13), live = 'e.deleted_at IS NULL'
  const one = (sql: string, ...a: unknown[]) => (db.prepare(sql).get(...a) as { n: number }).n
  const count = (from: string, to: string) => one(`SELECT count(*) n FROM entry e WHERE ${live} AND e.date BETWEEN ? AND ?`, from, to)

  // Links waiting: pairs still 'possible', dated by their newer entry.
  const pend = `SELECT max(ea.date, eb.date) d FROM link k JOIN entry ea ON ea.id = k.a_id JOIN entry eb ON eb.id = k.b_id
    WHERE k.status = 'possible' AND ea.deleted_at IS NULL AND eb.deleted_at IS NULL GROUP BY k.a_id, k.b_id`
  const dup = duplicateDates(db, l0, now)
  const stats = {
    entries: { total: one(`SELECT count(*) n FROM entry e WHERE ${live}`), week: count(w0, now), last_week: count(l0, addDays(w0, -1)) },
    links: { total: one(`SELECT count(*) n FROM (${pend})`), week: one(`SELECT count(*) n FROM (${pend}) WHERE d >= ?`, w0), last_week: one(`SELECT count(*) n FROM (${pend}) WHERE d BETWEEN ? AND ?`, l0, addDays(w0, -1)) },
    duplicates: { week: dup.filter((d) => d >= w0).length, last_week: dup.filter((d) => d < w0).length }
  }

  // Most reported: all time, plus this week's count beside it.
  const paths = formationPaths(db)
  const most = (k: Kind) => (db.prepare(`SELECT ${DIM[k].key} id, ${DIM[k].name} name, count(*) total, sum(e.date >= ?) week FROM ${DIM[k].from}
    WHERE ${live} GROUP BY 1 ORDER BY total DESC, name LIMIT ?`).all(w0, top) as { id: number; name: string; total: number; week: number }[])
    .map((r) => k === 'formation' ? { ...r, name: paths.get(r.id)! } : r)

  // Rising: this week above the weekly average of the 4 weeks before it (and at least 3), with 35 daily counts for a sparkline.
  const d35 = addDays(now, -34)
  const rising = (['location', 'formation', 'appointment'] as Kind[]).flatMap((k) =>
    (db.prepare(`SELECT ${DIM[k].key} id, ${DIM[k].name} name, sum(e.date >= ?) week, sum(e.date < ?) / 4.0 avg FROM ${DIM[k].from}
      WHERE ${live} AND e.date >= ? GROUP BY 1 HAVING week >= 3 AND week > avg`).all(w0, w0, d35) as { id: number; name: string; week: number; avg: number }[])
      .map((r) => ({ kind: k, ...r, name: k === 'formation' ? paths.get(r.id)! : r.name, pct: r.avg ? Math.round((r.week / r.avg - 1) * 100) : null })))
    .sort((a, b) => (b.pct ?? Infinity) - (a.pct ?? Infinity) || b.week - a.week).slice(0, 6)
    .map((r) => {
      const byDay = new Map((db.prepare(`SELECT e.date d, count(*) n FROM ${DIM[r.kind].from} WHERE ${live} AND ${DIM[r.kind].key} = ? AND e.date >= ? GROUP BY e.date`).all(r.id, d35) as { d: string; n: number }[]).map((x) => [x.d, x.n]))
      return { ...r, daily: Array.from({ length: 35 }, (_, i) => byDay.get(addDays(d35, i)) ?? 0) }
    })

  // Gone quiet: locations averaging 1+ input a week in the 4 weeks before the gap, and none in the last quietDays.
  const qd = o.quietDays ?? 3, gap = addDays(now, -(qd - 1)), q0 = addDays(gap, -28)
  const quiet = (db.prepare(`SELECT e.location_id id, x.name name, sum(e.date < ?) / 4.0 avg, max(e.date) last FROM ${DIM.location.from}
    WHERE ${live} AND e.date >= ? GROUP BY 1 HAVING avg >= 1 AND last < ? ORDER BY avg DESC LIMIT ?`).all(gap, q0, gap, top) as { id: number; name: string; avg: number; last: string }[])
    .map((r) => ({ ...r, days: Math.round((Date.parse(now) - Date.parse(r.last)) / 864e5) }))

  const hp = `${live} AND e.priority = 'High' AND NOT ${linkedWith('confirmed')}`
  return {
    now, stats, latest: listEntries(db, top),
    most: { location: most('location'), formation: most('formation'), appointment: most('appointment') },
    rising, quiet,
    high_unlinked: { count: one(`SELECT count(*) n FROM entry e WHERE ${hp}`), entries: db.prepare(`${SELECT} AND ${hp} ORDER BY e.date DESC, e.id DESC LIMIT 6`).all() },
    last_backup: (db.prepare(`SELECT value FROM setting WHERE key = 'last_backup'`).get() as { value: string } | undefined)?.value ?? null
  }
}
```
`src/main/insight.ts:41`

## How to debug
- Pass `now` to `dashboard(db, { now: '2026-12-16' })` to replay a given day.
- Numbers look off by a day? Weeks use the local date from `today()`; `addDays` works in UTC on plain dates.
- Check: `tests/foundation.test.ts` › dashboard.

## Update: layout D (queue + feed)
- Chosen from `design/mockups/dashboard-options` (option D). Done in CSS grid areas only, no JSX moves: `"stats stats links" / "rising most links" / "latest latest links" / "quiet hipri hipri"` when the main container is ≥ 980 px.
- Links queue fills the three rows without stretching them: `height:0; min-height:100%` on the grid item, list scrolls inside.
- The "Links to review" figure tile became "Gone quiet" (count + first names); the queue header already shows the review count.

- Top search on the Dashboard stays there: Latest entries becomes "Matches for …" and Links to review keeps only pairs touching a match.

## Fix: Rising activity card (b40c3d5)
- Cause: `.ins .nm` was an inline span, so `text-overflow` never applied and long formation paths ran over the sparkline and %. The grid also stretched rows when there were few.
- Fix in the shared `.ins` styles (Gone quiet too): name and subtitle are blocks with an ellipsis, `align-content:start`, tighter rows, card height 260 px = 4 full rows.
- Formations show the last two levels (`3 Div / 102 Bde`); the full path is the tooltip.
- Debug: change a name to a long path in DevTools; it must cut with "…", never touch the chart.
