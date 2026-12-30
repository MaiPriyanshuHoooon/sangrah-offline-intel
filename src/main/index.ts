import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, powerMonitor, session, shell } from 'electron'
import { basename, extname, join } from 'node:path'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type Database from 'better-sqlite3-multiple-ciphers'
import { openDb, audit, checkDb, listAudit, type AuditQuery } from './db.ts'
import { backup, dataInfo, restore } from './backup.ts'
import { registerMapScheme, handleMap, packName, hasContext } from './mappack.ts'
import { isFirstRun, setPassword, verifyPassword, waitMs, lastLogin, hasRecovery, makeRecovery, recover, changePassword } from './auth.ts'
import { ATTACH_EXT, canAttach, fileKey, mimeOf, storeFile, decrypt } from './files.ts'
import { docxText, getFile, kindOf, listFiles, nextWaiting, saveText, setState, skipFound, txtText, type FileState } from './attachments.ts'
import { pdfOptions } from './pdf.ts'
import { today, strongPassword } from '../shared/validate.ts'
import { listLinks, linkSelected, selectionLinks, unlinkSelected, setLinkStatus, type Status } from './links.ts'

// The edition is picked at build time (electron.vite.config.ts): army or police data functions behind the same IPC channels.
import cfg from '@edition/config'
import * as edition from '@edition/main'

// Each edition keeps its own register, so both can be installed on one computer.
if (cfg.userData && !app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', join(app.getPath('appData'), cfg.userData))
const dataDir = join(app.getPath('userData'), 'data')
mkdirSync(dataDir, { recursive: true })
const AUTH = join(dataDir, 'auth.json')
const DB = join(dataDir, 'sangrah.db')
const FILES = join(dataDir, 'files')
// Attachments are found by file name in our own files/ folder: survives a restore elsewhere, and a stored path can't point outside it.
const att = (p: string) => join(FILES, basename(p))

// dev: keep painting when the window is behind others, so UI automation sees changes
if (!app.isPackaged) {
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
}

let win: BrowserWindow
// Every IPC call must come from the main window (not the hidden PDF window or anything else).
const handle = ipcMain.handle.bind(ipcMain)
ipcMain.handle = ((ch: string, fn: (e: Electron.IpcMainInvokeEvent, ...a: any[]) => unknown) =>
  handle(ch, (e, ...a) => { if (e.sender !== win?.webContents) throw new Error('Refused'); return fn(e, ...a) })) as typeof ipcMain.handle
let db: Database.Database | null = null
let fkey: Buffer | null = null
let dkey: string | null = null // DB key, kept only while unlocked (restore checks backups with it)

function lock(reason: string) {
  if (!db) return
  audit(db, 'lock', undefined, undefined, { reason })
  for (const id of reading.values()) setState(db, id, 'waiting') // read again after the next sign in
  db.close()
  db = null
  fkey = null
  dkey = null
  picked.clear()
  reading.clear()
  win.webContents.send('locked')
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: !app.isPackaged }
  })
  win.once('ready-to-show', () => win.show())
  if (!app.isPackaged) win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') console.log('[renderer]', e.message) })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

ipcMain.handle('auth:state', () => ({ firstRun: isFirstRun(AUTH), unlocked: !!db, lastLogin: lastLogin(AUTH), hasRecovery: hasRecovery(AUTH), version: app.getVersion() }))

