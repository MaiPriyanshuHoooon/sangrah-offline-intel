import * as XLSX from 'xlsx'

// .xlsx bytes, one sheet per table; the first row of a sheet holds the classification.
export function workbook(classification: string, tables: Record<string, object[]>): Buffer {
  const wb = XLSX.utils.book_new()
  for (const [name, rows] of Object.entries(tables)) {
    const ws = XLSX.utils.aoa_to_sheet([[classification]])
    XLSX.utils.sheet_add_json(ws, rows, { origin: 'A2' })
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
}
