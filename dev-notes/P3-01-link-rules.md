# P3-01 — Link rules engine

**What:** On save, every enabled rule looks for related live entries and stores each match as a `possible` link with a reason.

## Algorithm
1. Settings (migration 3): `link_km` = 5, `link_days` = 7, `link_rules` = location,formation,arm,appointment,words,tags,source.
2. Window: only live entries dated within ±`link_days` of the saved one are candidates. 'Same period' is this window, not a rule of its own: on its own it would link every entry in a week to every other one. Each pair's reason ends with 'N days apart'.
3. Location: same `location_id`, else haversine `km()` ≤ `link_km` on the location lat/lon.
4. Formation: the same formation, or one above or below it (two recursive CTEs: down the tree and up the tree).
5. Arms: same `arm_id`. Appointment: any shared appointment. Tags: any shared comma-separated tag (case-insensitive). Source: same source text (trimmed, case-insensitive).
6. Words: FTS5 `input : ("w1" OR "w2" …)` over 4+ letter words (minus a small stop list) finds candidates in the window; keep those sharing 2 or more words.
7. Store: first delete this entry's `possible` rows (so an edit re-runs the rules), then `INSERT OR IGNORE` one row per rule with `a_id < b_id`. A pair that already has a decision passes its status and `decided_at` on to the new rows.
8. Return the pairs, strongest first: `{ id, sno, rules, reasons, why }`, with `why` like `same location (Kargil) · same arms (Infantry) · 2 days apart`.

**Changed in P7-04:** a pair is stored only if it matches at least `link_min` rules (setting, default 2, migration 4). On its own, 'same arms' or a Command-level formation tree linked almost every entry in the week. See [P7-04](P7-04-performance.md).

## Files changed
| File | Change |
|---|---|
| `src/main/links.ts` | new: linkSettings, linkEntry |
| `src/main/db.ts` | migration 3: link.reason, link_b index, link settings |
| `src/main/entries.ts` | export km |
| `src/main/index.ts` | entries:create / entries:update return `links` |
| `src/preload/index.ts` | SaveResult.links, Found type |
| `tests/foundation.test.ts` | links test |

