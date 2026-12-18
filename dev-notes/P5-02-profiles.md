# P5-02 — Profile pages

**What:** `api.profile(kind, id)` returns everything the option 6 profile page and its inspector show for one location, formation or appointment.

## Algorithm
1. A profile is just a search filter: `{ location_id }`, `{ formation_id }` (with every sub-formation, like search) or `{ appointment_id }`. `filterSql()` (pulled out of `searchEntries`) turns it into `AND …` clauses.
2. Header (one query): total, first / last date, average strength (1 decimal), High priority count, entries with a confirmed link.
3. Splits: `GROUP BY` category, location, formation (full path) and appointment over the same filter, biggest first. These give 'Top category', 'Formations seen', 'Appointments' and the key facts.
4. Entries: `searchEntries(filter)`, newest first, max 500, each with its `link` state.
5. Linked entries: confirmed pairs that touch any entry of the profile: `listLinks({ status: 'confirmed', entry_ids })`, where the ids go in as one JSON parameter read with `json_each`.

## Files changed
| File | Change |
|---|---|
| `src/main/insight.ts` | profileFilter, profile |
| `src/main/entries.ts` | filterSql (pulled out of searchEntries) |
| `src/main/links.ts` | listLinks `entry_ids` |
| `src/main/index.ts` | insight:profile |
| `src/preload/index.ts` | profile, Profile, ProfileKind |
| `tests/foundation.test.ts` | dashboard and profiles test |

## Key function
```ts
export function profile(db: DB, kind: Kind, id: number) {
  if (!(kind in DIM)) throw new Error('Unknown profile type.')
  const f = profileFilter(kind, id), { sql, args } = filterSql(f), live = `e.deleted_at IS NULL${sql}`
  const paths = formationPaths(db)
  const name = kind === 'formation' ? paths.get(id) : (db.prepare(`SELECT name FROM ${kind} WHERE id = ?`).get(id) as { name: string } | undefined)?.name
  if (!name) throw new Error('Not found.')
  const head = db.prepare(`SELECT count(*) total, min(e.date) first, max(e.date) last, round(avg(e.strength), 1) avg_strength,
    coalesce(sum(e.priority = 'High'), 0) high, coalesce(sum(${linkedWith('confirmed')}), 0) linked FROM entry e WHERE ${live}`).get(...args) as { total: number; first: string | null; last: string | null; avg_strength: number | null; high: number; linked: number }
  const by = (d: { from: string; key: string; name: string }, k?: Kind) => (db.prepare(`SELECT ${d.key} id, ${d.name} name, count(*) n FROM ${d.from}
    WHERE ${live} GROUP BY 1 ORDER BY n DESC, name`).all(...args) as { id: number; name: string; n: number }[]).map((r) => k === 'formation' ? { ...r, name: paths.get(r.id)! } : r)
  const ids = (db.prepare(`SELECT e.id FROM entry e WHERE ${live}`).all(...args) as { id: number }[]).map((r) => r.id)
  return {
    kind, id, name, ...head,
    by_category: by(CATEGORY), by_location: by(DIM.location), by_formation: by(DIM.formation, 'formation'), by_appointment: by(DIM.appointment),
    entries: searchEntries(db, f),
    links: listLinks(db, { status: 'confirmed', entry_ids: ids })
  }
}
```
`src/main/insight.ts:95`

## How to debug
- `await api.profile('location', 2)` in DevTools.
- Counts differ from search? Both use `filterSql`, so compare `searchEntries(profileFilter(kind, id))`.
- Check: `tests/foundation.test.ts` › dashboard and profiles.

## Update: pick to zoom
- Click a timeline/entry row → `sel`; MiniMap zooms to that place (`W/24` box), other pins fade (`.focusing`). Hover does the fade too.
- Details open from the map card's Details button or a double-click; with the floating panel open the profile page takes a 340 px right margin so the map isn't covered.
- Picker options are sorted by report count (from `search({})`) and the profile opens on the busiest one, so it never starts on an empty seeded city.
