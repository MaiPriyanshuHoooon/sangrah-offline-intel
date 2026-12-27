# P8-01 — One codebase, two apps

**What:** One codebase builds the army or the police app.

## Algorithm
1. The build mode picks a folder: `--mode police` points `@edition` at `src/police`, anything else at `src/army`.
2. Shared code asks `@edition/config`, `@edition/main`, `@edition/preload` and `@edition/ui` for what differs.
3. Police sets its own data folder and installer id, so both apps can sit on one computer.

## Files changed
| File | Change |
|---|---|
| `electron.vite.config.ts` | `@edition` alias |
| `src/shared/edition.ts` | type of the edition settings |
| `src/army/, src/police/` | what each edition supplies |
| `build/police.cjs` | police installer settings |

## Key function
```ts
const config: EditionConfig = {
  id: 'police', name: 'SANGRAH Police Edition', sub: 'Police Edition', tagline: 'Police Edition', userData: 'SANGRAH Police Edition',
  searchHint: 'Search person, phone, vehicle, place…', heatKm: 0.4, fitEntries: true, demoWhenEmpty: true,
  tree: { kind: 'station', levels: ['District', 'Police station'], add: 'Add district' },
  lists: [
    ['station', 'Police stations', 'stations', 'shield'], ['location', 'Locations', 'locations', 'pin'], ['gang', 'Gangs and groups', 'gangs', 'user'],
    ['category', 'Categories', 'categories', 'tag'], ['mo', 'Modus operandi', 'mos', 'details'], ['source', 'Source types', 'sources', 'eye'], ['team', 'Teams (assigned to)', 'teams', 'folder']
  ]
}
```
`src/police/config.ts:3`

## How to debug
- Wrong edition opens: rebuild, `out/` holds only the last one built.
- After a change run `npm run typecheck`: it checks both editions.
- the check that covers it: `tests/foundation.test.ts`
