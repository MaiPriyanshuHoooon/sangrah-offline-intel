import { ipcRenderer } from 'electron'
import type { ActionQuery, EntityEdit } from './entries.ts'
import type { Action, EntityKind, NewAction } from './shared.ts'

const extra = {
  entities: (kind: EntityKind, text?: string, limit?: number) => ipcRenderer.invoke('police:entities', kind, text, limit) as Promise<{ id: number; kind: EntityKind; name: string; alias: string | null; n: number }[]>,
  updateEntity: (id: number, e: EntityEdit) => ipcRenderer.invoke('police:entity', id, e) as Promise<void>,
  actions: (o?: ActionQuery) => ipcRenderer.invoke('police:actions', o) as Promise<Action[]>,
  addAction: (entryId: number, a: NewAction) => ipcRenderer.invoke('police:addAction', entryId, a) as Promise<number>,
  closeAction: (id: number, result: string | null, outcome?: string) => ipcRenderer.invoke('police:closeAction', id, result, outcome) as Promise<void>,
  importLimits: () => ipcRenderer.invoke('police:limits') as Promise<{ set: number; added: number; skipped: number } | { error: string } | null>
}
export default extra
export type Extra = typeof extra
