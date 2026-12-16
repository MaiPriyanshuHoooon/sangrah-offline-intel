import { useEffect, useMemo, useState } from 'react'
import type { Duplicate, Entry, Lists } from '../../preload'
import { validate, today, type Draft } from '../../shared/validate'
import { fmtDate, formationPaths, HoldButton, Icon } from '../ui'

const blank = (): Partial<Draft> => ({ date: today(), input: '', appointment_ids: [], strength_approx: false, priority: null })

const fromEntry = (e: Entry): Partial<Draft> => ({ ...e, strength_approx: !!e.strength_approx, appointment_ids: JSON.parse(e.appointment_ids_json) })

export default function EntryForm({ lists, editId, onDone }: { lists: Lists; editId?: number; onDone: () => void }) {
  const [d, setD] = useState<Partial<Draft>>(blank)
  const [sno, setSno] = useState<string>()
  const [savedId, setSavedId] = useState<number>()
  const [tried, setTried] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [shake, setShake] = useState(0)
  const [dups, setDups] = useState<Duplicate[]>([])
  const [files, setFiles] = useState<{ id: number; name: string; mime: string }[]>([])
  const [previews, setPreviews] = useState<Record<number, string>>({})
  const formations = useMemo(() => formationPaths(lists.formations), [lists])

  const entryId = editId ?? savedId
  const loadFiles = (id: number) => window.api.files(id).then(async (fs) => {
    setFiles(fs)
    for (const f of fs) if (f.mime.startsWith('image/')) { const p = await window.api.preview(f.id); if (p) setPreviews((x) => ({ ...x, [f.id]: p })) }
  })

  useEffect(() => {
    if (!editId) return
    window.api.entry(editId).then((e) => { setD(fromEntry(e)); setSno(e.sno) })
    loadFiles(editId)
  }, [editId])

  const errors = tried ? validate(d) : {}
  const set = <K extends keyof Draft>(k: K, v: Draft[K] | undefined) => { setD((x) => ({ ...x, [k]: v })); setStatus('idle'); setDups([]) }
  const num = (v: string) => (v === '' ? undefined : Number(v))

  async function save(e?: React.FormEvent, force = false) {
    e?.preventDefault()
    setTried(true)
    if (Object.keys(validate(d)).length) { setShake((n) => n + 1); return }
    setStatus('saving')
    const r = entryId ? await window.api.updateEntry(entryId, d as Draft, force) : await window.api.createEntry(d as Draft, force)
    if (!r.ok) { setStatus('idle'); if (r.duplicates?.length) setDups(r.duplicates); else setShake((n) => n + 1); return }
    setDups([])
    if (r.sno) { setSno(r.sno); setSavedId(r.id) }
    setStatus('saved')
  }

  function another() { setD(blank()); setSno(undefined); setSavedId(undefined); setTried(false); setStatus('idle'); setFiles([]); setPreviews({}) }

  const field = (k: string, label: string, el: React.ReactNode, wide = false) => (
    <label className={`f ${errors[k] ? 'bad' : ''}`} style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <span>{label}</span>{el}
      {errors[k] && <em role="alert">{errors[k]}</em>}
    </label>
  )
  const select = (k: 'location_id' | 'arm_id' | 'category_id', items: { id: number; name: string }[]) => (
    <select className="field" value={d[k] ?? ''} onChange={(e) => set(k, num(e.target.value))}>
      <option value="">Choose…</option>
      {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
    </select>
  )

  return (
    <form onSubmit={save} className="entry" noValidate>
      <header className="view-head">
        <div>
          <h1>{editId ? 'Edit entry' : 'New entry'}</h1>
          <div className="sub">{sno ? <span className="mono">{sno}</span> : 'S No is given when you save.'}</div>
        </div>
        {editId && <HoldButton onConfirm={async () => { await window.api.deleteEntry(editId); onDone() }}>Delete entry</HoldButton>}
      </header>

      <div key={shake} className={`card form-grid ${shake ? 'shake' : ''}`}>
        {field('date', 'Date', <input className="field" type="date" max={today()} value={d.date ?? ''} onChange={(e) => set('date', e.target.value)} />)}
        {field('location_id', 'Location', select('location_id', lists.locations))}
        {field('formation_id', 'Corps / formation',
          <select className="field" value={d.formation_id ?? ''} onChange={(e) => set('formation_id', num(e.target.value))}>
            <option value="">Choose…</option>
            {formations.map((f) => <option key={f.id} value={f.id}>{' '.repeat(f.depth) + f.name}</option>)}
          </select>)}
        {field('arm_id', 'Regiment / arms', select('arm_id', lists.arms))}
        {field('input', 'Input',
          <textarea className="field" rows={4} value={d.input ?? ''} placeholder="Movement of approx one company towards the ridge line…" onChange={(e) => set('input', e.target.value)} />, true)}
        {field('strength', 'Strength',
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <input className="field num" type="number" min={0} step={1} value={d.strength ?? ''} onChange={(e) => set('strength', num(e.target.value) ?? null)} style={{ width: 120 }} />
            <label className="check"><input type="checkbox" checked={!!d.strength_approx} onChange={(e) => set('strength_approx', e.target.checked)} /> Approx</label>
          </div>)}
        {field('category_id', 'Category of input', select('category_id', lists.categories))}
        {field('appointment_ids', 'Appointment identified',
          <div className="chips">
            {lists.appointments.map((a) => {
              const on = d.appointment_ids?.includes(a.id)
              return (
                <button type="button" key={a.id} className={`chip ${on ? 'on' : ''}`} aria-pressed={on}
                  onClick={() => set('appointment_ids', on ? d.appointment_ids!.filter((x) => x !== a.id) : [...(d.appointment_ids ?? []), a.id])}>
                  {a.name}
                </button>
              )
            })}
          </div>, true)}

        <details className="more" style={{ gridColumn: '1 / -1' }} open={!!(d.source || d.tags || d.remarks || d.grid_ref || d.collected_on || d.priority)}>
          <summary>Optional details</summary>
          <div className="form-grid inner">
            {field('source', 'Source', <input className="field" value={d.source ?? ''} onChange={(e) => set('source', e.target.value)} />)}
            {field('collected_on', 'Collection date', <input className="field" type="date" max={today()} value={d.collected_on ?? ''} onChange={(e) => set('collected_on', e.target.value)} />)}
            {field('tags', 'Tags', <input className="field" value={d.tags ?? ''} placeholder="ridge, night move" onChange={(e) => set('tags', e.target.value)} />)}
            {field('grid_ref', 'Grid reference', <input className="field mono" value={d.grid_ref ?? ''} placeholder="43S DT 1234 5678" onChange={(e) => set('grid_ref', e.target.value)} />)}
            {field('priority', 'Priority',
              <div className="seg" role="radiogroup">
                {(['Low', 'Med', 'High'] as const).map((p) => (
                  <button type="button" key={p} role="radio" aria-checked={d.priority === p} className={d.priority === p ? 'on' : ''} onClick={() => set('priority', d.priority === p ? null : p)}>{p}</button>
                ))}
              </div>)}
            {field('remarks', 'Remarks', <textarea className="field" rows={2} value={d.remarks ?? ''} onChange={(e) => set('remarks', e.target.value)} />, true)}
          </div>
        </details>

        <div style={{ gridColumn: '1 / -1' }}>
          <div className="f"><span>Attachments</span></div>
          {entryId ? (
            <div className="files">
              {files.map((f) => (
                <button type="button" key={f.id} className="file" onClick={() => window.api.exportFile(f.id)} title="Save a copy">
                  {previews[f.id] ? <img src={previews[f.id]} alt="" /> : <Icon d={<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></>} size={28} />}
                  <span>{f.name}</span>
                </button>
              ))}
              <button type="button" className="file add" onClick={async () => { if (await window.api.attach(entryId)) loadFiles(entryId) }}>
                <Icon d={<path d="M12 5v14M5 12h14" />} size={24} /><span>Attach files</span>
              </button>
            </div>
          ) : <div className="sub">Save the entry first, then attach photos, sketches or documents. They're stored encrypted.</div>}
        </div>
      </div>

      {dups.length > 0 && (
        <div className="card dup" role="alert" ref={(el) => el?.scrollIntoView({ behavior: "smooth", block: "nearest" })}>
          <strong>This looks like an input already recorded</strong>
          <div className="sub">Same day ±1, same place or within 1 km, and nearly the same words.</div>
          {dups.map((x) => (
            <div key={x.id} className="dup-row">
              <span className="mono">{x.sno}</span><span className="num">{fmtDate(x.date)}</span><span>{x.location}</span>
              <span className="clip">{x.input}</span><span className="pill">{x.score}% alike</span>
            </div>
          ))}
          <div className="dup-actions">
            <button type="button" className="btn" onClick={() => setDups([])}>Go back and edit</button>
            <button type="button" className="btn primary" onClick={() => save(undefined, true)}>Save anyway</button>
          </div>
        </div>
      )}

      <footer className="form-actions">
        {status === 'saved' && !editId && <button type="button" className="btn" onClick={another}>New entry</button>}
        <button type="button" className="btn" onClick={onDone}>{status === 'saved' ? 'Done' : 'Cancel'}</button>
        <button className={`btn primary save ${status}`} disabled={status === 'saving'}>
          <span key={status} className="swap-text">
            {status === 'saved' ? <><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="tick" d="M5 12.5l4.5 4.5L19 7.5" /></svg> Saved</> : status === 'saving' ? 'Saving…' : 'Save entry'}
          </span>
        </button>
      </footer>
    </form>
  )
}
