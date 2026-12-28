# P8-28 — ID numbers on entries

**What:** Aadhaar, PAN, passport, voter ID and driving licence can be put on an entry, by hand or from a file. Police only.

## Algorithm
1. `idno` is one more kind of shared detail, so search, links, profiles and reports work as for phones.
2. The type may stand in front ("PAN ABCPS1234K"); the key is the number alone, so both spellings are the same ID.
3. A partly hidden number (XXXX XXXX 1234) is refused: many people share its last digits.
4. A masked report hides every ID number, also in the input text and link reasons, with or without spaces.
5. Schema 4 makes `entity` and `entry_entity` again, because SQLite can't change a CHECK.

## Files changed
| File | Change |
|---|---|
| `src/police/shared.ts` | kind, format |
| `src/police/schema.ts` | schema 4 |
| `src/police/found.ts` | offers IDs found in a file |
| `src/police/reports.ts` | ID numbers in reports, hidden when masked |

## Key function
```ts
export function keyOf(kind: EntityKind, v: string): string {
  const t = v.trim()
  if (kind === 'phone') { // X stands for a digit that isn't known: 98XXXXXX10
    const d = t.toUpperCase().replace(/[^\dX]/g, ''), n = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d[0] === '0' ? d.slice(1) : d
    return /^([6-9][\dX]{9}|\d{15})$/.test(n) ? n : ''
  }
  if (kind === 'vehicle') { const p = t.toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(p) ? p : '' }
  if (kind === 'account') { const a = t.replace(/\s/g, '').toLowerCase(); return /^([\w.-]{2,}@[a-z][a-z0-9.]+|\d{9,18})$/.test(a) ? a : '' }
  if (kind === 'idno') { // the type may stand in front: "PAN ABCPS1234K" and "ABCPS1234K" are the same
    const n = t.replace(ID_TYPE, '').toUpperCase().replace(/[ /-]/g, '')
    return /^aadhaar/i.test(t) ? (/^\d{12}$/.test(n) ? n : '') : /^(?=(.*\d){4})(?!.*XXXX)[A-Z0-9]{6,20}$/.test(n) ? n : ''
  }
  return t.toLowerCase().replace(/\s+/g, ' ')
}
```
`src/police/shared.ts:52`

## How to debug
- upgrade: `PRAGMA user_version` is 4, `PRAGMA foreign_key_check` is empty
- the check that covers it: `tests/police.test.ts` (police ID numbers)
