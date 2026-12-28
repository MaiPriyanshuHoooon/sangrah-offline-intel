import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { Worker as Ocr } from 'tesseract.js'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import jbig2 from 'pdfjs-dist/wasm/jbig2.wasm?url'
import openjpeg from 'pdfjs-dist/wasm/openjpeg.wasm?url'
import qcms from 'pdfjs-dist/wasm/qcms_bg.wasm?url'
import ocrWorker from 'tesseract.js/dist/worker.min.js?url'
import ocrCore from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'

// Reads attachments here, in the page's sandbox: a bad file can't reach the rest of the computer. Everything is local.
const WASM: Record<string, string> = { 'jbig2.wasm': jbig2, 'openjpeg.wasm': openjpeg, 'qcms_bg.wasm': qcms }
class Decoders { async fetch({ filename }: { filename: string }) { return new Uint8Array(await (await fetch(WASM[filename])).arrayBuffer()) } } // scans often need these

export async function openPdf(data: Uint8Array<ArrayBuffer>): Promise<PDFDocumentProxy> {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = pdfWorker
  return pdf.getDocument({ data, BinaryDataFactory: Decoders, useWorkerFetch: false, verbosity: 0 }).promise
}
export async function drawPage(page: PDFPageProxy, width: number, canvas = document.createElement('canvas')) {
  const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
  canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height)
  await page.render({ canvas, viewport }).promise
  return canvas
}

// Letter shapes for English ship in resources/map/ocr.
const newOcr = async () => (await import('tesseract.js')).createWorker('eng', 1,
  { workerPath: new URL(ocrWorker, document.baseURI).href, corePath: new URL(ocrCore, document.baseURI).href, langPath: 'map://assets/ocr', workerBlobURL: false, cacheMethod: 'none', gzip: false })
const SURE = 60 // % : below this a "word" is usually a pattern in the photo
async function ocrText(ocr: Ocr, canvas: HTMLCanvasElement) {
  const { data } = await ocr.recognize(canvas, {}, { blocks: true, text: false })
  return (data.blocks ?? []).flatMap((b) => b.paragraphs.map((p) => p.lines.map((l) => l.words.filter((w) => w.confidence >= SURE).map((w) => w.text).join(' ')).filter(Boolean).join('\n'))).filter(Boolean).join('\n\n')
}
// Small pictures are doubled and huge ones cut down: OCR works best on letters 20–40 px high.
async function pictureCanvas(bytes: Uint8Array<ArrayBuffer>) {
  const img = await createImageBitmap(new Blob([bytes])), long = Math.max(img.width, img.height), k = long < 1200 ? 2 : Math.min(1, 3000 / long)
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); img.close()
  return c
}

const LIMIT = 120_000 // ms per page: a stuck page must not hold up the rest
const inTime = <T,>(p: Promise<T>) => new Promise<T>((ok, no) => { const t = setTimeout(() => no(new Error('Took too long')), LIMIT); p.then(ok, no).finally(() => clearTimeout(t)) })

let running = false
// Reads every waiting file, a few at a time, without holding up the screen. Safe to call again and again.
export async function readFiles() {
  if (running) return
  running = true
  const lane = async () => {
    let worker: Ocr | undefined
    const ocr = async (c: HTMLCanvasElement) => {
      try { return await inTime((async () => ocrText((worker ??= await newOcr()), c))()) } catch (e) { worker?.terminate(); worker = undefined; throw e }
    }
    try {
      for (let f; (f = await window.api.nextFile());) {
        dispatchEvent(new Event('files')) // one done, the next one started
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
