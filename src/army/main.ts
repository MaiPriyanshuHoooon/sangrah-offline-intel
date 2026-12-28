// Army edition: the data functions main/index.ts wires to IPC.
export { MIGRATIONS } from './schema.ts'
export { getLists, addListItem, removeListItem, createEntry, updateEntry, deleteEntry, undeleteEntry, listEntries, getEntry, searchEntries } from '../main/entries.ts'
export { linkEntry } from '../main/links.ts'
export { dashboard, profile, timeline } from '../main/insight.ts'
export { reportData, reportHtml, excelBuffer } from '../main/reports.ts'
export { addDemo } from '../main/demo.ts'
// Nothing to pick out of a file yet: army entries have no phones, vehicles or names of their own.
export const findIn = (_db: unknown, _file: number): import('../main/attachments.ts').Found[] => []
export const addFound = (_db: unknown, _file: number, _kind: string, _name: string) => 0
export const numbersIn = (_text: string): { key: string }[] => []
export const register = (_handle: unknown, _need: unknown, _win: unknown) => {} // no extra IPC channels
