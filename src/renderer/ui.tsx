import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Lists } from '../preload'
import { createPortal } from 'react-dom'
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
  return f.map((x) => ({ id: x.id, parent_id: x.parent_id, depth: path(x.id).length - 1, label: path(x.id).join(' › '), name: x.name }))
}

// Press and hold to confirm; letting go early cancels.
export function HoldButton({ ms = 1200, onConfirm, children, cls = '' }: { ms?: number; onConfirm: () => void; children: ReactNode; cls?: string }) {
  const [holding, setHolding] = useState(false)
  const t = useRef<number>(0)
  const start = () => { setHolding(true); t.current = window.setTimeout(() => { setHolding(false); onConfirm() }, ms) }
  const stop = () => { setHolding(false); clearTimeout(t.current) }
  return (
    <button type="button" className={`btn hold ${cls} ${holding ? 'on' : ''}`} style={{ ['--ms' as string]: `${ms}ms` }}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}
      onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start() }} onKeyUp={stop}>
      <span className="hold-fill" aria-hidden="true" />
      <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6 }}>{holding ? 'Keep holding…' : children}</span>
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

// State that outlives its page: coming back to a module finds it as it was left. Kept in memory only.
const kept = new Map<string, unknown>()
export function useKept<T>(key: string, init: T) {
  const [v, set] = useState<T>(kept.has(key) ? (kept.get(key) as T) : init)
  useEffect(() => { kept.set(key, v) }, [key, v])
  return [v, set] as const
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

export type Opt = { value: string; label: string; depth?: number; parent?: string } // parent set = fold-out tree

// Dropdown that opens below its button (native macOS menus cover the button). Arrows, Enter, Esc and type-ahead work.
export function Select({ value, onChange, options, placeholder, label, id, invalid }: { value: string; onChange: (v: string) => void; options: Opt[]; placeholder: string; label?: string; id?: string; invalid?: boolean }) {
  const [open, setOpen] = useState(false), [hi, setHi] = useState(0), [up, setUp] = useState(false)
  const wrap = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null)
  // Tree mode (options carry parent): only roots and children of opened rows are listed, in tree order.
  const tree = options.some((o) => o.parent != null)
  const [unfold, setUnfold] = useState<Set<string>>(new Set())
  const kids = useMemo(() => { const m = new Map<string, Opt[]>(); for (const o of options) { const p = o.parent ?? ''; m.set(p, [...(m.get(p) ?? []), o]) } return m }, [options])
  const shown = useMemo(() => {
    if (!tree) return options
    const out: Opt[] = [], walk = (p: string, d: number) => { for (const o of kids.get(p) ?? []) { out.push({ ...o, depth: d }); if (unfold.has(o.value)) walk(o.value, d + 1) } }
    walk('', 0); return out
  }, [tree, options, kids, unfold])
  const all: Opt[] = [{ value: '', label: placeholder }, ...shown]
  const cur = [{ value: '', label: placeholder }, ...options].find((o) => o.value === value) ?? all[0]
  const flipFold = (v: string, on?: boolean) => setUnfold((u) => { const n = new Set(u); (on ?? !n.has(v)) ? n.add(v) : n.delete(v); return n })
  useEffect(() => {
    if (!open) return
    const off = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('mousedown', off)
    return () => removeEventListener('mousedown', off)
  }, [open])
  useEffect(() => { if (open) list.current?.children[hi]?.scrollIntoView({ block: 'nearest' }) }, [open, hi])
  const show = () => {
    // open the tree down to the current choice
    if (tree) { const up = new Set<string>(); let p = options.find((o) => o.value === value)?.parent; while (p) { up.add(p); p = options.find((o) => o.value === p)?.parent } setUnfold(up) }
    // not enough room below (bottom of the window): open upward instead of running off the page
    const r = wrap.current!.getBoundingClientRect(); setUp(innerHeight - r.bottom < 300 && r.top > innerHeight - r.bottom)
    setHi(0); setOpen(true)
  }
  useEffect(() => { if (open) setHi(Math.max(0, all.findIndex((o) => o.value === value))) }, [open])
  const pick = (o: Opt) => { onChange(o.value); setOpen(false) }
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.stopPropagation(); return setOpen(false) }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) return show(); setHi((h) => (h + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length) }
    else if ((e.key === 'Enter' || e.key === ' ') && open) { e.preventDefault(); pick(all[hi]) }
    else if (tree && open && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && kids.has(all[hi]?.value)) { e.preventDefault(); flipFold(all[hi].value, e.key === 'ArrowRight') }
    else if (e.key.length === 1 && /\S/.test(e.key)) { const i = all.findIndex((o, j) => j > 0 && o.label.toLowerCase().startsWith(e.key.toLowerCase())); if (i > 0) { setHi(i); if (!open) onChange(all[i].value) } }
  }
  return (
    <div ref={wrap} className={`sel ${open ? 'open' : ''} ${invalid ? 'invalid' : ''}`}>
      <button type="button" id={id} className={`sel-btn ${value ? '' : 'ph'}`} aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span className="sel-v">{cur.label}</span><Ic n="chevron" cls="sel-ic" />
      </button>
      {open && (
        <ul ref={list} className={`sel-menu ${up ? 'up' : ''}`} role="listbox">
          {all.map((o, i) => (
            <li key={o.value || '_'} role="option" aria-selected={o.value === value} className={`${i === hi ? 'hi' : ''} ${o.value === value ? 'on' : ''} ${i === 0 ? 'ph' : ''}`}
              style={{ paddingLeft: 10 + (o.depth ?? 0) * 14 }} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(o) }}>
              {tree && i > 0 && (kids.has(o.value)
                ? <button type="button" tabIndex={-1} className={`sel-fold ${unfold.has(o.value) ? 'on' : ''}`} aria-label={unfold.has(o.value) ? `Close ${o.label}` : `Open ${o.label}`}
                    onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); flipFold(o.value) }}><Ic n="chevron" /></button>
                : <span className="sel-fold-gap" />)}
              <span>{o.label}</span>{o.value === value && o.value && <Ic n="check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Toasts: call toast() from anywhere; <Toasts /> in the shell shows them.
type ToastT = { id: number; msg: string; action?: [string, () => void]; out?: boolean }
let toasts: ToastT[] = [], tid = 0
const subs = new Set<(t: ToastT[]) => void>()
const emit = () => subs.forEach((f) => f([...toasts]))
const drop = (id: number) => {
  toasts = toasts.map((t) => (t.id === id ? { ...t, out: true } : t)); emit()
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); emit() }, 260)
}
export function toast(msg: string, action?: [string, () => void]) {
  const id = ++tid
  toasts = [...toasts.slice(-3), { id, msg, action }]; emit()
  setTimeout(() => drop(id), action ? 6000 : 3200)
}
export function Toasts() {
  const [list, set] = useState<ToastT[]>([])
  useEffect(() => { subs.add(set); return () => { subs.delete(set) } }, [])
  return (
    <div className="toasts" role="status" aria-live="polite">{list.map((t) => (
      <div key={t.id} className={`toast ${t.out ? 'out' : ''}`}><Ic n="check" /><span>{t.msg}</span>
        {t.action && <button type="button" onClick={() => { t.action![1](); drop(t.id) }}>{t.action[0]}</button>}</div>
    ))}</div>
  )
}

