# P1-01 — Master lists + seed data

## Algorithm
1. Schema migration 2 inserts the sample lists once (an existing DB gets them on its next unlock).
2. Formations are a tree (`parent_id`): Command → Corps → Div → Bde. `seedSql()` walks the tree depth-first and gives each node an id.
3. Settings → lists: items can be added, never renamed, so old entries keep the same meaning. Duplicate names are refused by UNIQUE.

## Files changed
| File | Change |
|---|---|
| `src/main/seed.ts` | sample data + seedSql |
| `src/main/entries.ts` | getLists, addListItem |
| `src/renderer/views/Settings.tsx` | tabs + add form |

## Key function
```ts
export function seedSql(): string {
  const out: string[] = []
  let id = 0
  const walk = (nodes: Node[], parent: number | null) => {
    for (const [name, kids] of nodes) {
      const me = ++id
      out.push(`INSERT INTO formation (id, name, parent_id) VALUES (${me}, ${q(name)}, ${parent ?? 'NULL'});`)
      if (kids) walk(kids, me)
    }
  }
  walk(FORMATIONS, null)
  for (const a of ARMS) out.push(`INSERT INTO arm (name) VALUES (${q(a)});`)
  for (const c of CATEGORIES) out.push(`INSERT INTO category (name) VALUES (${q(c)});`)
  for (const a of APPOINTMENTS) out.push(`INSERT INTO appointment (name) VALUES (${q(a)});`)
  for (const [n, lat, lon] of LOCATIONS) out.push(`INSERT INTO location (name, lat, lon) VALUES (${q(n)}, ${lat}, ${lon});`)
  return out.join('\n')
}
```
`src/main/seed.ts:40`

## How to debug
- The formation indent in dropdowns comes from `formationPaths()` in `src/renderer/ui.tsx`.
- Check: `tests/foundation.test.ts` (seed counts).
