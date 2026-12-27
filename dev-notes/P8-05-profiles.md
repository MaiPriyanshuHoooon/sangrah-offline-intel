# P8-05 — Profiles

**What:** Everything recorded about one person, gang, place, phone, vehicle, account or station.

## Algorithm
1. One filter per kind (`profileFilter`) feeds the entries, timeline and report.
2. Seen with = other details on the same entries, most frequent first.
3. Alias, status, cases, review date and name masking are edited here.

## Files changed
| File | Change |
|---|---|
| `src/police/insight.ts` | profile query |
| `src/police/profiles.ts` | kinds and filter |
| `src/police/views/Profile.tsx` | screen |

## Key function
```ts
export function profile(db: DB, kind: Kind, id: number) {
  const f = profileFilter(kind, id), { sql, args } = filterSql(f), isEntity = (ENTITY_KINDS as string[]).includes(kind)
  const x = (isEntity ? db.prepare('SELECT * FROM entity WHERE id = ? AND kind = ?').get(id, kind) : kind === 'location' || kind === 'station' ? db.prepare(`SELECT id, name FROM ${kind} WHERE id = ?`).get(id) : undefined) as { id: number; name: string } | undefined
  if (!x) throw new Error('Not found.')
  const entries = searchEntries(db, f), ids = entries.map((e) => e.id)
  const head = db.prepare(`SELECT count(*) total, min(e.date) first, max(e.date) last FROM entry e WHERE ${LIVE}${sql}`).get(...args) as { total: number; first: string | null; last: string | null }
  // Seen with: every other shared detail on these entries, most often first.
  const seen = new Map<number, { id: number; kind: EntityKind; name: string; n: number }>()
  for (const e of entries) for (const y of entitiesOf(e)) if (!(isEntity && y.id === id)) seen.set(y.id, { id: y.id, kind: y.kind, name: y.name, n: (seen.get(y.id)?.n ?? 0) + 1 })
  const roles = [...new Set(entries.flatMap((e) => entitiesOf(e).filter((y) => y.id === id && y.role).map((y) => y.role!)))]
  const tally = (g: (e: PEntry) => string | null) => { const m = new Map<string, number>(); for (const e of entries) { const k = g(e); if (k) m.set(k, (m.get(k) ?? 0) + 1) } return [...m].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) }
  return {
    kind, id, name: x.name, entity: isEntity ? (x as EntityRow) : null, ...head, roles,
    seen: [...seen.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)), by_category: tally((e) => e.category), by_location: tally((e) => e.location),
    entries, links: listLinks(db, { status: 'confirmed', entry_ids: ids }), open_actions: ids.length ? listActions(db, { state: 'open', entry_ids: ids }).length : 0
  }
}
```
`src/police/insight.ts:51`

## How to debug
- A district shows its stations' entries: see `station_id` in `filterSql`.
- the check that covers it: `tests/police.test.ts`