ipcMain.handle('auth:unlock', (_e, pw: string) => {
  if (typeof pw !== 'string' || !pw) return { ok: false, error: 'Enter your password.' }
  const first = isFirstRun(AUTH)
  // Never set a new password over an existing register: that would replace its key file for good.
  if (first && existsSync(DB)) return { ok: false, error: `A register already exists, but its password file is missing. Copy auth.json from your latest SANGRAH backup into ${dataDir}, then restart.` }
  // Rules apply when the password is set; existing passwords still unlock.
  if (first && !strongPassword(pw)) return { ok: false, error: 'The password does not meet all the rules.' }
  const wait = () => Math.ceil(waitMs(AUTH) / 1000)
  if (!first && wait()) return { ok: false, error: `Too many wrong passwords. Try again in ${wait()} s.` }
  const key = first ? setPassword(AUTH, pw) : verifyPassword(AUTH, pw)
  if (!key) return { ok: false, error: wait() ? `Wrong password. Too many tries: wait ${wait()} s.` : 'Wrong password.' }
  open(key)
  audit(db!, first ? 'password_set' : 'login')
  // First run hands out the recovery key once, so a forgotten password never locks the data away.
  return { ok: true, recovery: first ? makeRecovery(AUTH, key) : undefined }
})
function open(key: string) { db = openDb(DB, key, edition.MIGRATIONS); fkey = fileKey(key); dkey = key }

ipcMain.handle('auth:recover', (_e, code: string, pw: string) => {
  if (typeof code !== 'string' || typeof pw !== 'string') return { ok: false, error: 'Enter the recovery key and a new password.' }
  if (!strongPassword(pw)) return { ok: false, error: 'The new password does not meet all the rules.' }
  const key = recover(AUTH, code, pw)
  if (!key) return { ok: false, error: 'That recovery key is not right.' }
  open(key)
  audit(db!, 'password_reset')
  return { ok: true }
})
ipcMain.handle('auth:newRecovery', () => { const d = need(); const code = makeRecovery(AUTH, dkey!); audit(d, 'recovery_key'); return code })

ipcMain.handle('auth:change', (_e, oldPw: string, pw: string) => {
  const d = need()
  if (typeof oldPw !== 'string' || typeof pw !== 'string') return { ok: false, error: 'Fill in both passwords.' }
  if (!strongPassword(pw)) return { ok: false, error: 'The new password does not meet all the rules.' }
  if (!changePassword(AUTH, oldPw, pw)) return { ok: false, error: 'The current password is wrong.' }
  audit(d, 'password_change')
  return { ok: true }
})
ipcMain.handle('auth:lock', () => lock('manual'))

