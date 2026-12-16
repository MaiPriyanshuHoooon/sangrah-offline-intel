# P6-02 — PDF via printToPDF with classification header/footer

**What:** `api.savePdf(opts)` prints the P6-01 report to an A4 PDF with the classification at the top and bottom of every page, saves it where the operator chooses, and audits it.

## Algorithm
1. Build the data and HTML exactly as the preview does: `reportHtml(reportData(db, opts))`.
2. Ask for the target first (`dialog.showSaveDialog`, default `SANGRAH-report-YYYY-MM-DD.pdf`). Cancel = nothing printed.
3. Load the HTML in a hidden `BrowserWindow` (sandboxed, JavaScript off) as a `data:` URL. The offline request filter already allows `data:`, and no plaintext temp file is written.
4. `webContents.printToPDF(pdfOptions(classification))`: A4, `displayHeaderFooter`, margins 0.9 in top/bottom and 0.8 in sides; header = classification; footer = classification + 'Page n of N'. The in-page `.cls` lines are hidden by `@media print`, so page 1 isn't marked twice.
5. Write the buffer, destroy the window (in `finally`), and audit `report_pdf` with path, template and entry count.

## Files changed
| File | Change |
|---|---|
| `src/main/reports.ts` | pdfOptions |
| `src/main/index.ts` | reports:pdf handler |
| `src/preload/index.ts` | savePdf |
| `tests/foundation.test.ts` | report test: pdfOptions |

## Key function
```ts
export function pdfOptions(classification: string) {
  const mark = `<div style="width:100%;text-align:center;font:bold 10pt 'Times New Roman',serif;letter-spacing:.1em">${esc(classification)}</div>`
  return {
    pageSize: 'A4' as const, printBackground: true, displayHeaderFooter: true,
    margins: { top: 0.9, bottom: 0.9, left: 0.8, right: 0.8 }, // inches
    headerTemplate: mark,
    footerTemplate: `<div style="width:100%">${mark}<div style="text-align:center;font:9pt 'Times New Roman',serif">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div></div>`
  }
}
```
`src/main/reports.ts:156`

Handler:
```ts
// PDF: print the same HTML in a hidden window, then save where the operator chooses.
ipcMain.handle('reports:pdf', async (_e, o: ReportOpts) => {
  const d = need(), data = reportData(d, o)
  const r = await dialog.showSaveDialog(win, { defaultPath: `SANGRAH-report-${today()}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (r.canceled || !r.filePath) return false
  const pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } })
  try {
    await pdfWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(reportHtml(data)))
    writeFileSync(r.filePath, await pdfWin.webContents.printToPDF(pdfOptions(o.classification)))
  } finally { pdfWin.destroy() }
  audit(d, 'report_pdf', undefined, undefined, { to: r.filePath, template: o.template, entries: data.entries.length })
  return true
})
```
`src/main/index.ts:83`

## How to debug
- **Untested in Electron** (it can't run in this environment). Only `pdfOptions` is unit-tested. The header/footer layout was checked by printing the same HTML through Chromium (Playwright `page.pdf`) with the same templates. Run it once on the Windows VM.
- Header/footer empty? The templates need an explicit font size; Chromium's default is 0.
- Very large reports: if the `data:` URL ever hits a size limit, switch to `loadURL('about:blank')` + `webContents.executeJavaScript` to set the document, or an encrypted temp file.
- Handler: `src/main/index.ts` (`reports:pdf`).
