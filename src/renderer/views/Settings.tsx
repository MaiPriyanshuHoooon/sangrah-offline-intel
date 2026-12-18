import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lists } from '../../preload'
import { Empty, HoldButton, Ic, RecoveryKey, fmtDate, toast } from '../ui'

type Kind = 'formation' | 'location' | 'arm' | 'category' | 'appointment'
const KINDS: [Kind, string, keyof Lists][] = [
  ['formation', 'Formations', 'formations'], ['location', 'Locations', 'locations'], ['arm', 'Regt / Arms', 'arms'],
  ['category', 'Categories', 'categories'], ['appointment', 'Appointments', 'appointments']
]
type Sec = 'data' | 'security' | Kind
// Left-hand settings nav: [id, label, icon, group]
const SECS: [Sec, string, string, string][] = [
  ['data', 'Data and backup', 'backup', 'Register'], ['security', 'Password recovery', 'shield', 'Register'],
  ['formation', 'Formations', 'layers', 'Master lists'], ['location', 'Locations', 'pin', 'Master lists'], ['arm', 'Regt / Arms', 'shield', 'Master lists'],
  ['category', 'Categories', 'tag', 'Master lists'], ['appointment', 'Appointments', 'user', 'Master lists']
]
const LEVEL = ['Command', 'Corps', 'Division', 'Brigade', 'Unit']
type Node = { id: number; name: string; kids: Node[] }

