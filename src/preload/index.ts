import { contextBridge, ipcRenderer, webUtils } from 'electron'
import extra from '@edition/preload'

export type AuthState = { firstRun: boolean; unlocked: boolean; lastLogin: string | null; hasRecovery: boolean; version: string }

type Item = { id: number; name: string }
export type Lists = { formations: (Item & { parent_id: number | null })[]; arms: Item[]; categories: Item[]; appointments: Item[]; locations: (Item & { lat: number; lon: number })[] }
export type Draft = import('../shared/validate').Draft
export type SaveResult = { ok: true; id: number; sno?: string; links: Found[] } | { ok: false; errors: Record<string, string>; duplicates?: Duplicate[] }
export type AuditRow = { id: number; at: string; action: string; entity: string | null; entity_id: number | null; detail: string | null; sno: string | null }
export type Duplicate = { id: number; sno: string; date: string; location: string; input: string; score: number }
export type { Filter } from '../main/entries'
export type Found = import('../main/links').Found
export type LinkPair = import('../main/links').Pair
export type LinkStatus = import('../main/links').Status
export type ProfileKind = import('../main/insight').Kind
export type Profile = Omit<ReturnType<typeof import('../main/insight').profile>, 'entries'> & { entries: Entry[] }
export type TimelineLink = { id: number; sno: string; status: LinkStatus; why: string }
export type TimelineDay = { date: string; entries: (Entry & { links: TimelineLink[] })[] }
export type ReportOpts = import('../main/reports').ReportOpts
export type Dashboard = Omit<ReturnType<typeof import('../main/insight').dashboard>, 'latest' | 'high_unlinked'> & { latest: Entry[]; high_unlinked: { count: number; entries: Entry[] } }
export type Entry = Draft & { id: number; sno: string; location: string; formation: string; arm: string; category: string; appointments: string | null; appointment_ids_json: string; attachment_count: number; file_hit?: string; created_at: string; link: 'linked' | 'pending' | 'none'; lat: number | null; lon: number | null }

export type FileRow = import('../main/attachments').FileRow
export type OpenFile = FileRow & { entry_id: number; sno: string; kind: import('../main/attachments').FileKind; bytes: Uint8Array<ArrayBuffer>; text: string | null; ocr: number; found: import('../main/attachments').Found[]; details: import('../main/details').Detail[] }
export type PickedFile = { id: number; name: string; mime: string; preview: string | null }

