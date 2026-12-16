import { useEffect, useRef, useState, type ReactNode } from 'react'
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

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.2} aria-hidden="true">
        <rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
      <div style={{ fontWeight: 600, color: 'var(--label-1)' }}>{title}</div>
      <div>{body}</div>
    </div>
  )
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