export default function Settings({ lists, reload }: { lists: Lists; reload: () => void }) {
  const [sec, setSec] = useState<Sec>('data')
  const kind: Kind = sec === 'data' || sec === 'security' ? 'formation' : sec
  const [name, setName] = useState(''), [lat, setLat] = useState(''), [lon, setLon] = useState('')
  const [msg, setMsg] = useState<{ id?: number; text: string }>()
  const dir = useRef(1)
  const idx = KINDS.findIndex(([k]) => k === kind), label = KINDS[idx][1]

  // Formation tree from the flat parent_id list.
  const tree = useMemo(() => {
    const m = new Map<number, Node>(lists.formations.map((f) => [f.id, { id: f.id, name: f.name, kids: [] }]))
    const roots: Node[] = []
    for (const f of lists.formations) (f.parent_id ? m.get(f.parent_id)?.kids : roots)?.push(m.get(f.id)!)
    return roots
  }, [lists])
  const count = (n: Node): number => n.kids.reduce((a, k) => a + 1 + count(k), 0)

  const si = SECS.findIndex(([x]) => x === sec)
  const tab = (k: Sec) => { dir.current = SECS.findIndex(([x]) => x === k) > si ? 1 : -1; setSec(k); setMsg(undefined); setName(''); setQ('') }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    try {
      await window.api.addListItem(kind, { name, lat: lat ? Number(lat) : undefined, lon: lon ? Number(lon) : undefined })
      setName(''); setLat(''); setLon(''); setMsg(undefined); reload()
    } catch (err) {
      setMsg({ text: String(err).includes('UNIQUE') ? 'That name is already in the list.' : 'Could not add it. Check the name.' })
    }
  }
  async function remove(id: number) {
    const r = await window.api.removeListItem(kind, id)
    if (r.ok) { setMsg(undefined); reload() } else setMsg({ id, text: r.error })
  }

  const rm = (id: number, what: string) => (
    <button className="btn sm ghost icon set-rm" aria-label={`Remove ${what}`} title="Remove" onClick={() => remove(id)}><Ic n="trash" /></button>
  )
  const err = (id: number) => msg?.id === id && <span className="set-err" role="alert">{msg.text}</span>

  // Finder-style columns: each column is the children of the item picked in the column before it.
  const [path, setPath] = useState<number[]>([])
  const cols: { parent?: Node; items: Node[] }[] = [{ items: tree }]
  for (const id of path) { const n = cols[cols.length - 1].items.find((k) => k.id === id); if (!n) break; cols.push({ parent: n, items: n.kids }) }
  const pick = (depth: number, id: number) => setPath((p) => [...p.slice(0, depth), id])
  const addUnder = async (parent: Node | undefined, v: string) => {
    if (!v.trim()) return false
    try { await window.api.addListItem('formation', { name: v.trim(), parent_id: parent?.id }); reload(); return true }
    catch (err) { setMsg({ text: String(err).includes('UNIQUE') ? 'That name is already in the list.' : 'Could not add it. Check the name.' }); return false }
  }
  const [q, setQ] = useState('')

  const flat: { id: number; name: string; extra?: string }[] = kind === 'location'
    ? lists.locations.map((l) => ({ id: l.id, name: l.name, extra: l.lat != null ? `${l.lat.toFixed(3)}, ${l.lon.toFixed(3)}` : '' }))
    : kind === 'formation' ? [] : (lists[KINDS[idx][2]] as { id: number; name: string }[])

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>Settings</h1><p className="sub">Where the register is kept, and the master lists every entry picks from.</p></div></header>
      <div className="set-layout">
        <nav className="set-nav" aria-label="Settings sections">
          {SECS.map(([k, l, ic, g], i) => <div key={k}>
            {g !== SECS[i - 1]?.[3] && <div className="set-nav-g">{g}</div>}
            <button className={sec === k ? 'active' : ''} aria-current={sec === k ? 'page' : undefined} onClick={() => tab(k)}><Ic n={ic} /><span>{l}</span></button>
          </div>)}
        </nav>
      <div key={sec} className={`set-pane ${dir.current > 0 ? 'from-r' : 'from-l'}`}>
        {sec === 'data' ? <Backup reload={reload} /> : sec === 'security' ? <Recovery /> : <>
        <div className="set-h"><h2>{label}</h2><p className="sub">Items in use can't be removed, so old entries stay readable.</p></div>
        {kind !== 'formation' && <form onSubmit={add} className="card set-add">
          <div className="field" style={{ flex: '1 1 220px' }}><label htmlFor="setName">Add to {label.toLowerCase()}</label>
            <input id="setName" placeholder="Name" value={name} onChange={(e) => { setName(e.target.value); setMsg(undefined) }} /></div>
          {kind === 'location' && <>
            <div className="field" style={{ width: 120 }}><label htmlFor="setLat">Latitude</label><input id="setLat" className="num" value={lat} onChange={(e) => setLat(e.target.value)} /></div>
            <div className="field" style={{ width: 120 }}><label htmlFor="setLon">Longitude</label><input id="setLon" className="num" value={lon} onChange={(e) => setLon(e.target.value)} /></div>
          </>}
          <button className="btn primary" disabled={!name.trim()}><Ic n="entry" />Add</button>
          {msg && msg.id == null && <span className="set-err" role="alert">{msg.text}</span>}
        </form>}

        {kind === 'formation' ? (
          <div className="card fcols" role="group" aria-label="Formation tree">{cols.slice(0, 5).map((c, d) => (
            <section key={d} className="fcol" aria-label={LEVEL[d]}>
              <header className="fcol-h"><span>{LEVEL[d]}</span><span className="num">{c.items.length}</span></header>
              <ul>{c.items.map((n) => (
                <li key={n.id} className={`ft-row ${path[d] === n.id ? 'on' : ''}`}>
                  <button className="fcol-item" aria-pressed={path[d] === n.id} onClick={() => pick(d, n.id)}>
                    <span className="ft-name">{n.name}</span>{n.kids.length > 0 && <span className="ft-n num">{count(n)}</span>}{d < 4 && <Ic n="chevron" />}
                  </button>{err(n.id)}{rm(n.id, n.name)}
                </li>
              ))}</ul>
              <form className="fcol-add" onSubmit={async (e) => { e.preventDefault(); const i = e.currentTarget.elements[0] as HTMLInputElement; if (await addUnder(c.parent, i.value)) i.value = '' }}>
                <input placeholder={`+ Add ${LEVEL[d].toLowerCase()}${c.parent ? ` under ${c.parent.name}` : ''}`} aria-label={`Add ${LEVEL[d]}`} />
              </form>
            </section>
          ))}{msg && msg.id == null && <span className="set-err" role="alert">{msg.text}</span>}</div>
        ) : flat.length ? (
          <section className="card">{flat.length > 20 && <div className="set-find"><Ic n="search" /><input placeholder={`Find in ${flat.length} ${label.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Find ${label.toLowerCase()}`} /></div>}
            <div className="rows">{flat.filter((it) => it.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 300).map((it) => (
            <div key={it.id} className="row set-row"><span className="r-loc">{it.name}</span>{it.extra && <span className="num set-extra">{it.extra}</span>}{err(it.id)}{rm(it.id, it.name)}</div>
          ))}</div></section>
        ) : <div className="card"><Empty title={`No ${label.toLowerCase()} yet`} body="Add the first one above." /></div>}
        </>}
      </div>
      </div>
    </div>
  )
}

