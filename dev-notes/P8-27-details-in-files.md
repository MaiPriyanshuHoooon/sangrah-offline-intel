# P8-27 — More details from files

**What:** new names, bank accounts, IDs, addresses, dates of birth, FIR numbers, grid references and amounts are picked out of a file.

## Algorithm
1. Phones, IMEI, vehicles, accounts, UPI and names are offered with Confirm or Ignore (police).
2. The rest is only shown beside the file. IDs such as Aadhaar are never added to an entry: the entry form forbids them.
3. Aadhaar and card numbers must have a right check digit, or their name just before them (Aadhaar).
4. A new name is seen only after a cue: Name:, Shri, S/o, Accused: and so on.
5. The army edition shows everything in the list.

## Files changed
| File | Change |
|---|---|
| `src/main/details.ts` | patterns, `numbersIn`, `namesIn`, `detailsIn` |
| `src/police/found.ts` | offers new names |
| `src/army/main.ts` | shows all details |
| `src/renderer/views/Files.tsx` | "Other details in it" |

## Key function
```ts
export function detailsIn(text: string): Detail[] {
  const out = new Map<string, Detail>()
  for (const [label, re, ok] of DETAILS) for (const [m] of text.matchAll(re)) if (!ok || ok(m)) { const value = m.trim(); out.set(label + value.replace(/[ -]/g, ''), { label, value }) }
  return [...out.values()].slice(0, 200)
}
```
`src/main/details.ts:57`

## How to debug
- try a text: `detailsIn('...')`
- OCR can misread a digit; the check digit then drops an Aadhaar number
- check: `tests/police.test.ts` (police files)
