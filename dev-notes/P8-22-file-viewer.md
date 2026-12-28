# P8-22 — Open and read attachments

**What:** attachments open inside the app, and their text is read in the background. Both editions.

## Algorithm
1. Attaching stores the encrypted file with state `waiting`.
2. After sign in and after attaching, 1–3 readers each ask main for the next waiting file.
3. Word and text files are read in main: a .docx is a zip, its words are in `word/document.xml`.
4. PDFs and pictures are decrypted in memory and read in the page's sandbox: pdf.js gives the text of each page; a page with fewer than 20 letters is drawn and read with OCR; pictures always use OCR.
5. Words OCR is less than 60% sure of are dropped.
6. The text goes back to main with a token, so a late result can't land after a lock or a restore. Failed after 3 tries or 2 minutes for a page.

## Files changed
| File | Change |
|---|---|
| `src/main/attachments.ts` | file states, Word reader, queue |
| `src/main/index.ts` | `files:*` channels, small previews |
| `src/renderer/reader.ts` | PDF, OCR, background loop |
| `src/renderer/views/Files.tsx` | list and viewer |
| `resources/map/ocr/` | English letter data, served by `map://assets/ocr` |

## Key function
```ts
export async function readFiles() {
  if (running) return
  running = true
  const lane = async () => {
    let worker: Ocr | undefined
    const ocr = async (c: HTMLCanvasElement) => {
      try { return await inTime((async () => ocrText((worker ??= await newOcr()), c))()) } catch (e) { worker?.terminate(); worker = undefined; throw e }
    }
    try {
      for (let f; (f = await window.api.nextFile()); dispatchEvent(new Event('files'))) {
        let text: string | null = null, scanned = false
        try {
          if (f.kind === 'image') { text = await ocr(await pictureCanvas(f.bytes)); scanned = true }
          else {
            const doc = await openPdf(f.bytes), pages: string[] = []
            for (let i = 1; i <= doc.numPages; i++) {
              const page = await doc.getPage(i)
              let t = (await page.getTextContent()).items.map((x) => ('str' in x ? x.str + (x.hasEOL ? '\n' : '') : '')).join('')
              if (t.trim().length < 20) { t = `${t}\n${await ocr(await drawPage(page, 1700))}`.trim(); scanned = true } // no letters in it: a scanned page
              pages.push(t); page.cleanup()
            }
            text = pages.join('\n\n'); await doc.loadingTask.destroy()
          }
        } catch (e) { console.warn('Could not read a file', e) }
        await window.api.fileText(f.token, text, scanned)
      }
      dispatchEvent(new Event('files'))
    } finally { await worker?.terminate() }
  }
  const lanes = Math.min(3, Math.max(1, Math.floor(navigator.hardwareConcurrency / 2)))
  try { await Promise.all(Array.from({ length: lanes }, lane)) } catch { /* locked meanwhile: goes on after the next sign in */ } finally { running = false }
}
```
`src/renderer/reader.ts:47`

## How to debug
- `SELECT id, name, state, tries, ocr, length(text) FROM attachment`
- OCR errors: renderer console; a wrong data path says "couldn't load any languages"
- English only. Hindi needs `hin.traineddata` in `resources/map/ocr` and `'eng+hin'` in `newOcr`
- check: `tests/police.test.ts` (police files)
