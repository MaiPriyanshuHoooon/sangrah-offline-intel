# P3-02 — Confirm / Reject / Later workflow

**What:** The operator decides each possible pair (Confirm / Reject / Later, or Undo back to review). Every decision is audited and kept as history.

## Algorithm
1. A decision is per pair, not per rule: `setLinkStatus(a, b, status)` orders the ids (a < b) and updates every rule row of the pair in one transaction.
2. `decided_at` = `datetime('now')` (UTC, like `created_at`); undo (`'possible'`) clears it.
3. Each change writes an audit row: `link_confirmed` / `link_rejected` / `link_later` / `link_undo`, entity `link`, entity_id = a, detail `{ a, b, from }`.
4. `listLinks()` groups `link` rows by pair (`GROUP BY a_id, b_id`, `json_group_array` of rules and reasons), joins both live entries (a deleted entry hides its links), and builds `why` = reasons in rule order + 'N days apart'.
5. Review queue (default): `status = 'possible'`, most rules first. `{ decided: true }`: every other status, newest decision first. `{ entry_id }`: only pairs that include that entry (for the entry inspector). Limit 200.

## Files changed
| File | Change |
|---|---|
| `src/main/links.ts` | setLinkStatus, listLinks, toPair |
| `src/main/index.ts` | links:list, links:set |
| `src/preload/index.ts` | links, setLinkStatus, undoLink |
| `tests/foundation.test.ts` | links test: queue grouping, confirm → history, undo, audit |

## Key function
```ts
export function listLinks(db: DB, o: { decided?: boolean; status?: Status; entry_id?: number; limit?: number } = {}) {
  const w = o.status ? 'l.status = ?' : o.decided ? `l.status != 'possible'` : `l.status = 'possible'`
  const args: unknown[] = o.status ? [o.status] : []
  const forEntry = o.entry_id ? ' AND ? IN (l.a_id, l.b_id)' : ''
  if (o.entry_id) args.push(o.entry_id)
  const rows = db.prepare(`SELECT l.a_id, l.b_id, max(l.status) status, max(l.decided_at) decided_at,
      json_group_array(l.rule) rules, json_group_array(l.reason) reasons, ${SIDE('a')}, ${SIDE('b')}
    FROM link l JOIN entry ea ON ea.id = l.a_id JOIN entry eb ON eb.id = l.b_id
    LEFT JOIN location la ON la.id = ea.location_id LEFT JOIN location lb ON lb.id = eb.location_id
    WHERE ea.deleted_at IS NULL AND eb.deleted_at IS NULL AND ${w}${forEntry}
    GROUP BY l.a_id, l.b_id
    ORDER BY ${o.decided || o.status ? 'max(l.decided_at) DESC' : 'count(*) DESC, max(eb.date) DESC'}, l.a_id DESC LIMIT ?`).all(...args, o.limit ?? 200) as PairRow[]
  return rows.map(toPair)
}
```
`src/main/links.ts:134`

## How to debug
- In DevTools: `await api.links()` for the queue, `await api.links({ decided: true })` for history.
- The pair shows the wrong status? `SELECT * FROM link WHERE a_id = ? AND b_id = ?`: all rows of a pair should share one status.
- Check: `tests/foundation.test.ts` › links.

## Update: review from the details panel
- The details panel lists the selected entry's possible links with Confirm / Reject / Later; clicking the other S No opens it in Search and link. Any decision fires a `links` window event that the dashboard queue, Search and the panel reload on.
