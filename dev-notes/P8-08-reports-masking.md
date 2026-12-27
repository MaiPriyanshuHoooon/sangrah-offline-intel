# P8-08 — Reports with masked names

**What:** Input summary, profile, area and action-taken reports as PDF or Excel.

## Algorithm
1. `reportData` collects, `reportHtml` draws, `excelBuffer` writes the sheet.
2. Masking is on by default and runs in `reportData`, so PDF and Excel both get it.
3. It replaces the names and aliases of anyone marked victim or minor, also inside free text.

## Files changed
| File | Change |
|---|---|
| `src/police/reports.ts` | data, page, Excel, masking |
| `src/police/views/Report.tsx` | builder |

## Key function
```ts
export function masker(people: { name: string; alias: string | null }[]) {
  const names = people.flatMap((p) => [p.name, ...(p.alias ?? '').split(',')]).map((s) => s.trim()).filter(Boolean).sort((a, b) => b.length - a.length)
  if (!names.length) return (s: string) => s
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map((n) => reEsc(n).replace(/\s+/g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu')
  return (s: string) => s.replace(re, WITHHELD)
}
```
`src/police/reports.ts:27`

## How to debug
- Name still visible: is the person's `protect` flag 1? A misspelt name in free text can't be recognised, so read the report before sending.
- the check that covers it: `tests/police.test.ts`