const api = {
  authState: () => ipcRenderer.invoke('auth:state') as Promise<AuthState>,
  unlock: (pw: string) => ipcRenderer.invoke('auth:unlock', pw) as Promise<{ ok: boolean; error?: string; recovery?: string }>,
  recover: (code: string, pw: string) => ipcRenderer.invoke('auth:recover', code, pw) as Promise<{ ok: boolean; error?: string }>,
  changePassword: (oldPw: string, pw: string) => ipcRenderer.invoke('auth:change', oldPw, pw) as Promise<{ ok: boolean; error?: string }>,
  newRecovery: () => ipcRenderer.invoke('auth:newRecovery') as Promise<string>,
  lock: () => ipcRenderer.invoke('auth:lock'),
  onLocked: (fn: () => void) => { ipcRenderer.on('locked', fn) },
  lists: () => ipcRenderer.invoke('lists:get') as Promise<Lists>,
  addListItem: (kind: string, item: { name: string; parent_id?: number; lat?: number; lon?: number }) => ipcRenderer.invoke('lists:add', kind, item) as Promise<number>,
  removeListItem: (kind: string, id: number) => ipcRenderer.invoke('lists:remove', kind, id) as Promise<{ ok: true } | { ok: false; error: string }>,
  entries: (limit?: number) => ipcRenderer.invoke('entries:list', limit) as Promise<Entry[]>,
  entry: (id: number) => ipcRenderer.invoke('entries:get', id) as Promise<Entry>,
  createEntry: (d: Draft, force?: boolean) => ipcRenderer.invoke('entries:create', d, force) as Promise<SaveResult>,
  updateEntry: (id: number, d: Draft, force?: boolean) => ipcRenderer.invoke('entries:update', id, d, force) as Promise<SaveResult>,
  search: (f: import('../main/entries').Filter) => ipcRenderer.invoke('entries:search', f) as Promise<Entry[]>,
  deleteEntry: (id: number) => ipcRenderer.invoke('entries:delete', id),
  undeleteEntry: (id: number) => ipcRenderer.invoke('entries:undelete', id),
  attach: (entryId: number) => ipcRenderer.invoke('files:attach', entryId) as Promise<number>,
  // before the first save: pick now, attach once the entry exists
  pickFiles: () => ipcRenderer.invoke('files:pick') as Promise<PickedFile[]>,
  // the path is looked up here, so the page never sees it and can't make one up
  dropFiles: (files: File[], entryId?: number) => ipcRenderer.invoke('files:drop', files.map((f) => webUtils.getPathForFile(f)), entryId) as Promise<{ files: PickedFile[]; added: number; refused: string[] }>,
  attachPicked: (entryId: number, ids: number[]) => ipcRenderer.invoke('files:attachPicked', entryId, ids) as Promise<string[]>,
  files: (entryId: number) => ipcRenderer.invoke('files:list', entryId) as Promise<FileRow[]>,
  preview: (id: number) => ipcRenderer.invoke('files:preview', id) as Promise<string | null>,
  openFile: (id: number) => ipcRenderer.invoke('files:open', id) as Promise<OpenFile>,
  // reading in the background: take the next waiting file, hand its text back (null = could not be read)
  nextFile: () => ipcRenderer.invoke('files:next') as Promise<{ token: number; kind: 'pdf' | 'image'; bytes: Uint8Array<ArrayBuffer> } | null>,
  fileText: (token: number, text: string | null, ocr?: boolean) => ipcRenderer.invoke('files:text', token, text, ocr) as Promise<void>,
  readAgain: (id: number) => ipcRenderer.invoke('files:again', id) as Promise<void>,
  // something found in a file: add = put it on the entry (returns the number of possible links), else ignore it from now on
  decideFound: (id: number, kind: string, name: string, add: boolean) => ipcRenderer.invoke('files:found', id, kind, name, add) as Promise<number>,
  exportFile: (id: number) => ipcRenderer.invoke('files:export', id) as Promise<boolean>,
  dashboard: (o?: { quietDays?: number }) => ipcRenderer.invoke('insight:dashboard', o) as Promise<Dashboard>,
  // location / formation (with sub-formations) / appointment
  profile: (kind: ProfileKind, id: number) => ipcRenderer.invoke('insight:profile', kind, id) as Promise<Profile>,
  // a profile's timeline = the same filter, e.g. { location_id }
  timeline: (f?: import('../main/entries').Filter) => ipcRenderer.invoke('insight:timeline', f) as Promise<TimelineDay[]>,
  reportHtml: (o: ReportOpts) => ipcRenderer.invoke('reports:html', o) as Promise<string>,
  savePdf: (o: ReportOpts) => ipcRenderer.invoke('reports:pdf', o) as Promise<boolean>,
  saveExcel: (o: ReportOpts) => ipcRenderer.invoke('reports:xlsx', o) as Promise<boolean>,
  // folder pickers live in main; backup returns the new folder, or null if cancelled
  backup: () => ipcRenderer.invoke('backup:run') as Promise<string | null>,
  dataInfo: () => ipcRenderer.invoke('data:info') as Promise<ReturnType<typeof import('../main/backup').dataInfo> & { dev: boolean }>,
  addDemo: () => ipcRenderer.invoke('dev:demo') as Promise<number>,
  mapShot: (r: { x: number; y: number; width: number; height: number }) => ipcRenderer.invoke('map:shot', r) as Promise<string>,
  mapPack: () => ipcRenderer.invoke('map:pack') as Promise<string | null>,
  mapContext: () => ipcRenderer.invoke('map:context') as Promise<boolean>,
  showData: (which: 'data' | 'backup') => ipcRenderer.invoke('data:show', which) as Promise<void>,
  restore: () => ipcRenderer.invoke('backup:restore') as Promise<{ ok: true; entries: number } | { ok: false; error?: string }>,
  // review queue by default; { decided: true } = history; entry_id = links of one entry
  audit: (q?: import('../main/db').AuditQuery) => ipcRenderer.invoke('audit:list', q) as Promise<AuditRow[]>,
  links: (o?: { decided?: boolean; status?: LinkStatus; entry_id?: number; entry_ids?: number[]; limit?: number }) => ipcRenderer.invoke('links:list', o) as Promise<LinkPair[]>,
  setLinkStatus: (a: number, b: number, status: Exclude<LinkStatus, 'possible'>) => ipcRenderer.invoke('links:set', a, b, status) as Promise<void>,
  undoLink: (a: number, b: number) => ipcRenderer.invoke('links:set', a, b, 'possible') as Promise<void>,
  linkSelected: (ids: number[]) => ipcRenderer.invoke('links:select', ids) as Promise<number>,
  selectionLinks: (ids: number[]) => ipcRenderer.invoke('links:selState', ids) as Promise<{ pairs: number; linked: number }>,
  unlinkSelected: (ids: number[]) => ipcRenderer.invoke('links:unselect', ids) as Promise<number>
}

contextBridge.exposeInMainWorld('api', { ...api, ...extra })
export type Api = typeof api