## Key function
```ts
export function linkEntry(db: DB, id: number): Found[] {
  const cfg = linkSettings(db)
  const me = db.prepare(`${CAND} AND e.id = ?`).get(id) as Cand | undefined
  if (!me) return []
  const win = [me.date, `-${cfg.days} days`, me.date, `+${cfg.days} days`]
  const others = db.prepare(`${CAND} AND e.id != ? AND e.date BETWEEN date(?, ?) AND date(?, ?)`).all(id, ...win) as Cand[]
  const hits = new Map<number, { o: Cand; rules: Rule[]; reasons: string[] }>()
  const hit = (o: Cand, rule: Rule, reason: string) => {
    const h = hits.get(o.id) ?? { o, rules: [], reasons: [] }
    h.rules.push(rule); h.reasons.push(reason); hits.set(o.id, h)
  }
  const on = (r: Rule) => cfg.rules.has(r)

  // Formations above and below this one count as the same tree.
  const down = new Set((db.prepare(`WITH RECURSIVE d(id) AS (SELECT ? UNION ALL SELECT x.id FROM formation x JOIN d ON x.parent_id = d.id) SELECT id FROM d`).all(me.formation_id) as { id: number }[]).map((r) => r.id))
  const up = new Set((db.prepare(`WITH RECURSIVE u(id, p) AS (SELECT id, parent_id FROM formation WHERE id = ? UNION ALL SELECT f.id, f.parent_id FROM formation f JOIN u ON f.id = u.p) SELECT id FROM u`).all(me.formation_id) as { id: number }[]).map((r) => r.id))
  const fname = new Map((db.prepare('SELECT id, name FROM formation').all() as { id: number; name: string }[]).map((f) => [f.id, f.name]))
  const myAppts: string[] = JSON.parse(me.appts), myTags = tagSet(me.tags), myWords = words(me.input)

  // Words: FTS5 finds entries in the window that share any word, then keep those sharing 2+.
  const wordIds = new Set<number>()
  if (on('words') && myWords.size) {
    const q = `input : (${[...myWords].map((w) => `"${w}"`).join(' OR ')})`
    for (const r of db.prepare(`SELECT e.id FROM entry_fts JOIN entry e ON e.id = entry_fts.rowid WHERE entry_fts MATCH ? AND e.id != ? AND e.deleted_at IS NULL AND e.date BETWEEN date(?, ?) AND date(?, ?)`).all(q, id, ...win) as { id: number }[]) wordIds.add(r.id)
  }

  for (const o of others) {
    if (on('location')) {
      if (o.location_id === me.location_id) hit(o, 'location', `same location (${me.loc})`)
      else if (me.lat != null && me.lon != null && o.lat != null && o.lon != null) {
        const d = km(me as never, o as never)
        if (d <= cfg.km) hit(o, 'location', `within ${d.toFixed(1)} km (${me.loc} – ${o.loc})`)
      }
    }
    if (on('formation')) {
      if (o.formation_id === me.formation_id) hit(o, 'formation', `same formation (${fname.get(me.formation_id)})`)
      else if (down.has(o.formation_id)) hit(o, 'formation', `same formation tree (${fname.get(me.formation_id)} › ${fname.get(o.formation_id)})`)
      else if (up.has(o.formation_id)) hit(o, 'formation', `same formation tree (${fname.get(o.formation_id)} › ${fname.get(me.formation_id)})`)
    }
    if (on('arm') && o.arm_id === me.arm_id) hit(o, 'arm', `same arms (${me.arm})`)
    if (on('appointment')) {
      const shared = (JSON.parse(o.appts) as string[]).filter((a) => myAppts.includes(a))
      if (shared.length) hit(o, 'appointment', `both identify ${shared.join(', ')}`)
    }
    if (wordIds.has(o.id)) {
      const shared = [...words(o.input)].filter((w) => myWords.has(w)).sort((x, y) => y.length - x.length)
      if (shared.length >= 2) hit(o, 'words', `both mention ${shared.slice(0, 3).map((w) => `‘${w}’`).join(', ')}`)
    }
    if (on('tags')) {
      const shared = [...tagSet(o.tags)].filter((t) => myTags.has(t))
      if (shared.length) hit(o, 'tags', `shared tag ${shared.map((t) => `‘${t}’`).join(', ')}`)
    }
    if (on('source') && me.source?.trim() && o.source?.trim().toLowerCase() === me.source.trim().toLowerCase()) hit(o, 'source', `same source (${me.source.trim()})`)
  }

  // A new rule row takes the pair's earlier decision, if there is one.
  const ins = db.prepare(`INSERT OR IGNORE INTO link (a_id, b_id, rule, reason, status, decided_at)
    SELECT ?, ?, ?, ?, coalesce(max(status), 'possible'), max(decided_at) FROM link WHERE a_id = ? AND b_id = ? AND status != 'possible'`)
  db.transaction(() => {
    // Undecided rows are re-made, so an edit re-runs the rules.
    db.prepare(`DELETE FROM link WHERE status = 'possible' AND ? IN (a_id, b_id)`).run(id)
    for (const { o, rules, reasons } of hits.values()) {
      const [a, b] = id < o.id ? [id, o.id] : [o.id, id]
      rules.forEach((r, i) => ins.run(a, b, r, reasons[i], a, b))
    }
  })()
  // Strongest first: the pair matching the most rules.
  return [...hits.values()].sort((x, y) => y.rules.length - x.rules.length || x.o.id - y.o.id).map(({ o, rules, reasons }) => ({ id: o.id, sno: o.sno, rules, reasons, why: [...reasons, apart(days(me.date, o.date))].join(' · ') }))
}
```
`src/main/links.ts:33`

## How to debug
- Log `others.length` and `hits` in `linkEntry` to see which rules fired for which pair.
- Too many links? Raise the bar in settings: smaller `link_days` / `link_km`, or drop `arm` from `link_rules`.
- Check: `tests/foundation.test.ts` › links (all 7 rules + reason text, km + formation tree, the window, decisions kept on edit).
