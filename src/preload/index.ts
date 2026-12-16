import { contextBridge, ipcRenderer } from 'electron'

const api = {
  authState: () => ipcRenderer.invoke('auth:state') as Promise<{ firstRun: boolean; unlocked: boolean }>,
  unlock: (pw: string) => ipcRenderer.invoke('auth:unlock', pw) as Promise<{ ok: boolean; error?: string }>,
  lock: () => ipcRenderer.invoke('auth:lock'),
  onLocked: (fn: () => void) => { ipcRenderer.on('locked', fn) }
}

contextBridge.exposeInMainWorld('api', api)
export type Api = typeof api