// A ghost of `el` arcs into `target` and fades; then `done` runs. Skipped with reduced motion.
export function fly(el: HTMLElement | null, target: HTMLElement | null, done: () => void) {
  if (!el || !target || matchMedia('(prefers-reduced-motion: reduce)').matches) return done()
  const a = el.getBoundingClientRect(), b = target.getBoundingClientRect(), ghost = el.cloneNode(true) as HTMLElement
  Object.assign(ghost.style, { position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, margin: '0', zIndex: '95', pointerEvents: 'none', boxShadow: 'var(--shadow-pop)' })
  document.body.append(ghost); el.style.visibility = 'hidden'
  const dx = b.left + 12 - a.left, dy = b.top + Math.min(b.height, 40) / 2 - a.top - a.height / 2
  ghost.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx * 0.45}px,${dy * 0.45 - 24}px) scale(.75)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px,${dy}px) scale(.3)`, opacity: 0 }
  ], { duration: 640, easing: 'cubic-bezier(.45,0,.2,1)' }).onfinish = () => { ghost.remove(); done() }
}

// Shows a recovery key once, with copy; used after first-run setup and from Settings.
export function RecoveryKey({ code, onDone, done = 'I have written it down' }: { code: string; onDone: () => void; done?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="rk reveal">
      <p className="rk-t"><Ic n="shield" />Recovery key</p>
      <code className="rk-code num" aria-label="Recovery key">{code}</code>
      <p className="hint">Write it on paper and keep it locked away, apart from this computer. If the password is forgotten, this key is the only way back in. It is shown only now.</p>
      <div className="rk-act">
        <button type="button" className="btn sm" onClick={() => { navigator.clipboard.writeText(code); setCopied(true) }}><Ic n={copied ? 'check' : 'sheet'} />{copied ? 'Copied' : 'Copy'}</button>
        <button type="button" className="btn primary" onClick={onDone}>{done}</button>
      </div>
    </div>
  )
}

// Marks each typed word inside s (case blind), for search results.
export function Hl({ s, q }: { s?: string | null; q?: string }) {
  const words = q?.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!s || !words?.length) return <>{s}</>
  return <>{s.split(new RegExp(`(${words.join('|')})`, 'gi')).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))}</>
}

// ⋯ on an entry row: Edit / Delete. The menu is portalled and fixed so scrolling cards never clip it.
export function RowMenu({ sno, onEdit, onDelete }: { sno: string; onEdit: () => void; onDelete: () => void }) {
  const [at, setAt] = useState<{ x: number; y: number }>()
  useEffect(() => {
    if (!at) return
    const off = () => setAt(undefined)
    addEventListener('mousedown', off); addEventListener('scroll', off, true); addEventListener('blur', off)
    return () => { removeEventListener('mousedown', off); removeEventListener('scroll', off, true); removeEventListener('blur', off) }
  }, [at])
  const item = (label: string, run: () => void, cls = '') => <button className={`rm-i ${cls}`} role="menuitem" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setAt(undefined); run() }}>{label}</button>
  return <>
    <button className="btn sm icon ghost rm-btn" aria-label={`Actions for ${sno}`} aria-haspopup="menu" aria-expanded={!!at}
      onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setAt(at ? undefined : { x: r.right - 160, y: r.bottom + 4 }) }}>⋮</button>
    {at && createPortal(<div className="rm-menu" role="menu" style={{ left: at.x, top: at.y }}>{item('Edit entry', onEdit)}{item('Delete entry', onDelete, 'danger')}</div>, document.body)}
  </>
}

// a row click opens details unless it hit the checkbox or the ⋮ menu
export const blankClick = (e: { target: EventTarget }) => !(e.target as HTMLElement).closest('.ck,.rm-btn,.rm-menu,input,label')

// Text cut short with "…" anywhere in the app shows in full on hover. data-tip gives an element its own text.
export function Tips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; up: boolean; end: boolean }>()
  useEffect(() => {
    let t = 0, on: Element | null = null
    const hide = () => { clearTimeout(t); on = null; setTip(undefined) }
    const cut = (el: HTMLElement) => {
      if (el instanceof HTMLInputElement) return el.type === 'text' || el.type === 'search' ? el.scrollWidth > el.clientWidth + 1 : false
      const c = getComputedStyle(el); if (c.overflowX === 'visible') return false
      return (c.textOverflow === 'ellipsis' || c.whiteSpace === 'nowrap') ? el.scrollWidth > el.clientWidth + 1 : c.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1
    }
    const over = (e: PointerEvent) => {
      let el = e.target instanceof HTMLElement ? e.target : null, text = ''
      for (let i = 0; el && i < 4; i++, el = el.parentElement) {
        if (el.dataset.tip) { text = el.dataset.tip; break }
        if (cut(el)) { text = el instanceof HTMLInputElement ? el.value : el.innerText; break }
      }
      if (el && el === on) return
      hide(); if (!el || !text.trim()) return
      on = el; const at = el, x = e.clientX
      t = window.setTimeout(() => {
        const r = at.getBoundingClientRect(), own = !!at.dataset.tip, up = own ? r.top > 80 : innerHeight - r.bottom < 120, end = own && x > innerWidth / 2 // grows away from the nearer edge
        setTip({ text: text.trim().slice(0, 600), x: end ? Math.max(8, innerWidth - x - 40) : Math.max(8, own ? x - 40 : Math.min(innerWidth - 372, r.left)), y: up ? innerHeight - r.top + 6 : r.bottom + 6, up, end })
      }, at.dataset.tip ? 60 : 250)
    }
    addEventListener('pointerover', over); addEventListener('scroll', hide, true); addEventListener('pointerdown', hide); addEventListener('keydown', hide); document.documentElement.addEventListener('pointerleave', hide)
    return () => { hide(); removeEventListener('pointerover', over); removeEventListener('scroll', hide, true); removeEventListener('pointerdown', hide); removeEventListener('keydown', hide); document.documentElement.removeEventListener('pointerleave', hide) }
  }, [])
  return tip ? createPortal(<div className="tip" role="tooltip" style={{ [tip.end ? 'right' : 'left']: tip.x, [tip.up ? 'bottom' : 'top']: tip.y }}>{tip.text}</div>, document.body) : null
}
