# P1-02 — New entry form, 9 fields, auto S No

## Algorithm
1. `validate()` (shared by form and main) returns per-field errors: required lists, non-empty input, date not in the future (local date), strength a whole number ≥ 0.
2. The form shows errors only after the first Save, then re-checks on every keystroke (real-time feedback). A failed save shakes the card.
3. Main re-validates (never trusts the renderer), then in one transaction: S No = `SGR` + (MAX(id)+1) padded to 4, insert, appointments, audit.
4. Save button swaps text Save → Saving… → ✓ Saved (drawn tick).

## Files changed
| File | Change |
|---|---|
| `src/shared/validate.ts` | Draft type, validate, today |
| `src/main/entries.ts` | createEntry, updateEntry |
| `src/renderer/views/EntryForm.tsx` | form |

## Key function
```ts
export function createEntry(db: DB, d: Draft) {
  const errors = validate(d)
  if (Object.keys(errors).length) return { ok: false as const, errors }
  return db.transaction(() => {
    const sno = nextSno(db)
    const r = db.prepare(`INSERT INTO entry (sno, ${COLS.join(', ')}) VALUES (?, ${COLS.map(() => '?').join(', ')})`).run(sno, ...row(d))
    const id = Number(r.lastInsertRowid)
    setAppointments(db, id, d.appointment_ids)
    audit(db, 'entry_add', 'entry', id, { sno })
    return { ok: true as const, id, sno }
  })()
}
```
`src/main/entries.ts:49`

## How to debug
- Check: `tests/foundation.test.ts` (SGR0001/SGR0002, bad input + future date rejected).

## Update: location by map or lat/long
- Beside the location list: a lat/long box and a map button. The map is a portalled MapLibre dialog on the map pack: fitted to India, pinch = zoom at pointer, scroll = pan, search box, click drops a pin, "Use this point".
- `pickAt(lat, lon)`: a saved location within 2 km wins; otherwise a new location named after the nearest town within 5 km (`placeNear`, places.json), else the coordinates.
- Field labels are `align-self:flex-start`: a label's empty space beside it no longer opens its control.
