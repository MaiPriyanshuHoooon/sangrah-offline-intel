import type { ReactNode } from 'react'
import type { Lists } from '../preload'

// What the shared shell gives an edition's pages, and what each edition's ui.tsx must export (as `ui`).
export type Ctx = {
  view: string; lists: any; editId?: number; q: string; focus?: { id: number; n: number }; only?: number[]; setOnly: (ids?: number[]) => void
  go: (v: string, id?: number) => void; reload: () => Promise<unknown>
  open: (id: number) => void; select: (id: number) => void; setSel: (id: number) => void; show: (id: number) => void
  toReport: (ids: number[]) => void; toProfile: (kind: any, id: number, name?: string, el?: HTMLElement) => void
  prof?: { kind: any; id: number; name?: string }; scope?: any; setScope: (s: any) => void; picks?: number[]; setPicks: (ids?: number[]) => void
}
export type EditionUi = {
  nav: [view: string, icon: string, label: string, tiny: string][]
  page: (c: Ctx) => ReactNode // every view except audit and settings, which are shared
  details: (e: any) => ReactNode // <dt>/<dd> rows of the details panel
  badges?: (e: any) => ReactNode
  profiles: (lists: any) => { kind: string; id: number; label: string; icon: string }[] // for the command palette
  find?: (text: string) => Promise<{ kind: string; id: number; label: string; icon: string }[]> // profiles that aren't in the lists
  settingsExtra?: (c: { lists: any; reload: () => void; kind: string }) => ReactNode
}
export type { Lists }
