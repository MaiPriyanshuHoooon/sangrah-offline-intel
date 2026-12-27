import type { Api, SaveResult, TimelineLink } from '../preload'
import type { Extra } from './preload'
import type { Filter } from './entries'
import type { Kind } from './insight'
import type { ReportOpts } from './reports'
import type { PDraft, PEntry, PLists } from './shared'

// window.api with the police types: same channels, police data behind them.
type Own = {
  lists: () => Promise<PLists>
  entries: (limit?: number) => Promise<PEntry[]>; entry: (id: number) => Promise<PEntry>; search: (f: Filter) => Promise<PEntry[]>
  createEntry: (d: PDraft, force?: boolean) => Promise<SaveResult>; updateEntry: (id: number, d: PDraft, force?: boolean) => Promise<SaveResult>
  dashboard: () => Promise<PDash>; profile: (kind: Kind, id: number) => Promise<PProfile>
  timeline: (f?: Filter) => Promise<{ date: string; entries: (PEntry & { links: TimelineLink[] })[] }[]>
  reportHtml: (o: ReportOpts) => Promise<string>; savePdf: (o: ReportOpts) => Promise<boolean>; saveExcel: (o: ReportOpts) => Promise<boolean>
}
export type PDash = ReturnType<typeof import('./insight').dashboard>
export type PProfile = ReturnType<typeof import('./insight').profile>
export const api = window.api as unknown as Omit<Api, keyof Own> & Own & Extra
