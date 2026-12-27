import { useEffect, useMemo, useState } from 'react'
import type { Duplicate, Entry, Lists, PickedFile } from '../../preload'
import { validate, today, RELIABILITY, CREDIBILITY, type Draft } from '../../shared/validate'
import { mgrs } from '../../shared/mgrs'
import { catKey, fmtDate, formationPaths, HoldButton, Ic, Seg, Select, toast } from '../ui'
import { MapSearch, PickMap, PickPoint, kmBetween, placeNear } from './MapView'

const blank = (): Partial<Draft> => ({ date: today(), input: '', appointment_ids: [], strength_approx: false, priority: null })

const fromEntry = (e: Entry): Partial<Draft> => ({ ...e, strength_approx: !!e.strength_approx, appointment_ids: JSON.parse(e.appointment_ids_json) })

export default function EntryForm({ lists, editId, onDone, reload }: { lists: Lists; editId?: number; onDone: () => void; reload: () => Promise<unknown> }) {
  const [d, setD] = useState<Partial<Draft>>(blank)
  const [sno, setSno] = useState<string>()
  const [savedId, setSavedId] = useState<number>()
  const [tried, setTried] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [shake, setShake] = useState(0)
  const [dups, setDups] = useState<Duplicate[]>([])
  const [files, setFiles] = useState<{ id: number; name: string; mime: string }[]>([])
  const [previews, setPreviews] = useState<Record<number, string>>({})
  const [picked, setPicked] = useState<PickedFile[]>([]) // chosen before the first save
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
    if (picked.length) {
      const failed = await window.api.attachPicked(r.id!, picked.map((f) => f.id))
      setPicked([]); loadFiles(r.id!)
      if (failed.length) toast(`Entry saved, but could not read: ${failed.join(', ')}. Attach again.`)
    }
    setStatus('saved')
    toast(`${r.sno ?? sno ?? 'Entry'} ${editId ? 'updated' : 'saved to the register'}.${r.links.length ? ` ${r.links.length} possible link${r.links.length > 1 ? 's' : ''} found.` : ''}`)
  }

  async function addFiles() {
    if (entryId) { if (await window.api.attach(entryId)) loadFiles(entryId) }
    else { const f = await window.api.pickFiles(); setPicked((x) => [...x, ...f]) }
  }

  function another() { setD(blank()); setSno(undefined); setSavedId(undefined); setTried(false); setStatus('idle'); setFiles([]); setPicked([]); setPreviews({}) }

  // Blank grid ref = worked out from the location's lat/long (reports use the same).
  const loc = lists.locations.find((l) => l.id === d.location_id), autoGr = loc?.lat != null ? mgrs(loc.lat, loc.lon) : ''
  const field = (k: string, label: string, el: React.ReactNode, wide = false, htmlFor = `f-${k}`) => (
    <div className={`field ${errors[k] ? 'invalid' : ''}`} style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <label htmlFor={htmlFor}>{label}</label>{el}
      {errors[k] && <p className="err" role="alert">{errors[k]}</p>}
    </div>
  )
  const [mapPick, setMapPick] = useState(false), [pack, setPack] = useState<string | null>(null)
  useEffect(() => { window.api.mapPack().then(setPack) }, [])
  // A point → a saved location within 2 km, else a new one named after the nearest town (or the coordinates).
  const pickAt = async (lat: number, lon: number) => {
    setMapPick(false)
    const near = lists.locations.filter((l) => l.lat != null).map((l) => [l, kmBetween(lat, lon, l.lat, l.lon)] as const).sort((a, b) => a[1] - b[1])[0]
    if (near && near[1] <= 2) { set('location_id', near[0].id); return toast(`Location set to ${near[0].name} (${near[1].toFixed(1)} km away).`) }
    const coords = `${lat.toFixed(4)}, ${lon.toFixed(4)}`, place = await placeNear(lat, lon)
    const name = place && !lists.locations.some((l) => l.name.toLowerCase() === place.toLowerCase()) ? place : place ? `${place} (${coords})` : coords
    const id = await window.api.addListItem('location', { name, lat, lon }); await reload()
    set('location_id', id); toast(`New location "${name}" added and selected.`)
  }
  const pick = (k: 'location_id' | 'arm_id' | 'formation_id', items: { id: number; name: string; depth?: number; parent_id?: number | null }[]) => (
    <Select id={`f-${k}`} placeholder="Select…" invalid={!!errors[k]} value={d[k] == null ? '' : String(d[k])} onChange={(v) => set(k, num(v))}
      options={items.map((i) => ({ value: String(i.id), label: i.name, depth: i.depth, parent: i.parent_id == null ? undefined : String(i.parent_id) }))} />
  )
  const len = d.input?.length ?? 0

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>{editId ? 'Edit entry' : 'New entry'}</h1><p className="sub">Fields marked * are required.</p></div>
        {editId && <div className="vh-act"><HoldButton onConfirm={async () => { await window.api.deleteEntry(editId); onDone(); toast(`${sno ?? 'Entry'} deleted.`, ['Undo', () => window.api.undeleteEntry(editId)]) }}>Delete entry</HoldButton></div>}
      </header>
      <div className="entry-grid">
        <form key={shake} onSubmit={save} noValidate className={`card entry-form ${shake ? 'shake' : ''}`}>
          <div className="f-row">
            <div className="field"><label>Serial number</label><output className="sno num">{sno ?? 'Given on save'}</output></div>
            {field('date', 'Date *', <input id="f-date" type="date" max={today()} value={d.date ?? ''} onChange={(e) => set('date', e.target.value)} />)}
          </div>
          <div className="f-row">
            {field('location_id', 'Location *', <div className="loc-pick">
              {/* one box: your locations, any town or village, or typed "lat, long" */}
              <MapSearch id="f-location_id" locs={lists.locations} value={loc?.name ?? ''} invalid={!!errors.location_id} placeholder="Select a place or type lat, long"
                onGo={(h) => (h.id != null ? set('location_id', h.id) : pickAt(h.lat, h.lon))} />
              <button type="button" className="btn icon" aria-label="Pick location on map" title="Pick on map" onClick={() => setMapPick(true)}><Ic n="map" /></button></div>)}
            {mapPick && pack && <PickPoint pack={pack} locs={lists.locations} at={loc?.lat != null ? [loc.lat, loc.lon] : undefined} onClose={() => setMapPick(false)} onPick={pickAt} />}
            {mapPick && !pack && <PickMap locs={lists.locations} value={d.location_id} onClose={() => setMapPick(false)} onPick={(id) => { set('location_id', id); setMapPick(false) }} />}
            {field('formation_id', 'Corps / Formation *', pick('formation_id', formations))}
          </div>
          <div className="f-row">
            {field('arm_id', 'Regiment / Arms *', pick('arm_id', lists.arms))}
            {field('strength', 'Strength', (
              <div className="inp-seg">
                <input id="f-strength" className="num" inputMode="numeric" placeholder="0" value={d.strength ?? ''} onChange={(e) => set('strength', e.target.value === '' ? null : Number(e.target.value.replace(/\D/g, '')))} />
                <Seg sm value={d.strength_approx ? 'approx' : 'exact'} onChange={(v) => set('strength_approx', v === 'approx')} items={[['exact', 'Exact'], ['approx', 'Approx']]} />
              </div>
            ))}
          </div>
          <fieldset className={`field ${errors.category_id ? 'invalid' : ''}`}><legend>Category *</legend>
            <div className="chips" role="radiogroup" aria-label="Category">{lists.categories.map((c) => (
              <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}>
                <input type="radio" name="cat" checked={d.category_id === c.id} onChange={() => set('category_id', c.id)} /><span>{c.name}</span>
              </label>
            ))}</div>
            {errors.category_id && <p className="err" role="alert">{errors.category_id}</p>}
          </fieldset>
          <div className={`field ${errors.input ? 'invalid' : ''}`}><label htmlFor="f-input">Input *</label>
            <textarea id="f-input" rows={4} maxLength={2000} placeholder="What was observed or reported, where and when." value={d.input ?? ''} onChange={(e) => set('input', e.target.value)} />
            <div className="f-foot"><p className="err" role="alert">{errors.input ?? ''}</p><span className="cc num">{len} / 2000</span></div>
          </div>
          <div className="field"><label>Attachments</label>
            <div className="att-list">
              {files.map((f) => (
                <button type="button" key={f.id} className="att" onClick={() => window.api.exportFile(f.id)} title="Save a copy">
                  {previews[f.id] ? <img src={previews[f.id]} alt="" /> : <Ic n="report" />}<span>{f.name}</span>
                </button>
              ))}
              {picked.map((f) => (
                <span key={`p${f.id}`} className="att">
                  {f.preview ? <img src={f.preview} alt="" /> : <Ic n="report" />}<span>{f.name}</span>
                  <button type="button" className="att-x" aria-label={`Remove ${f.name}`} title="Remove" onClick={() => setPicked((x) => x.filter((y) => y.id !== f.id))}><Ic n="x" /></button>
                </span>
              ))}
              <button type="button" className="btn sm" onClick={addFiles}><Ic n="entry" />Attach files</button>
            </div>
            <p className="hint">Photos and sketches (PNG, JPG, GIF, WEBP), PDF, Word or text files. Stored encrypted.</p>
          </div>

          <fieldset className="field"><legend>Appointment identified</legend>
            <div className="chips">{lists.appointments.map((a) => {
              const on = !!d.appointment_ids?.includes(a.id)
              return <label key={a.id} className="chip-opt"><input type="checkbox" checked={on} onChange={() => set('appointment_ids', on ? d.appointment_ids!.filter((x) => x !== a.id) : [...(d.appointment_ids ?? []), a.id])} /><span>{a.name}</span></label>
            })}</div>
          </fieldset>

          <details className="more" open={!!(d.source || d.tags || d.remarks || d.grid_ref || d.collected_on || d.priority || d.grading)}>
            <summary><Ic n="chevron" />Optional details</summary>
            <div className="more-body">
              {field('source', 'Source', <input id="f-source" placeholder="e.g. Src 21/B" value={d.source ?? ''} onChange={(e) => set('source', e.target.value)} />)}
              {field('collected_on', 'Collection date', <input id="f-collected_on" type="date" max={today()} value={d.collected_on ?? ''} onChange={(e) => set('collected_on', e.target.value)} />)}
              {field('grid_ref', 'Grid ref (MGRS)', <input id="f-grid_ref" className="num" placeholder={autoGr ? `${autoGr} (from location)` : '43S GT 3828 8336'} value={d.grid_ref ?? ''} onChange={(e) => set('grid_ref', e.target.value)} />)}
              {field('grading', 'Source grading', <Select id="f-grading" placeholder="Not graded" value={d.grading ?? ''} onChange={(v) => set('grading', v || null)}
                options={RELIABILITY.flatMap((r, i) => CREDIBILITY.map((c, j) => ({ value: `${'ABCDEF'[i]}${j + 1}`, label: `${'ABCDEF'[i]}${j + 1} · ${r}, ${c.toLowerCase()}` })))} />)}
              {field('tags', 'Tags', <input id="f-tags" placeholder="comma separated" value={d.tags ?? ''} onChange={(e) => set('tags', e.target.value)} />)}
              <div className="field"><label>Priority</label>
                <Seg sm value={d.priority ?? 'none'} onChange={(v) => set('priority', v === 'none' ? null : v)} items={[['none', 'None'], ['Low', 'Low'], ['Med', 'Med'], ['High', 'High']]} /></div>
              {field('remarks', 'Remarks', <textarea id="f-remarks" rows={2} value={d.remarks ?? ''} onChange={(e) => set('remarks', e.target.value)} />, true)}
            </div>
          </details>

          {dups.length > 0 && (
            <div className="dup-banner" role="alert" ref={(el) => el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}>
              <Ic n="alert" />
              <div><b>This looks like an input already recorded</b>
                <p>Same day ±1, same place or within 1 km, and nearly the same words.</p>
                {dups.map((x) => <p key={x.id}><span className="num">{x.sno}</span> · {fmtDate(x.date)} · {x.location} · {x.score}% alike — {x.input}</p>)}
              </div>
              <div className="btns">
                <button type="button" className="btn sm" onClick={() => setDups([])}>Go back and edit</button>
                <button type="button" className="btn sm primary" onClick={() => save(undefined, true)}>Save anyway</button>
              </div>
            </div>
          )}

          <footer className="f-actions">
            <button type="button" className="btn ghost" onClick={onDone}>{status === 'saved' ? 'Done' : 'Cancel'}</button>
            {status === 'saved' && !editId && <button type="button" className="btn" onClick={another}>New entry</button>}
            <span className="spacer" />
            <button type="submit" className={`btn primary save-btn ${status === 'saved' ? 'saved' : ''}`} disabled={status === 'saving'}>
              <span className="sb-lbl">{status === 'saved' ? 'Saved' : status === 'saving' ? 'Saving…' : 'Save entry'}</span>
              <svg className="sb-chk" viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </button>
          </footer>
        </form>
      </div>
    </div>
  )
}