// Every data handler needs an unlocked DB.
const need = () => { if (!db) throw new Error('Locked'); return db }
ipcMain.handle('lists:get', () => edition.getLists(need()))
ipcMain.handle('lists:add', (_e, kind: any, item) => edition.addListItem(need(), kind, item))
ipcMain.handle('lists:remove', (_e, kind: any, id: number) => edition.removeListItem(need(), kind, id))
ipcMain.handle('entries:list', (_e, limit?: number) => edition.listEntries(need(), limit))
ipcMain.handle('entries:get', (_e, id: number) => edition.getEntry(need(), id))
// A saved entry comes back with the possible links the rules found for it.
const withLinks = <T extends { ok: boolean; id?: number }>(r: T) => r.ok ? { ...r, links: edition.linkEntry(need(), r.id!) } : r
ipcMain.handle('entries:create', (_e, d: any, force?: boolean) => withLinks(edition.createEntry(need(), d, force)))
ipcMain.handle('entries:update', (_e, id: number, d: any, force?: boolean) => withLinks(edition.updateEntry(need(), id, d, force)))
ipcMain.handle('entries:search', (_e, f: any) => edition.searchEntries(need(), f))
ipcMain.handle('entries:delete', (_e, id: number) => edition.deleteEntry(need(), id))
ipcMain.handle('entries:undelete', (_e, id: number) => edition.undeleteEntry(need(), id))
ipcMain.handle('insight:dashboard', (_e, o?: { quietDays?: number }) => edition.dashboard(need(), o))
ipcMain.handle('insight:profile', (_e, kind: any, id: number) => edition.profile(need(), kind, id))
ipcMain.handle('insight:timeline', (_e, f?: any) => edition.timeline(need(), f))
// Picture of one part of the window: the map as the operator sees it, for the report.
ipcMain.handle('map:shot', async (_e, r: { x: number; y: number; width: number; height: number }) => {
  need()
  const [x, y, width, height] = [r.x, r.y, r.width, r.height].map((n) => Math.max(0, Math.round(Number(n) || 0)))
  return `data:image/jpeg;base64,${(await win.webContents.capturePage({ x, y, width, height })).toJPEG(88).toString('base64')}`
})
// Report preview: the same HTML is printed to PDF.
ipcMain.handle('reports:html', (_e, o: any) => edition.reportHtml(edition.reportData(need(), o)))
// PDF: print the same HTML in a hidden window, then save where the operator chooses.
ipcMain.handle('reports:pdf', async (_e, o: any) => {
  const d = need(), data = edition.reportData(d, o)
  const r = await dialog.showSaveDialog(win, { defaultPath: `SANGRAH-report-${today()}.pdf`, filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (r.canceled || !r.filePath) return false
  const pdfWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } })
  try {
    await pdfWin.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(edition.reportHtml(data)))
    writeFileSync(r.filePath, await pdfWin.webContents.printToPDF(pdfOptions(o.classification)))
  } finally { pdfWin.destroy() }
  audit(d, 'report_pdf', undefined, undefined, { to: r.filePath, template: o.template, entries: data.entries.length })
  return true
})
ipcMain.handle('reports:xlsx', async (_e, o: any) => {
  const d = need(), data = edition.reportData(d, o)
  const r = await dialog.showSaveDialog(win, { defaultPath: `SANGRAH-report-${today()}.xlsx`, filters: [{ name: 'Excel', extensions: ['xlsx'] }] })
  if (r.canceled || !r.filePath) return false
  writeFileSync(r.filePath, edition.excelBuffer(data))
  audit(d, 'report_xlsx', undefined, undefined, { to: r.filePath, template: o.template, entries: data.entries.length })
  return true
})
ipcMain.handle('backup:run', async () => {
  const d = need()
  const r = await dialog.showOpenDialog(win, { title: 'Choose the backup drive or folder', properties: ['openDirectory', 'createDirectory'] })
  if (r.canceled || !r.filePaths[0]) return null
  return backup(d, dataDir, r.filePaths[0])
})
ipcMain.handle('data:info', () => ({ ...dataInfo(need(), dataDir), dev: canDemo() }))
// Sample entries: developer build, or an empty register where the edition allows it.
const canDemo = () => !app.isPackaged || (cfg.demoWhenEmpty && !(need().prepare('SELECT count(*) n FROM entry').get() as { n: number }).n)
ipcMain.handle('dev:demo', () => { if (!canDemo()) return 0; const n = edition.addDemo(need()); audit(need(), 'demo', undefined, undefined, { n }); return n })
// Only the data folder or the last backup folder can be opened, never a path from the renderer.
ipcMain.handle('data:show', (_e, which: 'data' | 'backup') => {
  const to = which === 'data' ? dataDir : dataInfo(need(), dataDir).last_backup?.to
  if (to) shell.openPath(to)
})
ipcMain.handle('backup:restore', async () => {
  need()
  const r = await dialog.showOpenDialog(win, { title: 'Choose a SANGRAH-backup folder', properties: ['openDirectory'] })
  if (r.canceled || !r.filePaths[0]) return { ok: false as const }
  const src = r.filePaths[0]
  try { checkDb(join(src, 'sangrah.db'), dkey!, edition.MIGRATIONS) } catch (e) {
    return { ok: false as const, error: /not a database/.test(String(e)) ? "This backup doesn't open with the current password." : (e as Error).message }
  }
  db!.close(); db = null; reading.clear()
  try {
    const res = restore(src, dataDir, dkey!, edition.MIGRATIONS)
    db = openDb(DB, dkey!, edition.MIGRATIONS)
    audit(db, 'restore', undefined, undefined, { from: src, entries: res.entries, aside: res.aside })
    return { ok: true as const, entries: res.entries }
  } finally { db ??= openDb(DB, dkey!, edition.MIGRATIONS) } // reopen whatever is in place if the swap failed
})
ipcMain.handle('audit:list', (_e, q?: AuditQuery) => listAudit(need(), q))
ipcMain.handle('links:list', (_e, o?: Parameters<typeof listLinks>[1]) => listLinks(need(), o))
ipcMain.handle('links:set', (_e, a: number, b: number, status: Status) => setLinkStatus(need(), a, b, status))
ipcMain.handle('links:select', (_e, ids: number[]) => linkSelected(need(), ids))
ipcMain.handle('links:selState', (_e, ids: number[]) => selectionLinks(need(), ids))
ipcMain.handle('links:unselect', (_e, ids: number[]) => unlinkSelected(need(), ids))

