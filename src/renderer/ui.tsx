import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Lists } from '../preload'
import { I } from './icons'

// Stroke icon from the option 6 set (static markup, no user data).
export const Ic = ({ n, cls = '' }: { n: string; cls?: string }) => (
  <svg className={`ic ${cls}`} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: I[n] ?? '' }} />
)

export const Icon = ({ d, size = 18 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)

export const fmtDate = (iso: string) => new Date(iso + (iso.length === 10 ? 'T00:00' : '')).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' })

// "Northern Command › XIV Corps › 3 Div" for each formation id.
export function formationPaths(f: Lists['formations']) {
  const byId = new Map(f.map((x) => [x.id, x]))
  const path = (id: number): string[] => { const x = byId.get(id)!; return x.parent_id ? [...path(x.parent_id), x.name] : [x.name] }
  return f.map((x) => ({ id: x.id, depth: path(x.id).length - 1, label: path(x.id).join(' › '), name: x.name }))
}

// Press and hold to confirm; letting go early cancels.
export function HoldButton({ ms = 1200, onConfirm, children }: { ms?: number; onConfirm: () => void; children: ReactNode }) {
  const [holding, setHolding] = useState(false)
  const t = useRef<number>(0)
  const start = () => { setHolding(true); t.current = window.setTimeout(() => { setHolding(false); onConfirm() }, ms) }
  const stop = () => { setHolding(false); clearTimeout(t.current) }
  return (
    <button type="button" className={`btn hold ${holding ? 'on' : ''}`} style={{ ['--ms' as string]: `${ms}ms` }}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start() }} onKeyUp={stop}>
      <span className="hold-fill" aria-hidden="true" />
      <span style={{ position: 'relative' }}>{holding ? 'Keep holding…' : children}</span>
    </button>
  )
}

// Empty state with the bare-blotter figure, as in option 6.
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return <div className="empty" role="status"><Folios empty /><b>{title}</b><p>{body}</p>{children}</div>
}

// Hairline "register" figure: a pile of folios (lock screen) or a bare blotter (empty states).
export function Folios({ empty = false }: { empty?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let h: { destroy: () => void } | undefined
    import('./hairline.js').then(() => {
      const w = window as unknown as { HL: any; HL_FIG: any }, slot = ref.current
      if (!slot || !w.HL_FIG) return
      w.HL.inject(document)
      const stage = slot.appendChild(document.createElement('div'))
      if (empty) stage.setAttribute('data-empty', '')
      stage.setAttribute('data-hairline', w.HL_FIG.name)
      const svg = w.HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, stage)
      const out = slot.querySelector('.hl-read')
      h = w.HL_FIG.mount({ stage, svg, read: { set textContent(v: string) { if (out) out.textContent = v } } }, w.HL_FIG.range[1])
    })
    return () => { h?.destroy(); ref.current?.querySelector('[data-hairline]')?.remove() }
  }, [empty])
  return <div ref={ref} className={`hl-slot ${empty ? '' : 'big'}`} aria-hidden="true">{!empty && <span className="hl-read">rest</span>}</div>
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Number that counts up on mount (ease-out expo, 900 ms).
export function Count({ to }: { to: number }) {
  const [v, setV] = useState(reduced() ? to : 0)
  useEffect(() => {
    if (reduced()) return setV(to)
    const t0 = performance.now(); let raf = 0
    const step = (t: number) => { const p = Math.min(1, (t - t0) / 900); setV(p >= 1 ? to : Math.round(to * (1 - 2 ** (-10 * p)))); if (p < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{v.toLocaleString('en-IN')}</>
}

// Segmented control with the sliding highlight.
export function Seg<T extends string>({ items, value, onChange, sm }: { items: [T, ReactNode][]; value: T; onChange: (v: T) => void; sm?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), hl = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const on = ref.current?.querySelector<HTMLElement>('button.on')
    if (on && hl.current) Object.assign(hl.current.style, { width: `${on.offsetWidth}px`, transform: `translateX(${on.offsetLeft}px)` })
  })
  return (
    <div ref={ref} className={`seg ${sm ? 'sm' : ''}`} role="tablist">
      <span ref={hl} className="seg-hl" aria-hidden="true" />
      {items.map(([v, l]) => <button key={v} type="button" role="tab" aria-selected={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export const catKey = (c: string) => c.replace(/[^a-z]/gi, '').toLowerCase()
export const CatChip = ({ c }: { c: string }) => <span className="chip" data-cat={catKey(c)}>{c}</span>
export const LinkBadge = ({ l }: { l: 'linked' | 'pending' | 'none' }) =>
  l === 'linked' ? <span className="badge linked"><Ic n="link" />Linked</span> : l === 'pending' ? <span className="badge pending"><Ic n="clock" />Pending</span> : <span className="badge">Unlinked</span>

// Loading state: real card shells with shimmering lines, so the layout is there before the data.
export function Skeleton({ rows = 5, stats = false }: { rows?: number; stats?: boolean }) {
  return (
    <div className="sk-wrap" aria-busy="true" aria-label="Loading">
      {stats && <div className="sk-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="card sk-card"><span className="sk sk-l" style={{ width: '50%' }} /><span className="sk sk-v" /><span className="sk sk-l" style={{ width: '70%' }} /></div>)}</div>}
      <div className="card sk-card">
        <span className="sk sk-l" style={{ width: 140, height: 14 }} />
        {Array.from({ length: rows }, (_, i) => <div key={i} className="sk-row"><span className="sk sk-l" style={{ width: 64 }} /><span className="sk sk-l" style={{ width: 48 }} /><span className="sk sk-l" style={{ flex: 1 }} /><span className="sk sk-l" style={{ width: 70 }} /></div>)}
      </div>
    </div>
  )
}
