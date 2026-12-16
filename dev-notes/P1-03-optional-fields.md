# P1-03 — Optional fields

## Algorithm
1. Source, collection date, tags, grid ref, remarks, priority sit in a collapsible 'Optional details' (it opens itself when editing an entry that has any).
2. Priority is a segmented control; clicking the selected one clears it.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/EntryForm.tsx` | details.more |

## Key function
```ts
export function validate(d: Partial<Draft>): Record<string, string> {
  const e: Record<string, string> = {}
  if (!d.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) e.date = 'Pick a date.'
  else if (d.date > today()) e.date = "Date can't be in the future."
  for (const k of ['location_id', 'formation_id', 'arm_id', 'category_id'] as const) if (!d[k]) e[k] = 'Choose one.'
  if (!d.input?.trim()) e.input = 'Describe the input.'
  if (d.strength != null && (!Number.isInteger(d.strength) || d.strength < 0)) e.strength = 'Whole number, 0 or more.'
  return e
}
```
`src/shared/validate.ts:11`

## How to debug
- Optional fields are stored as NULL when empty.