// Small picture for lists, so 50 photos don't travel at full size. GIF and WEBP can't be resized here and go as they are.
const thumb = (mime: string, read: () => Buffer) => {
  if (!mime.startsWith('image/')) return null
  const b = read(), i = nativeImage.createFromBuffer(b)
  return i.isEmpty() ? `data:${mime};base64,${b.toString('base64')}` : i.resize({ width: 96 }).toDataURL()
}
const pickFiles = async () => (await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Photos, sketches, documents', extensions: ATTACH_EXT }] })).filePaths
function attach(entryId: number, src: string) {
  const d = need(), f = storeFile(FILES, fkey!, src)
  const id = d.prepare('INSERT INTO attachment (entry_id, name, mime, path) VALUES (?, ?, ?, ?)').run(entryId, f.name, f.mime, basename(f.path)).lastInsertRowid
  audit(d, 'attach', 'attachment', Number(id), { entryId, name: f.name })
}
ipcMain.handle('files:attach', async (_e, entryId: number) => {
  need()
  const srcs = await pickFiles()
  for (const src of srcs) { attach(entryId, src); await new Promise(setImmediate) } // let the window breathe between files
  return srcs.length
})
// Before the first save there is no entry yet: main remembers the picked paths, the renderer only gets a number for each.
const picked = new Map<number, string>()
let pickNo = 0
const pick = (src: string) => {
  const id = ++pickNo, mime = mimeOf(src), preview = thumb(mime, () => readFileSync(src))
  picked.set(id, src)
  return { id, name: basename(src), mime, preview }
}
ipcMain.handle('files:pick', async () => { need(); return (await pickFiles()).map(pick) })
// Dropped files: straight onto a saved entry, or remembered like picked ones. Names we can't take come back in `refused`.
ipcMain.handle('files:drop', async (_e, srcs: string[], entryId?: number) => {
  need()
  const files: ReturnType<typeof pick>[] = [], refused: string[] = []
  let added = 0
  for (const src of srcs) {
    try {
      if (!canAttach(src)) throw 0
      if (entryId) attach(entryId, src); else files.push(pick(src))
      added++
    } catch { refused.push(basename(src)) }
    await new Promise(setImmediate) // let the window breathe between files
  }
  return { files, added, refused }
})
// Encrypts the picked files into the saved entry; returns the names that could not be read (moved, drive removed).
ipcMain.handle('files:attachPicked', (_e, entryId: number, ids: number[]) => ids.flatMap((id) => {
  const src = picked.get(id)
  if (!src) return []
  picked.delete(id)
  try { attach(entryId, src); return [] } catch { return [basename(src)] }
}))
ipcMain.handle('files:list', (_e, entryId: number) => listFiles(need(), entryId).map((f) => ({ ...f, state: stateOf(f) })))
// Images come back as data URLs for preview; nothing decrypted touches the disk.
ipcMain.handle('files:preview', (_e, id: number) => {
  const a = need().prepare('SELECT mime, path FROM attachment WHERE id = ?').get(id) as { mime: string; path: string }
  return thumb(a.mime, () => decrypt(fkey!, readFileSync(att(a.path))))
})
// Files are read one by one in the background. PDFs and pictures go to the renderer's sandbox; Word and text are read here.
// The token ties a result to the hand-out, so a late one can't land after a lock or a restore.
const reading = new Map<number, number>()
let token = 0, wanted = 0 // wanted = the file on screen: read it before the others
const stateOf = (f: { id: number; state: FileState }): FileState => ([...reading.values()].includes(f.id) ? 'reading' : f.state)
const store = (id: number, text: string, ocr = false) => saveText(need(), id, text, edition.numbersIn(text).map((n) => n.key).join(' '), ocr)
ipcMain.handle('files:next', async () => {
  const d = need()
  for (let f; db === d && (f = nextWaiting(d, [...reading.values()], wanted)); await new Promise(setImmediate)) {
    const kind = kindOf(f.name)
    if (kind === 'other') { setState(d, f.id, 'none'); continue }
    try {
      const buf = decrypt(fkey!, readFileSync(att(f.path)))
      if (kind !== 'text') { reading.set(++token, f.id); return { token, kind, bytes: buf } }
      store(f.id, extname(f.name).toLowerCase() === '.txt' ? txtText(buf) : docxText(buf))
    } catch { setState(d, f.id, 'failed') }
  }
  return null
})
ipcMain.handle('files:text', (_e, t: number, text: string | null, ocr?: boolean) => {
  const id = reading.get(t); if (!id) return
  reading.delete(t)
  if (typeof text === 'string') store(id, text, !!ocr); else setState(need(), id, 'failed')
})
ipcMain.handle('files:again', (_e, id: number) => { setState(need(), id, 'waiting') })
ipcMain.handle('files:open', (_e, id: number) => {
  const d = need(), { path, skipped, ...f } = getFile(d, id)
  wanted = id
  return { ...f, state: stateOf(f), details: edition.detailsIn(f.text ?? ''), kind: kindOf(f.name), sno: (d.prepare('SELECT sno FROM entry WHERE id = ?').get(f.entry_id) as { sno: string }).sno, bytes: decrypt(fkey!, readFileSync(att(path))), found: edition.findIn(d, id) }
})
ipcMain.handle('files:found', (_e, id: number, kind: any, name: string, add: boolean) => (add ? edition.addFound(need(), id, kind, name) : (skipFound(need(), id, kind, name), 0)))
ipcMain.handle('files:export', async (_e, id: number) => {
  const d = need()
  const a = d.prepare('SELECT name, path FROM attachment WHERE id = ?').get(id) as { name: string; path: string }
  const r = await dialog.showSaveDialog(win, { defaultPath: a.name })
  if (r.canceled || !r.filePath) return false
  writeFileSync(r.filePath, decrypt(fkey!, readFileSync(att(a.path))))
  audit(d, 'export_file', 'attachment', id, { to: r.filePath })
  return true
})

edition.register(ipcMain.handle, need, () => win)
registerMapScheme()
ipcMain.handle('map:pack', () => packName())
ipcMain.handle('map:context', () => hasContext())

app.whenReady().then(() => {
  // packaged: edit + window menus only (no Reload / Developer Tools)
  if (app.isPackaged) Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: process.platform === 'darwin' ? 'appMenu' : 'fileMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]))
  handleMap()
  if (!app.isPackaged) app.setAccessibilitySupportEnabled(true) // dev: lets UI automation see the page

  // Offline only: refuse every request that isn't a local file or the dev server.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => {
    // dev also needs the dev server's hot-reload socket (ws://, same host)
    const ok = /^(file|devtools|map|data|blob):/.test(d.url) || d.url.replace(/^ws/, 'http').startsWith(process.env.ELECTRON_RENDERER_URL ?? '\0')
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