// Stored in UTC as "YYYY-MM-DD HH:MM:SS"; shown in local time.
const when = (s: string) => { const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z'); return `${fmtDate(d.toISOString().slice(0, 10))}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` }

const mb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`)
type Info = Awaited<ReturnType<typeof window.api.dataInfo>>

// Where the register lives, how big it is, and one-click backup; restore needs a press-and-hold because it replaces the register.
function Backup({ reload }: { reload: () => void }) {
  const [info, setInfo] = useState<Info>()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const load = () => window.api.dataInfo().then(setInfo)
  useEffect(() => { load() }, [])
  const run = async () => {
    setBusy(true); setMsg(undefined)
    const to = await window.api.backup().catch((e: Error) => { setMsg({ ok: false, text: e.message }); return null })
    setBusy(false)
    if (to) { load(); toast('Backup made.', ['Show folder', () => window.api.showData('backup')]) }
  }
  const restore = async () => {
    const r = await window.api.restore()
    if (r.ok) { setMsg({ ok: true, text: `Restored. The register now holds ${r.entries} ${r.entries === 1 ? 'entry' : 'entries'}. The old data was kept in the data folder.` }); load(); reload() }
    else if (r.error) setMsg({ ok: false, text: r.error })
  }
  const lb = info?.last_backup
  return (
    <section className="card set-backup">
      <header className="card-h"><h2>Data and backup</h2><span className="card-meta">Encrypted, on this computer only</span></header>
      <div className="sb-grid">
        <div className="sb-cell">
          <span className="stat-l">Register is stored at</span>
          <code className="sb-path num" title={info?.dir}>{info?.dir ?? '…'}</code>
          <span className="sub">{info ? `Register ${mb(info.db_bytes)} · ${info.files} attachment${info.files === 1 ? '' : 's'} (${mb(info.files_bytes)})` : ' '}</span>
          <div><button className="btn sm" onClick={() => window.api.showData('data')}><Ic n="folder" />Show folder</button></div>
        </div>
        <div className="sb-cell">
          <span className="stat-l">Last backup</span>
          {lb ? <><span className="sb-when">{when(lb.at)}</span><code className="sb-path num" title={lb.to}>{lb.to}</code>
            <div><button className="btn sm" onClick={() => window.api.showData('backup')}><Ic n="folder" />Show backup</button></div></>
            : <span className="sub">No backup yet. Back up to an external drive regularly.</span>}
        </div>
      </div>
      <ol className="sb-how">
        <li><b>Back up now</b> asks for a drive or folder and makes a new <code>SANGRAH-backup-date-time</code> folder there. It never overwrites an older one.</li>
        <li>The copy stays encrypted: it opens only with this register's password, so a lost drive gives nothing away.</li>
        <li><b>Hold to restore</b> picks a backup folder, checks it opens with the current password, then swaps it in. The current data is set aside, not deleted.</li>
      </ol>
      {msg && <p key={msg.text} className={`hint reveal ${msg.ok ? '' : 'err'}`} role="status" style={{ padding: '0 16px' }}>{msg.text}</p>}
      <div className="sb-act">
        <button className={`btn primary gen-btn ${busy ? 'busy' : ''}`} aria-busy={busy} disabled={busy} onClick={run}><span className="g-lbl"><Ic n="backup" />Back up now</span><span className="sb-spin" aria-hidden="true" /></button>
        <HoldButton onConfirm={restore}>Hold to restore</HoldButton>
        {info?.dev && <button className="btn ghost" onClick={async () => { const n = await window.api.addDemo(); load(); reload(); toast(`${n} demo entries added.`) }}><Ic n="entry" />Add demo entries (dev only)</button>}
      </div>
    </section>
  )
}

// Recovery key: the way back in if the password is forgotten. Making a new one cancels the old.
function Recovery() {
  const [has, setHas] = useState<boolean>(), [code, setCode] = useState('')
  useEffect(() => { window.api.authState().then((s) => setHas(s.hasRecovery)) }, [code])
  const make = async () => setCode(await window.api.newRecovery())
  return (
    <section className="card set-backup">
      <header className="card-h"><h2>Password recovery</h2><span className="card-meta">{has == null ? '' : has ? 'Recovery key set' : 'No recovery key'}</span></header>
      <div style={{ padding: '0 16px' }}>
        {code ? <RecoveryKey code={code} onDone={() => setCode('')} done="Done" /> : <>
          {has === false && <p className="hint err" role="alert">There is no recovery key. If the password is forgotten, the register cannot be opened by anyone. Make one now.</p>}
          <ol className="sb-how" style={{ margin: '8px 0 0' }}>
            <li>On the sign-in screen, <b>Forgot password?</b> asks for the recovery key and a new password.</li>
            <li>The data and every backup stay the same and keep opening; only the password changes.</li>
            <li>Keep the key on paper, locked away apart from this computer. Anyone with it can set a new password.</li>
          </ol>
        </>}
      </div>
      {!code && <div className="sb-act">{has ? <HoldButton onConfirm={make}>Hold to make a new key</HoldButton> : <button className="btn primary" onClick={make}><Ic n="shield" />Make recovery key</button>}</div>}
    </section>
  )
}
