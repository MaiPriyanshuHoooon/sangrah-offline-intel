import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import logo from '../../build/icon.svg?url'
import logo3d from '../../build/logo-3d.svg?url'
import { flushSync } from 'react-dom'
import type { AuthState, Lists } from '../preload'
import { PW_RULES, strongPassword } from '../shared/validate'
import { Ic, RecoveryKey, Skeleton, Toasts, toast } from './ui'
import LockRadar from './views/LockRadar'
import EntryForm from './views/EntryForm'
import Register from './views/Register'
import Audit from './views/Audit'
import MapView from './views/MapView'
import Profile from './views/Profile'
import Report, { type Scope } from './views/Report'
import type { ProfileKind } from '../preload'
import Settings from './views/Settings'
import Inspector from './views/Inspector'
import Palette from './views/Palette'
import Dashboard from './views/Dashboard'

export type View = 'dashboard' | 'entry' | 'search' | 'map' | 'profile' | 'report' | 'audit' | 'settings'
const NAV: [View, string, string, string][] = [
  ['dashboard', 'dashboard', 'Dashboard', 'Dash'], ['entry', 'entry', 'New entry', 'New'], ['search', 'search', 'Search and link', 'Find'],
  ['map', 'map', 'Map', 'Map'], ['profile', 'profile', 'Profiles', 'Prof'], ['report', 'report', 'Report builder', 'Rpt']
]
const TITLE: Record<View, string> = { dashboard: 'Dashboard', entry: 'New entry', search: 'Search and link', map: 'Map', profile: 'Profiles', report: 'Report builder', audit: 'Audit log', settings: 'Settings' }

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const p2 = (n: number) => String(n).padStart(2, '0')
export const inDate = (d: Date) => `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}`
export const inTime = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`
// SQLite stores UTC 'YYYY-MM-DD HH:MM:SS'; ISO strings parse as-is.
const parseAt = (s: string) => new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z')

function useClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 10_000); return () => clearInterval(t) }, [])
  return now
}

// Circular reveal from the button, as in the mockup.
function toggleTheme(el: HTMLElement) {
  const doc = document.documentElement, next = doc.dataset.theme === 'dark' ? 'light' : 'dark'
  const apply = () => { doc.dataset.theme = next; localStorage.theme = next }
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  doc.classList.add('theme-vt')
  const t = document.startViewTransition(apply)
  t.ready.then(() => {
    const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    doc.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] }, { duration: 560, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' })
  }).catch(() => {})
  t.finished.finally(() => doc.classList.remove('theme-vt')).catch(() => {})
}

function PwField({ id, value, set, ac, onCaps }: { id: string; value: string; set: (v: string) => void; ac: string; onCaps: (on: boolean) => void }) {
  const [show, setShow] = useState(false)
  return (
    <div className="pw">
      <input id={id} type={show ? 'text' : 'password'} autoComplete={ac} spellCheck={false} value={value} aria-describedby="lockErr"
        onChange={(e) => set(e.target.value)} onKeyUp={(e) => onCaps(e.getModifierState('CapsLock'))} />
      <button type="button" className="pw-eye" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
        <Ic n="eye" cls={show ? 'hide' : ''} /><Ic n="eyeoff" cls={show ? '' : 'hide'} />
      </button>
    </div>
  )
}

function LockScreen({ state, onUnlock }: { state: AuthState; onUnlock: () => void }) {
  const now = useClock()
  const [mode, setMode] = useState<'unlock' | 'forgot'>('unlock')
  const forgot = mode === 'forgot', setup = state.firstRun || forgot
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [code, setCode] = useState(''), [key, setKey] = useState('')
  const [caps, setCaps] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [shake, setShake] = useState(0)
  const match = pw.length > 0 && pw === pw2
  const ready = (setup ? strongPassword(pw) && match : pw.length > 0) && (!forgot || code.trim().length > 0)
  const swap = (m: typeof mode) => { setMode(m); setPw(''); setPw2(''); setCode(''); setErr('') }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!ready) { setErr(setup ? 'Meet every rule first.' : 'Enter your password.'); setShake((n) => n + 1); return }
    setBusy(true)
    const r: { ok: boolean; error?: string; recovery?: string } = forgot ? await window.api.recover(code, pw) : await window.api.unlock(pw)
    setBusy(false)
    if (r.ok && r.recovery) return setKey(r.recovery)
    if (r.ok) return onUnlock()
    setErr(r.error ?? 'Could not sign in.'); if (!forgot) setPw(''); setShake((n) => n + 1)
  }
  const tick = (k: string, ok: boolean, t: string) => (
    <li key={k} className={ok ? 'met' : ''}><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /><path pathLength={1} d="M5 8.2l2 2 4-4.4" /></svg><span>{t}</span></li>
  )
  const last = state.lastLogin ? parseAt(state.lastLogin) : null

  return (
    <div className="lock" role="dialog" aria-modal="true" aria-labelledby="lockWm">
      <div className="cls-strip top">AUTHORISED ACCESS ONLY</div>
      <div className="lock-body"><div className="lock-deco" aria-hidden="true"><LockRadar /></div>
        <div key={shake} className={`lock-card ${shake ? 'shake' : ''}`}>
          <div className="lock-brand"><img src={logo3d} className="mark logo" alt="" /><div><b className="wm" id="lockWm">SANGRAH</b><span className="tagline">Input Management &amp; Analysis</span></div></div>
          <div className="lock-clock"><span className="t num">{inTime(now)}</span><span className="d num">{inDate(now)}</span></div>
          {key ? <RecoveryKey code={key} onDone={onUnlock} /> : (
          <form key={mode} className={`lock-form reveal ${err ? 'bad' : ''}`} noValidate onSubmit={submit}>
            {state.firstRun && <p className="lock-step">First run · Create operator password</p>}
            {forgot && <p className="lock-step">Forgot password · Use the recovery key</p>}
            {forgot && !state.hasRecovery ? <p className="hint">No recovery key was made for this register, so the password can't be reset. Restore needs the same password too. Ask whoever set it up.</p> : <>
            {forgot && <><label htmlFor="lockRk">Recovery key</label>
              <input id="lockRk" className="num rk-in" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} value={code} onChange={(e) => { setCode(e.target.value); setErr('') }} /></>}
            <label htmlFor="lockPw">{setup ? 'New password' : 'Operator password'}</label>
            <PwField id="lockPw" value={pw} set={(v) => { setPw(v); setErr('') }} ac={setup ? 'new-password' : 'current-password'} onCaps={setCaps} />
            {setup && <>
              <ul className="pw-rules" aria-label="Password rules">
                {PW_RULES.map(([k, t, ok]) => tick(k, ok(pw), t))}
                {tick('match', match, 'Both passwords match')}
              </ul>
              <label htmlFor="lockPw2">Confirm password</label>
              <PwField id="lockPw2" value={pw2} set={(v) => { setPw2(v); setErr('') }} ac="new-password" onCaps={setCaps} />
            </>}
            {caps && <p className="caps"><Ic n="alert" />Caps Lock is on</p>}
            <p className="err" id="lockErr" role="alert">{err}</p>
            <button type="submit" className="btn primary" disabled={busy || (setup && !ready)}><Ic n="lock" />{busy ? 'Signing in…' : forgot ? 'Reset and sign in' : setup ? 'Create and sign in' : 'Sign in'}</button>
            </>}
            {!state.firstRun && <button type="button" className="lnk-mode lock-forgot" onClick={() => swap(forgot ? 'unlock' : 'forgot')}>{forgot ? 'Back to sign in' : 'Forgot password?'}</button>}
          </form>)}
          <p className="lock-notice"><Ic n="shield" /><span>Authorised operator only. All activity is logged.</span></p>
        </div>
      </div>
      <footer className="lock-foot">
        <span>SANGRAH v{state.version}</span><span className="sep">·</span><span>Offline workstation</span>
        {last && <><span className="sep">·</span><span>Last login {inDate(last)}, {inTime(last)}</span></>}
      </footer>
      <div className="cls-strip bot">AUTHORISED ACCESS ONLY</div>
    </div>
  )
}

// Nav group with the sliding highlight card on the active item; hover is a lighter per-item shade (CSS).
function NavBar({ children, className = '', label = 'Views' }: { children: React.ReactNode; className?: string; label?: string }) {
  const ref = useRef<HTMLElement>(null), hl = useRef<HTMLSpanElement>(null)
  const place = () => {
    const h = hl.current, b = ref.current?.querySelector<HTMLElement>('button.active'); if (!h) return
    if (!b) { h.style.opacity = '0'; return }
    Object.assign(h.style, { opacity: '1', height: `${b.offsetHeight}px`, transform: `translateY(${b.offsetTop}px)` })
  }
  useLayoutEffect(() => place())
  useEffect(() => { const o = new ResizeObserver(() => place()); if (ref.current) o.observe(ref.current); return () => o.disconnect() }, [])
  return (
    <nav ref={ref} className={`nav ${className}`} aria-label={label} style={{ position: 'relative' }}>
      <span ref={hl} className="nav-hl" aria-hidden="true" />{children}
    </nav>
  )
}

// Clicking anything but these, i.e. empty background, closes the details panel.
const CLICKABLE = '.card, .row, button, a, input, textarea, select, label, svg, [role=button], [role=dialog], .selbar, .sel, .seg'

const KEYS: [string[], string][] = [[['1–6'], 'views'], [['J'], 'down'], [['K'], 'up'], [['↵'], 'open'], [['/'], 'search'], [['N'], 'new'], [['X'], 'select'], [['Ctrl', 'K'], 'commands'], [['Esc'], 'back']]

function Shell() {
  const now = useClock()
  const [view, setView] = useState<View>('dashboard')
  const [editId, setEditId] = useState<number>()
  const [only, setOnly] = useState<number[]>() // Search and link limited to these (from a map area)
  const [lists, setLists] = useState<Lists>()
  const [sel, setSel] = useState<number>()
  const [collapsed, setCollapsed] = useState(localStorage.side === 'collapsed')
  const [peek, setPeek] = useState(false)
  const [insp, setInsp] = useState(false) // details panel starts closed every session
  // By default the details panel floats over the page; docked, it takes its own column and the page makes room.
  const [dock, setDock] = useState(localStorage.insp === 'dock')
  // Dashboard starts floating over its cards, Search and link starts docked beside the list; other views keep the saved choice
  const [vDock, setVDock] = useState<Partial<Record<View, boolean>>>({ dashboard: false, search: true })
  const docked = vDock[view] ?? dock
  const flipDock = () => { if (view in vDock) return setVDock({ ...vDock, [view]: !docked }); localStorage.insp = dock ? 'float' : 'dock'; setDock(!dock) }
  // ↑/↓ in the details panel: move to the previous/next entry row on screen
  const step = (d: 1 | -1) => {
    const rows = [...document.querySelectorAll<HTMLElement>('.main .row[data-id]')], next = rows[rows.findIndex((r) => Number(r.dataset.id) === sel) + d]
    if (next) { next.focus(); next.scrollIntoView({ block: 'nearest' }); setSel(Number(next.dataset.id)) }
  }
  const [q, setQ] = useState('')
  const hist = useRef<View[]>([])
  const reload = () => window.api.lists().then(setLists)
  useEffect(() => { reload() }, [])

  const go = (v: View, id?: number) => { setFocus(undefined); setOnly(undefined); if (v !== view) hist.current = [...hist.current.slice(-29), view]; setEditId(id); setView(v) }
  const back = () => { const v = hist.current.pop(); if (v) { setEditId(undefined); setView(v) } }
  const fold = () => { const c = !collapsed; setCollapsed(c); setPeek(false); localStorage.side = c ? 'collapsed' : 'open' }
  const flipInsp = () => setInsp(!insp)

  // Global keys; typing in a field never triggers them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)
      if (e.key === 'Escape') {
        if (typing) return (e.target as HTMLElement).blur()
        return back()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return setPal((p) => !p) }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      const n = Number(e.key)
      if (n >= 1 && n <= 6) { e.preventDefault(); go(NAV[n - 1][0]) }
      else if (e.key === '/') { e.preventDefault(); document.getElementById('topq')?.focus() }
      else if (e.key === 'j' || e.key === 'k') {
        // J/K step through the rows on screen and inspect the one they land on
        const rows = [...document.querySelectorAll<HTMLElement>('.main .row')], i = rows.indexOf(document.activeElement as HTMLElement)
        const next = rows[e.key === 'j' ? Math.min(i + 1, rows.length - 1) : Math.max(i - 1, 0)]
        if (next) { e.preventDefault(); next.focus(); next.scrollIntoView({ block: 'nearest' }); if (next.dataset.id) { setSel(Number(next.dataset.id)); setInsp(true) } }
      }
      else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); go('entry') }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const navBtn = ([v, icon, label, tiny]: (typeof NAV)[number], i: number) => (
    <button key={v} className={view === v ? 'active' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
      <Ic n={icon} /><span className="lbl">{label}</span><span className="tiny">{tiny}</span><kbd>{i + 1}</kbd>
    </button>
  )
  const open = (id: number) => go('entry', id)
  // Selecting an entry always brings up the inspector.
  const select = (id: number) => { setSel(id); setInsp(true) }
  // Jump to an entry in Search and link: clear filters, scroll it to the top, flash it.
  const [focus, setFocus] = useState<{ id: number; n: number }>()
  const show = (id: number) => { select(id); setQ(''); go('search'); setFocus({ id, n: Date.now() }) }
  const [prof, setProf] = useState<{ kind: ProfileKind; id: number; name?: string }>()
  const [scope, setScope] = useState<Scope>()
  const [pal, setPal] = useState(false)
  const [picks, setPicks] = useState<number[]>()
  const toReport = (ids: number[]) => { setPicks(ids); toast(`${ids.length} ${ids.length > 1 ? 'entries' : 'entry'} added to the report.`, ['Open report', () => go('report')]) }
  // The clicked name morphs into the profile title (shared-element view transition).
  const toProfile = (kind: ProfileKind, id: number, name?: string, el?: HTMLElement) => {
    const run = () => flushSync(() => { setProf({ kind, id, name }); go('profile') })
    const src = el?.querySelector<HTMLElement>('.ent-name') ?? el
    if (!src || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return run()
    src.style.viewTransitionName = 'entity'
    document.startViewTransition(() => { src.style.viewTransitionName = ''; run() })
  }
  const page = !lists ? <div className="view-inner"><Skeleton stats /></div>
    : view === 'entry' ? <EntryForm key={editId ?? 'new'} lists={lists} editId={editId} onDone={() => go('search')} reload={reload} />
      : view === 'search' ? <Register lists={lists} text={q} focus={focus} only={only} onAll={() => setOnly(undefined)} onOpen={open} onSelect={select} onNew={() => go('entry')} onReport={toReport} />
        : view === 'dashboard' ? <Dashboard onOpen={open} onSelect={select} onPick={select} onProfile={toProfile} onNew={() => go('entry')} onReport={() => go('report')} onSearch={() => go('search')} q={q} />
        : view === 'audit' ? <Audit onShow={show} />
          : view === 'settings' ? <Settings lists={lists} reload={reload} />
            : view === 'map' ? <MapView lists={lists} onSelect={select} reload={reload} onShowIds={(ids) => { go('search'); setOnly(ids) }} onReport={toReport} />
              : view === 'profile' ? <Profile lists={lists} start={prof} onSelect={select} onPeek={setSel} onOpen={open} onNew={() => go('entry')} onReport={(kind, id, name) => { setScope({ kind, id, name }); setPicks(undefined); go('report') }} />
                : <Report lists={lists} scope={scope} ids={picks} onClearIds={() => setPicks(undefined)} />

  return (
    <div className={`hy ${collapsed ? 'side-collapsed' : ''} ${insp ? (docked ? '' : 'insp-float') : 'insp-off'}`}>
      <div className="side-cell">
        <aside className={`side ${peek ? 'peek' : ''}`} aria-label="Primary" onMouseEnter={() => collapsed && setPeek(true)} onMouseLeave={() => setPeek(false)}>
          <div className="brand">
            <img src={logo} className="mark logo" alt="" />
            <div className="wl"><b>SANGRAH</b><span>Input register</span></div>
            <button className="btn icon ghost sm side-tg" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} onClick={fold}><Ic n="panel" /></button>
          </div>
          <NavBar>{NAV.map(navBtn)}</NavBar>
          {/* Bottom group: one row per module */}
          <NavBar className="side-end" label="Records and settings">
            {([['audit', 'clock', 'Audit log', 'Log'], ['settings', 'layers', 'Settings', 'Set']] as const).map(([v, icon, label, tiny]) => (
              <button key={v} className={view === v ? 'active' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
                <Ic n={icon} /><span className="lbl">{label}</span><span className="tiny">{tiny}</span>
              </button>
            ))}
            <button onClick={() => window.api.lock()}><Ic n="lock" /><span className="lbl">Log out</span><span className="tiny">Out</span></button>
          </NavBar>
        </aside>
      </div>
      <header className="top">
        <label className="tsearch"><Ic n="search" /><span className="sr">Search entries</span>
          <input id="topq" type="search" placeholder="Search entries, S No, places…" autoComplete="off" value={q}
            onChange={(e) => { setQ(e.target.value); if (view !== 'search' && view !== 'dashboard') go('search') }} /><kbd>/</kbd>
        </label>
        <span className="grow" />
        <span className="tclock num" aria-label="Current date and time">{inDate(now)}, {inTime(now)}</span>
        <button className="tbtn icon theme-btn" aria-label="Switch theme" onClick={(e) => toggleTheme(e.currentTarget)}>
          <span className="ti"><Ic n="sun" cls="i-sun" /><Ic n="moon" cls="i-moon" /></span>
        </button>
        <button className="tbtn insp-tg" aria-label={insp ? 'Hide entry details' : 'Show entry details'} title="Entry details" aria-pressed={insp} onClick={flipInsp}><Ic n="details" /><span>Details</span></button>
      </header>
      <main className="main" onClick={(e) => { if (insp && !(e.target as Element).closest(CLICKABLE)) setInsp(false) }}><div id="view" key={view + (editId ?? '')} className="reveal">{page}</div></main>
      <footer className="keybar" aria-label="Keyboard shortcuts">
        {KEYS.map(([ks, l]) => <span key={l}>{ks.map((k) => <kbd key={k}>{k}</kbd>)} {l}</span>)}
      </footer>
      <Toasts />
      {pal && lists && <Palette lists={lists} onClose={() => setPal(false)} onEntry={show} onProfile={(k, id, name) => toProfile(k, id, name)} base={[
        ...NAV.map(([v, , label], i) => ({ g: 'Go to', t: label, ic: v, k: String(i + 1), run: () => go(v) })),
        { g: 'Go to', t: 'Audit log', ic: 'clock', run: () => go('audit') },
        { g: 'Go to', t: 'Settings', ic: 'layers', run: () => go('settings') },
        { g: 'Actions', t: 'Switch light / dark theme', ic: 'moon', run: () => toggleTheme(document.querySelector<HTMLElement>('.theme-btn')!) },
        { g: 'Actions', t: 'Back up now', ic: 'download', run: () => go('settings') },
        { g: 'Actions', t: 'Log out', ic: 'lock', run: () => window.api.lock() }
      ]} />}
      <aside className="insp" aria-label="Inspector">{insp && <Inspector id={sel} onShow={show} onEdit={(id) => { setInsp(false); open(id) }} dock={docked} onDock={flipDock} onStep={step} onClose={() => setInsp(false)} />}</aside>
    </div>
  )
}

export default function App() {
  const [state, setState] = useState<AuthState>()
  const refresh = () => window.api.authState().then(setState)
  useEffect(() => { refresh(); window.api.onLocked(refresh) }, [])
  if (!state) return null
  return state.unlocked ? <Shell /> : <LockScreen state={state} onUnlock={refresh} />
}
