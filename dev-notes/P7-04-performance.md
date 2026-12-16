# P7-04 — Performance check with 100k seeded entries

**What:** `npm run perf [-- N]` seeds N entries (default 100,000) into a temp encrypted DB, times the main backend calls and prints a table; NFR-03 asks for search under 300 ms at 100k.

## Algorithm
1. Temp folder + `openDb` (real SQLCipher, real migrations and seed lists).
2. Seed in one transaction with direct INSERTs (FTS triggers still run): dates spread over 730 days, random location / formation / arms / category, 6–11 words drawn from 6 common words and 600 rare ones, 10 % High priority, ¼ with a tag, ⅔ with a source, half with an appointment. Uses mulberry32 with a fixed seed so runs compare (a plain LCG's low bits repeat and skewed the spread).
3. `time(name, fn, runs)`: one warm-up call, then the median of `runs` (default 5).
4. Runs the rules for the 200 newest entries to give the review queue realistic volume, then times dashboard, profiles, timeline, report HTML / Excel and a `VACUUM INTO` backup.

## Files changed
| File | Change |
|---|---|
| `scripts/perf.ts` | new: seed + timings |
| `package.json` | `perf` script |
| `tsconfig.json` | type-check `scripts/` |
| `src/main/entries.ts` | word search ranks in one FTS pass (join) instead of one FTS query per row |
| `src/main/links.ts` | `link_min`: a pair needs 2+ rules |
| `src/main/db.ts` | migration 4: `link_min` = 2, partial indexes `entry(location_id, date)` and `entry(formation_id, date)` on live entries |
| `tests/foundation.test.ts` | links test: a pair with one rule (same arms only) is not stored |

## Key function
```ts
const time = (name: string, fn: () => unknown, runs = 5) => {
  fn() // warm the page cache
  const ms: number[] = []
  let out: unknown
  for (let i = 0; i < runs; i++) { const a = performance.now(); out = fn(); ms.push(performance.now() - a) }
  ms.sort((x, y) => x - y)
  console.error(name, ms[Math.floor(runs / 2)].toFixed(1)) // progress
  rows.push([name, ms[Math.floor(runs / 2)], Array.isArray(out) ? `${out.length} rows` : ''])
}
```
`scripts/perf.ts:47`

## How to debug
- `npm run perf -- 10000` for a quick run. Progress lines go to stderr.
- Something got slower? `EXPLAIN QUERY PLAN` on the query. An index on `link(status)` was tried and dropped: the planner used it for the per-row 'has a possible link' EXISTS and scanned every possible link (formation profile 20 → 490 ms at 10k).
- Numbers are from a shared cloud container and vary ±50 % between runs. Re-run on the i7 workstation / Windows VM for the real figures.

## Results (100,000 entries)

Machine: cloud container, 4 vCPU Intel Xeon @ 2.30 GHz, Node 22.23, Linux. Seed: 3.6 s.

| Operation | Median ms | Result |
|---|---:|---|
| search: no filter (newest 500) | 2.7 | 500 rows |
| search: words "movement ridge" | 126.7 | 500 rows |
| search: formation tree (Northern Command) | 59.8 | 500 rows |
| search: location + date range (90 days) | 1.4 | 403 rows |
| search: words + formation + dates | 73.0 | 500 rows |
| save entry (validate + duplicate check) | 0.4 |  |
| link rules for one saved entry | 4.9 | 32 rows |
| link rules for 200 newest entries (total) | 11434.8 | 16371 link rows |
| links: review queue (200 pairs) | 19.4 | 200 rows |
| dashboard | 692.0 |  |
| profile: location | 18.1 |  |
| profile: formation (Northern Command tree) | 492.9 |  |
| timeline: location | 8.8 | 112 rows |
| report: data + HTML (1 location, 30 days) | 6.2 |  |
| report: Excel (same) | 11.7 |  |
| backup (VACUUM INTO) | 287.1 |  |

**NFR-03 (search < 300 ms at 100k): met.** The slowest search is word search at ≈ 80–130 ms.

### What the first run found and what changed
| Problem | At | Before | After | Fix |
|---|---|---:|---:|---|
| Word search ran the FTS query again for each result row to rank it | 10k | 1,524 ms | 6.6 ms | join the FTS matches once, `ORDER BY f.frank` |
| ~100 possible links per saved entry at 10k (~1,000 at 100k): one weak shared fact (same arms, or a Command-level formation tree) linked almost everything in the week | 10k | 101 pairs / save | 3–7 | `link_min` = 2 rules per pair (setting) |
| Most reported / profile `GROUP BY` read the whole table | 100k | dashboard 437 ms, location profile 137 ms | 213 ms, 18 ms | partial covering indexes on live entries |

### Still slow-ish (not NFR-03, but worth watching)
- **Dashboard ≈ 0.2–0.7 s** at 100k: three all-time GROUP BYs + rising + the duplicate scan. Fine for a page load; cache it or count incrementally if it grows toward 1M.
- **Profile of a whole Command ≈ 0.3–0.5 s**: Northern Command covers ~60 % of all entries, so it aggregates ~60k rows six ways. A location / Bde profile is ~20 ms.
- **Formation-tree search 2 → 60 ms** after the formation index: the planner now picks that index and sorts instead of walking by date. Still far under 300 ms.
- **Link rules on save ≈ 5–60 ms** depending on how busy the ±7-day window is.
