# P8-17 to P8-19 — User guide, installation guide, brochure

**What:** the three printed documents for the police edition, each one HTML page printed to PDF.

## Algorithm
1. Each document is plain HTML in `docs/guide/police/`; the two guides share `docs/guide/guide.css`, the brochure has its own styles.
2. Pictures come from the real app with sample data; the installer pictures come from a real install on Windows 11.
3. Electron loads the page and `printToPDF` writes the PDF next to it.

## Files changed
| File | Change |
|---|---|
| `docs/guide/police/index.html` | user guide, 23 pages |
| `docs/guide/police/install.html` | installation guide, 6 pages |
| `docs/guide/police/brochure.html` | brochure, 4 pages |
| `docs/guide/police/img/` | pictures |

## Key function
```js
// run with: npx electron print.cjs
const { app, BrowserWindow } = require('electron'), fs = require('fs')
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false })
  await w.loadFile('docs/guide/police/index.html')
  fs.writeFileSync('docs/guide/police/SANGRAH-Police-User-Guide.pdf', await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }))
  app.quit()
})
```

## How to debug
- After a change in the HTML, print again; the PDF doesn't update by itself.
- SmartScreen, the administrator prompt and the map-copy pictures are still from the army installer. The guide says so next to them.
- The videos in this folder are git-ignored on purpose.
