import { contextBridge, ipcRenderer } from 'electron'

export type AuthState = { firstRun: boolean; unlocked: boolean; lastLogin: string | null; version: string }

type Item = { id: number; name: string }
export type Lists = { formations: (Item & { parent_id: number | null })[]; arms: Item[]; categories: Item[]; appointments: Item[]; locations: (Item & { lat: number; lon: number })[] }
export type Draft = import('../shared/validate').Draft
export type SaveResult = { ok: true; id: number; sno?: string; links: Found[] } | { ok: false; errors: Record<string, string>; duplicates?: Duplicate[] }
export type Duplicate = { id: number; sno: string; date: string; location: string; input: string; score: number }
export type { Filter } from '../main/entries'
export type Found = import('../main/links').Found
export type Entry = Draft & { id: number; sno: string; location: string; formation: string; arm: string; category: string; appointments: string | null; appointment_ids_json: string; attachment_count: number; created_at: string }

const api = {
  authState: () => ipcRenderer.invoke('auth:state') as Promise<AuthState>,
  unlock: (pw: string) => ipcRenderer.invoke('auth:unlock', pw) as Promise<{ ok: boolean; error?: string }>,
  lock: () => ipcRenderer.invoke('auth:lock'),
  onLocked: (fn: () => void) => { ipcRenderer.on('locked', fn) },
  lists: () => ipcRenderer.invoke('lists:get') as Promise<Lists>,
  addListItem: (kind: string, item: { name: string; parent_id?: number; lat?: number; lon?: number }) => ipcRenderer.invoke('lists:add', kind, item) as Promise<number>,
  entries: (limit?: number) => ipcRenderer.invoke('entries:list', limit) as Promise<Entry[]>,
  entry: (id: number) => ipcRenderer.invoke('entries:get', id) as Promise<Entry>,
  createEntry: (d: Draft, force?: boolean) => ipcRenderer.invoke('entries:create', d, force) as Promise<SaveResult>,
  updateEntry: (id: number, d: Draft, force?: boolean) => ipcRenderer.invoke('entries:update', id, d, force) as Promise<SaveResult>,
  search: (f: import('../main/entries').Filter) => ipcRenderer.invoke('entries:search', f) as Promise<Entry[]>,
  deleteEntry: (id: number) => ipcRenderer.invoke('entries:delete', id),
  attach: (entryId: number) => ipcRenderer.invoke('files:attach', entryId) as Promise<number>,
  files: (entryId: number) => ipcRenderer.invoke('files:list', entryId) as Promise<{ id: number; name: string; mime: string }[]>,
  preview: (id: number) => ipcRenderer.invoke('files:preview', id) as Promise<string | null>,
  exportFile: (id: number) => ipcRenderer.invoke('files:export', id) as Promise<boolean>
}

contextBridge.exposeInMainWorld('api', api)
export type Api = typeof api
