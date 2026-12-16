import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import type { AuthState } from '../preload'

const NAV = ['Dashboard', 'New entry', 'Search and link', 'Map', 'Profiles', 'Reports', 'Settings'] as const

const fmtDate = (d: Date) => d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const fmtTime = (d: Date) => d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '') + ' h'

const Icon = ({ d, size = 18 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
)
const LOCK = <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>
const EYE = <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
const EYE_OFF = <><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>

// One shape for both: in light it's a moon (switch to dark), in dark a sun. CSS morphs between them.
function ThemeIcon() {
  return (
    <svg className="theme-icon" width={18} height={18} viewBox="0 0 24 24" aria-hidden="true">
      <mask id="moon-cut"><rect width="24" height="24" fill="#fff" /><circle className="cut" cx="12" cy="12" r="7" fill="#000" /></mask>
      <circle className="core" cx="12" cy="12" r="5" fill="currentColor" mask="url(#moon-cut)" />
      <g className="rays" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round">
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </g>
    </svg>
  )
}

function Mark({ size = 44 }: { size?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: size * 0.27, background: 'var(--tint)', color: 'var(--on-tint, #fff)', display: 'grid', placeItems: 'center' }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
        <path d="M4 6h16M4 12h16M4 18h10" />
      </svg>
    </div>
  )
}

function LockScreen({ state, onUnlock }: { state: AuthState; onUnlock: () => void }) {
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10_000); return () => clearInterval(t) }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await window.api.unlock(pw)
    setBusy(false)
    if (r.ok) return onUnlock()
    setError(r.error ?? 'Could not unlock.')
    setPw('')
  }

  return (
    <div className="lock">
      <div className="strip">Authorised access only</div>
      <div style={{ display: 'grid', placeItems: 'center', gap: 20 }}>
        <div style={{ textAlign: 'center', color: 'var(--label-2)' }}>
          <div style={{ fontSize: 44, fontWeight: 300, color: 'var(--label-1)', letterSpacing: '-.02em' }} className="num">{fmtTime(now)}</div>
          <div>{now.toLocaleDateString('en-IN', { weekday: 'long' })}, {fmtDate(now)}</div>
        </div>
        <form key={error} onSubmit={submit} className={`card lock-card ${error ? 'shake' : ''}`}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <Mark />
            <div>
              <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '.08em' }}>SANGRAH</div>
              <div style={{ color: 'var(--label-2)', fontSize: 13 }}>Input Management and Analysis</div>
            </div>
          </div>
          <div style={{ color: 'var(--label-2)' }}>{state.firstRun ? 'First use. Set the operator password (8+ characters).' : 'Enter the operator password to unlock.'}</div>
          <div style={{ position: 'relative' }}>
            <input className="field" type={show ? 'text' : 'password'} autoFocus value={pw} aria-label="Password" aria-invalid={!!error}
              style={{ paddingRight: 40, height: 40 }}
              onChange={(e) => { setPw(e.target.value); setError('') }}
              onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))} />
            <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}
              style={{ position: 'absolute', right: 4, top: 4 }}>
              <Icon d={show ? EYE_OFF : EYE} size={16} />
            </button>
          </div>
          {(error || caps) && <div style={{ color: error ? 'var(--bad)' : 'var(--warn)', fontSize: 13 }}>{error || 'Caps Lock is on.'}</div>}
          <button className="btn primary" style={{ height: 40 }} disabled={busy}>{busy ? 'Unlocking…' : state.firstRun ? 'Set password' : 'Unlock'}</button>
          <div style={{ fontSize: 12, color: 'var(--label-3)', display: 'flex', gap: 6, alignItems: 'center' }}>
            <Icon d={LOCK} size={13} /> All activity on this workstation is logged.
          </div>
        </form>
      </div>
      <div className="lock-foot">
        <span>v{state.version} · Offline workstation</span>
        <span>{state.lastLogin ? `Last login ${fmtDate(new Date(state.lastLogin))}, ${fmtTime(new Date(state.lastLogin))}` : ''}</span>
      </div>
      <div className="strip">Authorised access only</div>
    </div>
  )
}

function toggleTheme(e: MouseEvent) {
  const root = document.documentElement
  const flip = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'paper' : 'dark'; localStorage.theme = root.dataset.theme }
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect() // keyboard clicks have no pointer position
  root.style.setProperty('--x', `${e.clientX || r.left + r.width / 2}px`)
  root.style.setProperty('--y', `${e.clientY || r.top + r.height / 2}px`)
  document.startViewTransition ? document.startViewTransition(flip) : flip()
}

function Shell() {
  const [view, setView] = useState<(typeof NAV)[number]>('Dashboard')
  const dark = document.documentElement.dataset.theme === 'dark'
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', height: '100%' }}>
      <nav style={{ background: 'var(--chrome)', padding: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px 16px' }}>
          <Mark size={26} /><span style={{ fontWeight: 600, letterSpacing: '.08em' }}>SANGRAH</span>
        </div>
        {NAV.map((n) => (
          <button key={n} className="btn" onClick={() => setView(n)} aria-current={view === n}
            style={{ textAlign: 'left', background: view === n ? 'var(--tint-fill)' : 'transparent', color: view === n ? 'var(--label-1)' : 'var(--label-2)', fontWeight: view === n ? 500 : 400 }}>
            {n}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', gap: 4, padding: '0 4px' }}>
          <button className="icon-btn" onClick={toggleTheme} aria-label={dark ? 'Light theme' : 'Dark theme'} title={dark ? 'Light theme' : 'Dark theme'}>
            <ThemeIcon />
          </button>
          <button className="icon-btn lock-btn" onClick={() => window.api.lock()} aria-label="Lock" title="Lock">
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" aria-hidden="true">
              <rect x="5" y="11" width="14" height="10" rx="2" /><path className="shackle" d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </button>
        </div>
      </nav>
      <main style={{ padding: 28, overflow: 'auto' }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{view}</h1>
      </main>
    </div>
  )
}

export default function App() {
  const [state, setState] = useState<AuthState | null>(null)
  const [, rerender] = useState(0)
  useEffect(() => {
    if (localStorage.theme) document.documentElement.dataset.theme = localStorage.theme
    window.api.authState().then(setState)
    window.api.onLocked(() => window.api.authState().then(setState))
    // re-render on theme change so the sun/moon icon follows
    const mo = new MutationObserver(() => rerender((n) => n + 1))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  if (!state) return null
  return state.unlocked ? <Shell /> : <LockScreen state={state} onUnlock={() => window.api.authState().then(setState)} />
}
