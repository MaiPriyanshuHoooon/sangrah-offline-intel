# P6-04 — SPOTREP, INTREP, source grading, grid ref

**What:** two signal-style report formats, Admiralty A–F/1–6 grading on entries, and an MGRS grid ref worked out from the location.

## Algorithm
1. `entry.grading` (migration `ALTER TABLE entry ADD COLUMN grading`) holds e.g. `B2`; validated by `/^[A-F][1-6]$/`.
2. Grid ref: the typed one wins, else `mgrs(lat, lon)` of the entry's location (WGS84 → UTM → 100 km square letters).
3. SPOTREP = one message per entry: PRECEDENCE/DTG/FROM/TO/INFO/SUBJ header, then 7 numbered paras.
4. INTREP = one message: period, summary, inputs table (with GR and grading), linked inputs, assessment, recommendations.
5. Scope can be cut by categories: `category_ids` → `e.category_id IN (SELECT value FROM json_each(?))`.

## Files changed
| File | Change |
|---|---|
| `src/shared/mgrs.ts` | new: lat/long → MGRS |
| `src/shared/validate.ts` | grading check, `gradingText` |
| `src/main/reports.ts` | spotrep / intrep templates, msg header, assessment and recommendations paras |
| `src/main/entries.ts` | grading column, lat/lon in SELECT, `category_ids` filter |
| `src/main/db.ts` | grading migration |
| `src/renderer/views/EntryForm.tsx`, `Inspector.tsx` | grading select, auto grid ref |

## Key function
```ts
export function mgrs(lat: number, lon: number, digits = 4): string {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2)
  const zone = Math.floor((lon + 180) / 6) + 1, lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180
  const p = lat * Math.PI / 180, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p)
  const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = c * (lon * Math.PI / 180 - lon0)
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p))
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
  let y = k0 * (M + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
  if (lat < 0) y += 1e7
  const band = 'CDEFGHJKLMNPQRSTUVWXX'[Math.floor((lat + 80) / 8)]
  const set = zone % 3, col = ['STUVWXYZ', 'ABCDEFGH', 'JKLMNPQR'][set][Math.floor(x / 1e5) - 1]
  const row = 'ABCDEFGHJKLMNPQRSTUV'[(Math.floor(y / 1e5) + (zone % 2 ? 0 : 5)) % 20]
  const cut = (v: number) => String(Math.floor((v % 1e5) / 10 ** (5 - digits))).padStart(digits, '0')
  return `${zone}${band} ${col}${row} ${cut(x)} ${cut(y)}`
}
```
`src/shared/mgrs.ts:3`

## How to debug
- Compare `mgrs()` with a known point: Eiffel Tower `31U DQ 48252 11954`.
- `tests/foundation.test.ts` checks MGRS, the SPOTREP output and the category filter.
