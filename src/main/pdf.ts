const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// printToPDF header/footer: classification on every page (templates need their own font size), page n of N below.
export function pdfOptions(classification: string) {
  const mark = `<div style="width:100%;text-align:center;font:bold 10pt 'Times New Roman',serif;letter-spacing:.1em">${esc(classification)}</div>`
  return {
    pageSize: 'A4' as const, printBackground: true, displayHeaderFooter: true,
    margins: { top: 0.9, bottom: 0.9, left: 0.8, right: 0.8 }, // inches
    headerTemplate: mark,
    footerTemplate: `<div style="width:100%">${mark}<div style="text-align:center;font:9pt 'Times New Roman',serif">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div></div>`
  }
}
