# P6-03 — Excel export

**What:** `api.saveExcel(opts)` writes the report's tables to an .xlsx file (one sheet per table), saved where the operator chooses and audited.

## Algorithm
1. Same scope as the letter: `reportData(db, opts)`.
2. `reportTables(data)` (pure): Inputs (Ser, S No, Date, Location, Formation path, Arms, Category, Appointments, Input, Strength with `~` when approx, Priority, Source), By category, By location, Linked inputs (confirmed pairs with their reasons).
3. `excelBuffer(data)`: for each table, `aoa_to_sheet([[classification]])`, then `sheet_add_json(rows, { origin: 'A2' })` so the classification sits on row 1; `book_append_sheet`, then `XLSX.write({ type: 'buffer', bookType: 'xlsx' })`.
4. IPC `reports:xlsx`: save dialog (`SANGRAH-report-YYYY-MM-DD.xlsx`), write, audit `report_xlsx` with path, template and entry count.

## Files changed
| File | Change |
|---|---|
| `src/main/reports.ts` | reportTables, excelBuffer |
| `src/main/index.ts` | reports:xlsx handler |
| `src/preload/index.ts` | saveExcel |
| `package.json` | xlsx 0.18.5 (pinned) |
| `tests/foundation.test.ts` | report test: sheets, classification row, values |

## Key function
```ts
export function reportTables(d: ReportData) {
  const es = d.entries
  return {
    Inputs: es.map((e, i) => ({ Ser: i + 1, 'S No': e.sno, Date: longDate(e.date), Location: e.location, Formation: e.formation, Arms: e.arm, Category: e.category,
      Appointments: e.appointments ?? '', Input: e.input, Strength: str(e), Priority: e.priority ?? '', Source: e.source ?? '' })),
    'By category': tally(es, (e) => [e.category]).map(([Category, Entries]) => ({ Category, Entries })),
    'By location': tally(es, (e) => [e.location]).map(([Location, Entries]) => ({ Location, Entries })),
    'Linked inputs': d.links.map((l) => ({ 'S No (a)': l.a.sno, 'S No (b)': l.b.sno, Reasons: l.why, Decided: l.decided_at ?? '' }))
  }
}
```
`src/main/reports.ts:168`

## How to debug
- Read a file back in Node: `XLSX.utils.sheet_to_json(XLSX.readFile(path).Sheets.Inputs, { header: 1 })`.
- The IPC handler (dialog + write) is untested here because Electron can't run; `excelBuffer` is unit-tested.
- Check: `tests/foundation.test.ts` › report.

**Package note:** npm's `xlsx` stops at 0.18.5. SheetJS publishes newer versions only on its own CDN (cdn.sheetjs.com), which this build machine can't reach. 0.18.5 has known advisories (prototype pollution, ReDoS) in *parsing* files; SANGRAH only writes workbooks, so they don't apply. To move to the CDN build later: `npm i https://cdn.sheetjs.com/xlsx-<ver>/xlsx-<ver>.tgz` on a machine with access, then commit the lockfile. Either way it is bundled, so there is no network at runtime.
