import { app, BrowserWindow, ipcMain, powerMonitor, session } from 'electron'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import type Database from 'better-sqlite3-multiple-ciphers'
import { openDb, audit } from './db'
import { isFirstRun, setPassword, verifyPassword, lastLogin } from './auth'

const dataDir = join(app.getPath('userData'), 'data')
mkdirSync(dataDir, { recursive: true })
const AUTH = join(dataDir, 'auth.json')
const DB = join(dataDir, 'sangrah.db')

// dev: keep painting when the window is behind others, so UI automation sees changes
if (!app.isPackaged) {
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
}

let win: BrowserWindow
let db: Database.Database | null = null

function lock(reason: string) {
  if (!db) return
  audit(db, 'lock', undefined, undefined, { reason })
  db.close()
  db = null
  win.webContents.send('locked')
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  win.once('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

ipcMain.handle('auth:state', () => ({ firstRun: isFirstRun(AUTH), unlocked: !!db, lastLogin: lastLogin(AUTH), version: app.getVersion() }))

ipcMain.handle('auth:unlock', (_e, pw: string) => {
  if (typeof pw !== 'string' || pw.length < 8) return { ok: false, error: 'Use at least 8 characters.' }
  const first = isFirstRun(AUTH)
  const key = first ? setPassword(AUTH, pw) : verifyPassword(AUTH, pw)
  if (!key) return { ok: false, error: 'Wrong password.' }
  db = openDb(DB, key)
  audit(db, first ? 'password_set' : 'login')
  return { ok: true }
})

ipcMain.handle('auth:lock', () => lock('manual'))

app.whenReady().then(() => {
  if (!app.isPackaged) app.setAccessibilitySupportEnabled(true) // dev: lets UI automation see the page

  // Offline only: refuse every request that isn't a local file or the dev server.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => {
    const ok = /^(file|devtools|map|data|blob):/.test(d.url) || d.url.startsWith(process.env.ELECTRON_RENDERER_URL ?? '\0')
    cb({ cancel: !ok })
  })
  createWindow()
  // Idle lock uses the OS idle time, so it counts any input on the machine.
  setInterval(() => {
    if (!db) return
    const mins = Number((db.prepare(`SELECT value FROM setting WHERE key='idle_minutes'`).get() as { value: string }).value)
    if (powerMonitor.getSystemIdleTime() >= mins * 60) lock('idle')
  }, 15_000)
  powerMonitor.on('lock-screen', () => lock('os-lock'))
})

app.on('window-all-closed', () => { db?.close(); app.quit() })
