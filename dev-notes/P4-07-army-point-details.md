# P4-07 — Coordinates in the army edition

**What:** clicking the army map shows the place, latitude and longitude, and grid reference. Entry details show latitude and longitude.

## Algorithm
1. The click gives a map point, turned into latitude and longitude.
2. The nearest known place names it (P8-13, shared by both editions).
3. The army edition adds the MGRS grid reference under it.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/MapView.tsx` | grid reference line on the clicked point |
| `src/army/ui.tsx` | "Lat, long" row in entry details |

## Key function
```tsx
{!cfg.town && <tspan x={tx} dy="1.3em">{mgrs(found.lat, found.lon)}</tspan>}
```
`src/renderer/views/MapView.tsx:458`

## How to debug
- No label after a click: check `mark()` in `MapView.tsx`; a tool (Measure, Draw area) may be on.
- `mgrs` is covered in `tests/foundation.test.ts`
