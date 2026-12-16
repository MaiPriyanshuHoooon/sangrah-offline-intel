import { contextBridge, ipcRenderer } from 'electron'

export type AuthState = { firstRun: boolean; unlocked: boolean; lastLogin: string | null; version: string }

const api = {
  authState: () => ipcRenderer.invoke('auth:state') as Promise<AuthState>,
  unlock: (pw: string) => ipcRenderer.invoke('auth:unlock', pw) as Promise<{ ok: boolean; error?: string }>,
  lock: () => ipcRenderer.invoke('auth:lock'),
  onLocked: (fn: () => void) => { ipcRenderer.on('locked', fn) }
}

contextBridge.exposeInMainWorld('api', api)
export type Api = typeof api
