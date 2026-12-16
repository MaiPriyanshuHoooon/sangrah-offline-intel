import { useEffect, useState, type MouseEvent } from 'react'

const NAV = ['Dashboard', 'New entry', 'Search and link', 'Map', 'Profiles', 'Reports', 'Settings'] as const

function LockScreen({ firstRun, onUnlock }: { firstRun: boolean; onUnlock: () => void }) {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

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
    <div style={{ height: '100%', display: 'grid', placeItems: 'center' }}>
      <form key={error} onSubmit={submit} className={`card ${error ? 'shake' : ''}`} style={{ width: 340, padding: 28, display: 'grid', gap: 14 }}>
        <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: '.06em' }}>SANGRAH</div>
        <div style={{ color: 'var(--label-2)' }}>{firstRun ? 'Set the operator password.' : 'Enter your password to unlock.'}</div>
        <input className="field" type="password" autoFocus value={pw} onChange={(e) => { setPw(e.target.value); setError('') }} aria-label="Password" />
        {error && <div style={{ color: 'var(--bad)', fontSize: 13 }}>{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'Unlocking…' : firstRun ? 'Set password' : 'Unlock'}</button>
      </form>
    </div>
  )
}

function toggleTheme(e: MouseEvent) {
  const root = document.documentElement
  const flip = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'paper' : 'dark'; localStorage.theme = root.dataset.theme }
  root.style.setProperty('--x', `${e.clientX}px`)
  root.style.setProperty('--y', `${e.clientY}px`)
  document.startViewTransition ? document.startViewTransition(flip) : flip()
}

function Shell() {
  const [view, setView] = useState<(typeof NAV)[number]>('Dashboard')
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', height: '100%' }}>
      <nav style={{ background: 'var(--chrome)', padding: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ fontWeight: 600, letterSpacing: '.06em', padding: '8px 10px 16px' }}>SANGRAH</div>
        {NAV.map((n) => (
          <button key={n} className="btn" onClick={() => setView(n)} aria-current={view === n}
            style={{ textAlign: 'left', background: view === n ? 'var(--tint-fill)' : 'transparent', color: view === n ? 'var(--tint)' : 'var(--label-2)' }}>
            {n}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="btn" style={{ textAlign: 'left', background: 'transparent' }} onClick={toggleTheme}>Switch theme</button>
        <button className="btn" style={{ textAlign: 'left', background: 'transparent' }} onClick={() => window.api.lock()}>Lock</button>
      </nav>
      <main style={{ padding: 28, overflow: 'auto' }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>{view}</h1>
      </main>
    </div>
  )
}

export default function App() {
  const [state, setState] = useState<{ firstRun: boolean; unlocked: boolean } | null>(null)
  useEffect(() => {
    if (localStorage.theme) document.documentElement.dataset.theme = localStorage.theme
    window.api.authState().then(setState)
    window.api.onLocked(() => setState({ firstRun: false, unlocked: false }))
  }, [])
  if (!state) return null
  return state.unlocked ? <Shell /> : <LockScreen firstRun={state.firstRun} onUnlock={() => setState({ firstRun: false, unlocked: true })} />
}
