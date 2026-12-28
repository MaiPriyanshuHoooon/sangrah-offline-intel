import { dialog, type BrowserWindow, type IpcMain } from 'electron'
import { readFileSync } from 'node:fs'
import type Database from 'better-sqlite3-multiple-ciphers'
import { addAction, closeAction, listActions, listEntities, updateEntity } from './entries.ts'
import { importLimits } from './stations.ts'

// Police edition: the data functions main/index.ts wires to IPC.
export { MIGRATIONS } from './schema.ts'
export { getLists, addListItem, removeListItem, createEntry, updateEntry, deleteEntry, undeleteEntry, listEntries, getEntry, searchEntries } from './entries.ts'
export { linkEntry } from './links.ts'
export { findIn, addFound } from './found.ts'
export { numbersIn, detailsIn } from '../main/details.ts'
export { dashboard, profile, timeline } from './insight.ts'
export { reportData, reportHtml, excelBuffer } from './reports.ts'
export { addDemo } from './demo.ts'

// Channels only this edition has.
export function register(handle: IpcMain['handle'], need: () => Database.Database, win: () => BrowserWindow) {
  handle('police:entities', (_e, kind, text?: string, limit?: number) => listEntities(need(), kind, text, limit))
  handle('police:entity', (_e, id: number, e) => updateEntity(need(), id, e))
  handle('police:actions', (_e, o) => listActions(need(), o))
  handle('police:addAction', (_e, entryId: number, a) => addAction(need(), entryId, a))
  handle('police:closeAction', (_e, id: number, result: string | null, outcome?: string) => closeAction(need(), id, result, outcome))
  handle('police:limits', async () => {
    const d = need(), r = await dialog.showOpenDialog(win(), { title: 'Choose the police station limits (GeoJSON)', properties: ['openFile'], filters: [{ name: 'GeoJSON', extensions: ['geojson', 'json'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    try { return importLimits(d, readFileSync(r.filePaths[0], 'utf8')) } catch (e) { return { error: (e as Error).message } }
  })
}
