// Army edition: the data functions main/index.ts wires to IPC.
export { MIGRATIONS } from './schema.ts'
export { getLists, addListItem, removeListItem, createEntry, updateEntry, deleteEntry, undeleteEntry, listEntries, getEntry, searchEntries } from '../main/entries.ts'
export { linkEntry } from '../main/links.ts'
export { dashboard, profile, timeline } from '../main/insight.ts'
export { reportData, reportHtml, excelBuffer } from '../main/reports.ts'
export { addDemo } from '../main/demo.ts'
export const register = (_handle: unknown, _need: unknown, _win: unknown) => {} // no extra IPC channels
