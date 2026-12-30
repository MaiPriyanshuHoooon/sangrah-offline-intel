import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Duplicate } from '../../preload'
import { today } from '../../shared/validate'
import { catKey, fmtDate, HoldButton, Ic, Seg, Select, toast } from '../../renderer/ui'
import { MapSearch, PickMap, PickPoint } from '../../renderer/views/MapView'
import { DupBanner, GradingSelect, SaveButton, locationAt, useAttachments, type SaveState } from '../../renderer/views/FormParts'
import { EntryLinks } from '../../renderer/views/Inspector'
import { api } from '../api'
import { ENTITY, ENTITY_KINDS, EXTRA, PRIORITY, ROLES, STAGES, VERIFICATION, entitiesOf, keyOf, validate, type Action, type EntRef, type EntityKind, type PDraft, type PEntry, type PLists } from '../shared'
import { names, opts, stationAt, stationOpts } from './parts'

const blank = (): Partial<PDraft> => ({ date: today(), input: '', verification: 'Unverified', extra: {}, entities: [], action: null })
const fromEntry = (e: PEntry): Partial<PDraft> => ({ ...e, persons_approx: !!e.persons_approx, draft: false, extra: JSON.parse(e.extra ?? '{}'), action: null,
  entities: entitiesOf(e).map((x) => ({ id: x.id, kind: x.kind, name: x.name, alias: x.alias ?? undefined, role: x.role ?? undefined })) })
const HINT: Record<EntityKind, string> = { person: 'Name', gang: 'Gang or group name', phone: '10 digits, or 15-digit IMEI', vehicle: 'PB01AB1234', account: 'Account number or name@bank', idno: 'Aadhaar 1234 5678 9012 or PAN ABCPS1234K' }

// One person, phone, vehicle… on the entry. Names already in the register are suggested, so the same one is reused.
function EntityRow({ x, i, set, remove }: { x: EntRef; i: number; set: (x: EntRef) => void; remove: () => void }) {
  const [sug, setSug] = useState<{ id: number; name: string; n: number }[]>([])
  useEffect(() => { let off = false; const t = setTimeout(() => api.entities(x.kind, x.name).then((s) => !off && setSug(s)), 150); return () => { off = true; clearTimeout(t) } }, [x.name, x.kind])
  const key = keyOf(x.kind, x.name), same = key && !x.id ? sug.find((s) => keyOf(x.kind, s.name) === key && s.n) : undefined, bad = !!x.name.trim() && !key
  return (
    <li className="ent-row">
      <span className="ent-k">{ENTITY[x.kind]}</span>
      <input className={bad ? 'bad' : ''} aria-label={ENTITY[x.kind]} aria-invalid={bad} list={`sug${i}`} placeholder={HINT[x.kind]} value={x.name} autoFocus={!x.name} onChange={(e) => set({ ...x, id: undefined, name: e.target.value })} />
      <datalist id={`sug${i}`}>{sug.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      {x.kind === 'person' && <>
        <input aria-label="Alias" placeholder="Alias, comma separated" value={x.alias ?? ''} onChange={(e) => set({ ...x, alias: e.target.value })} />
        <Select label="Role" placeholder="Role" value={x.role ?? ''} onChange={(v) => set({ ...x, role: v || undefined })} options={names(ROLES)} /></>}
      <button type="button" className="btn sm icon ghost" aria-label={`Remove ${x.name || ENTITY[x.kind]}`} onClick={remove}><Ic n="x" /></button>
      {bad ? <p className="hint err">Not in the right format: {HINT[x.kind]}.</p>
        : same && <p className="hint">Already in {same.n} {same.n === 1 ? 'entry' : 'entries'}, so this will be linked.{x.kind === 'person' && ' If this is someone else, add a word such as the village.'}</p>}
    </li>
  )
}

export default function EntryForm({ lists, editId, onDone, onShow, reload }: { lists: PLists; editId?: number; onDone: () => void; onShow: (id: number) => void; reload: () => Promise<unknown> }) {
  const [d, setD] = useState<Partial<PDraft>>(blank)
  const [sno, setSno] = useState<string>(), [savedId, setSavedId] = useState<number>(), [draft, setDraft] = useState(!editId) // draft = not yet in the register
  const [tried, setTried] = useState<'' | 'draft' | 'full'>(''), [status, setStatus] = useState<SaveState>('idle'), [shake, setShake] = useState(0)
  const [dups, setDups] = useState<Duplicate[]>([]), [acts, setActs] = useState<Action[]>([])
  const entryId = editId ?? savedId, att = useAttachments(entryId)
  const auto = useRef<number>(undefined) // station filled in from the limits, so a new place may replace it

  useEffect(() => { if (editId) api.entry(editId).then((e) => { setD(fromEntry(e)); setSno(e.sno); setDraft(!!e.draft) }) }, [editId])
  // A detail confirmed from a file is on the entry already: show it here too, or saving would take it off again.
  useEffect(() => {
    const add = (ev: Event) => { const { entry, kind, name } = (ev as CustomEvent).detail; if (entry === entryId) setD((x) => ({ ...x, entities: [...(x.entities ?? []), { kind, name }] })) }
    addEventListener('found', add); return () => removeEventListener('found', add)
  }, [entryId])
  useEffect(() => { if (entryId) api.actions({ entry_id: entryId }).then(setActs) }, [entryId, status])

  const clean = (asDraft: boolean) => ({ ...d, draft: asDraft, entities: (d.entities ?? []).filter((x) => x.name.trim()) }) as PDraft
  const errors = tried ? validate(clean(tried === 'draft')) : {}
  const set = <K extends keyof PDraft>(k: K, v: PDraft[K] | undefined) => { setD((x) => ({ ...x, [k]: v })); setStatus('idle'); setDups([]) }
  const num = (v: string) => (v === '' ? undefined : Number(v))

  async function save(asDraft: boolean, force = false) {
    setTried(asDraft ? 'draft' : 'full')
    const body = clean(asDraft)
    if (Object.keys(validate(body)).length) { setShake((n) => n + 1); return }
    setStatus('saving')
    const r = entryId ? await api.updateEntry(entryId, body, force) : await api.createEntry(body, force)
    if (!r.ok) { setStatus('idle'); if (r.duplicates?.length) setDups(r.duplicates); else setShake((n) => n + 1); return }
    setDups([]); setDraft(asDraft)
    const id = entryId ?? r.id!, no = r.sno ?? sno ?? 'Entry'
    setSno(no); setSavedId(id)
    await att.flush(id)
    setD(fromEntry(await api.entry(id))) // the action is stored now: saving again must not add it twice
    setStatus(asDraft ? 'idle' : 'saved'); reload(); dispatchEvent(new Event('links'))
    toast(asDraft ? `${no} kept as a draft.` : `${no} saved to the register.${r.links?.length ? ` ${r.links.length} possible link${r.links.length > 1 ? 's' : ''} found.` : ''}`)
  }
  const clear = () => { setD(blank()); setSno(undefined); setSavedId(undefined); setDraft(true); setTried(''); setStatus('idle'); setDups([]); setActs([]); att.clear() }

  const field = (k: string, label: string, el: ReactNode, wide = false) => (
    <div className={`field ${errors[k] ? 'invalid' : ''}`} style={wide ? { gridColumn: '1 / -1' } : undefined}>
      <label htmlFor={`f-${k}`}>{label}</label>{el}
      {errors[k] && <p className="err" role="alert">{errors[k]}</p>}
    </div>
  )
  type Text = 'source_code' | 'fir_no' | 'act_section' | 'seized' | 'shared_with' | 'tags'
  const text = (k: Text, label: string, ph = '') => field(k, label, <input id={`f-${k}`} placeholder={ph} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value)} />)
  const date = (k: 'occurred_on' | 'expires_on' | 'review_on', label: string, max?: string) => field(k, label, <input id={`f-${k}`} type="date" max={max} value={d[k] ?? ''} onChange={(e) => set(k, e.target.value || null)} />)
  const pick = (k: 'station_id' | 'mo_id' | 'source_type_id', label: string, items: ReturnType<typeof stationOpts>) =>
    field(k, label, <Select id={`f-${k}`} placeholder="Select…" value={d[k] == null ? '' : String(d[k])} onChange={(v) => { if (k === 'station_id') auto.current = undefined; set(k, num(v) ?? null) }} options={items} />)

  const loc = lists.locations.find((l) => l.id === d.location_id)
  const [mapPick, setMapPick] = useState(false), [pack, setPack] = useState<string | null>(null)
  useEffect(() => { api.mapPack().then(setPack) }, [])
  const setLoc = (id: number, lat?: number, lon?: number) => {
    setMapPick(false); set('location_id', id)
    const s = lat != null && lon != null ? stationAt(lists, lat, lon) : undefined
    if (s && (d.station_id == null || d.station_id === auto.current)) { auto.current = s; set('station_id', s) }
  }
  const pickAt = async (lat: number, lon: number) => setLoc(await locationAt(lists.locations as never, lat, lon, 0.2, reload), lat, lon)

  const cat = lists.categories.find((c) => c.id === d.category_id)?.name ?? '', extra = EXTRA[cat] ?? []
  const ents = d.entities ?? [], setEnts = (xs: EntRef[]) => set('entities', xs)
  const act = d.action ?? { task: '' }

  return (
    <div className="view-inner">
      <header className="vh"><div><h1>{editId ? (draft ? 'Finish draft' : 'Edit entry') : 'New entry'}</h1><p className="sub">Fields marked * are required. Do not enter religion, caste or community.</p></div>
        {editId && <div className="vh-act"><HoldButton onConfirm={async () => { await api.deleteEntry(editId); onDone(); toast(`${sno ?? 'Entry'} deleted.`, ['Undo', () => api.undeleteEntry(editId)]) }}>Delete entry</HoldButton></div>}
      </header>
      <form key={shake} onSubmit={(e) => { e.preventDefault(); save(false) }} noValidate {...att.drop} className={`card entry-form ${shake ? 'shake' : ''}`}>
        <div className="f-row">
          <div className="field"><label>Entry number</label><output className="sno num">{sno ?? 'Given on save'}</output></div>
          {field('date', 'Date received *', <input id="f-date" type="date" max={today()} value={d.date ?? ''} onChange={(e) => set('date', e.target.value)} />)}
          {date('occurred_on', 'Date of occurrence')}
        </div>
        <fieldset className={`field ${errors.category_id ? 'invalid' : ''}`}><legend>Category *</legend>
          <div className="chips" role="radiogroup" aria-label="Category">{lists.categories.map((c) => (
            <label key={c.id} className="chip-opt" data-cat={catKey(c.name)}><input type="radio" name="cat" checked={d.category_id === c.id} onChange={() => set('category_id', c.id)} /><span>{c.name}</span></label>
          ))}</div>
          {errors.category_id && <p className="err" role="alert">{errors.category_id}</p>}
        </fieldset>
        {!!extra.length && <fieldset key={cat} className="field extra reveal" data-cat={catKey(cat)}><legend>{cat} details</legend>
          <div className="more-body">{extra.map(([k, label, choices]) => {
            const v = d.extra?.[k] ?? '', put = (x: string) => set('extra', { ...d.extra, [k]: x })
            return <div key={k} className="field"><label htmlFor={`x-${k}`}>{label}</label>
              {choices ? <Select id={`x-${k}`} placeholder="Select…" value={v} onChange={put} options={names(choices)} /> : <input id={`x-${k}`} value={v} onChange={(e) => put(e.target.value)} />}</div>
          })}</div>
          {errors.extra && <p className="err" role="alert">{errors.extra}</p>}
        </fieldset>}
        <div className={`field ${errors.input ? 'invalid' : ''}`}><label htmlFor="f-input">Input *</label>
          <textarea id="f-input" rows={4} maxLength={2000} placeholder="What was reported, where and when." value={d.input ?? ''} onChange={(e) => set('input', e.target.value)} />
          <div className="f-foot"><p className="err" role="alert">{errors.input ?? ''}</p><span className="cc num">{d.input?.length ?? 0} / 2000</span></div>
        </div>
        <div className="f-row">
          {field('location_id', 'Location *', <div className="loc-pick">
            <MapSearch id="f-location_id" locs={lists.locations as never} value={loc?.name ?? ''} invalid={!!errors.location_id} placeholder="Select a place or type lat, long" onGo={(h) => (h.id != null ? setLoc(h.id, h.lat, h.lon) : pickAt(h.lat, h.lon))} />
            <button type="button" className="btn icon" aria-label="Pick location on map" title="Pick on map" onClick={() => setMapPick(true)}><Ic n="map" /></button></div>)}
          {mapPick && pack && <PickPoint pack={pack} locs={lists.locations as never} at={loc?.lat != null ? [loc.lat, loc.lon] : undefined} onClose={() => setMapPick(false)} onPick={pickAt} />}
          {mapPick && !pack && <PickMap locs={lists.locations as never} value={d.location_id} onClose={() => setMapPick(false)} onPick={(id) => { const l = lists.locations.find((x) => x.id === id); setLoc(id, l?.lat, l?.lon) }} />}
          {pick('station_id', 'Police station', stationOpts(lists))}
        </div>

        <fieldset className={`field ${errors.entities ? 'invalid' : ''}`}><legend>Persons, groups, phones, vehicles, accounts, ID numbers</legend>
          {!!ents.length && <ul className="ent-list">{ents.map((x, i) => <EntityRow key={i} x={x} i={i} set={(n) => setEnts(ents.map((y, j) => (j === i ? n : y)))} remove={() => setEnts(ents.filter((_, j) => j !== i))} />)}</ul>}
          <div className="chips">{ENTITY_KINDS.map((k) => <button key={k} type="button" className="btn sm" onClick={() => setEnts([...ents, { kind: k, name: '' }])}><Ic n="entry" />{ENTITY[k]}</button>)}</div>
          {errors.entities && <p className="err" role="alert">{errors.entities}</p>}
        </fieldset>

        <div className="f-row">
          {pick('mo_id', 'Modus operandi', opts(lists.mos))}
          {field('persons', 'Number of persons', <div className="inp-seg">
            <input id="f-persons" className="num" inputMode="numeric" placeholder="0" value={d.persons ?? ''} onChange={(e) => { const n = e.target.value.replace(/\D/g, ''); set('persons', n === '' ? null : Number(n)) }} />
            <Seg sm value={d.persons_approx ? 'approx' : 'exact'} onChange={(v) => set('persons_approx', v === 'approx')} items={[['exact', 'Exact'], ['approx', 'Approx']]} /></div>)}
        </div>
        <div className="f-row">
          {pick('source_type_id', 'Source type', opts(lists.sources))}
          {text('source_code', 'Source code (never a name)', 'S-014')}
          {field('grading', 'Source grading', <GradingSelect value={d.grading} onChange={(v) => set('grading', v)} />)}
        </div>
        <div className="f-row">
          <div className="field"><label>Verification</label><Seg sm value={d.verification ?? 'Unverified'} onChange={(v) => set('verification', v)} items={VERIFICATION.map((v) => [v, v])} /></div>
          <div className="field"><label>Priority</label><Seg sm value={d.priority ?? 'none'} onChange={(v) => set('priority', v === 'none' ? null : v)} items={[['none', 'None'], ...PRIORITY.map((v) => [v, v] as [string, string])]} /></div>
        </div>

        <fieldset className={`field ${errors.action ? 'invalid' : ''}`}><legend>Action</legend>
          {acts.map((a) => <p key={a.id} className="hint">{a.task} · {a.team ?? 'not assigned'}{a.due && ` · due ${fmtDate(a.due)}`} · {a.result ?? a.state}</p>)}
          <div className="act-row">
            <input aria-label="Action to be taken" placeholder={acts.length ? 'Add another action' : 'What is to be done'} value={act.task} onChange={(e) => set('action', { ...act, task: e.target.value })} />
            <Select label="Assigned to" placeholder="Assign to" value={act.team_id ? String(act.team_id) : ''} onChange={(v) => set('action', { ...act, team_id: num(v) ?? null })} options={opts(lists.teams)} />
            <input type="date" aria-label="Due date" title="Due date" value={act.due ?? ''} onChange={(e) => set('action', { ...act, due: e.target.value || null })} />
          </div>
          {errors.action && <p className="err" role="alert">{errors.action}</p>}
        </fieldset>
        {att.field}

        <details key={entryId ?? 'new'} className="more" open={!!(d.fir_no || d.act_section || d.case_stage || d.seized)}>
          <summary><Ic n="chevron" />Case details</summary>
          <div className="more-body">
            {text('fir_no', 'FIR or GD number')}{text('act_section', 'Act and section')}
            {field('case_stage', 'Case stage', <Select id="f-case_stage" placeholder="Select…" value={d.case_stage ?? ''} onChange={(v) => set('case_stage', v || null)} options={names(STAGES)} />)}
            {text('seized', 'Seized items')}
          </div>
        </details>
        <details className="more" open={!!(d.shared_with || d.tags || d.remarks || d.expires_on || d.review_on)}>
          <summary><Ic n="chevron" />Review, sharing and remarks</summary>
          <div className="more-body">
            {date('review_on', 'Review on')}{date('expires_on', 'Expires on')}
            {text('shared_with', 'Shared with', 'Other agency')}{text('tags', 'Tags', 'comma separated')}
            {field('remarks', 'Remarks', <textarea id="f-remarks" rows={2} value={d.remarks ?? ''} onChange={(e) => set('remarks', e.target.value)} />, true)}
          </div>
        </details>

        <DupBanner dups={dups} onBack={() => setDups([])} onSave={() => save(false, true)} />
        <footer className="f-actions">
          <button type="button" className="btn ghost" onClick={onDone}>{status === 'saved' ? 'Done' : 'Cancel'}</button>
          {!editId && <button type="button" className="btn" onClick={clear}>{savedId ? 'New entry' : 'Clear'}</button>}
          <span className="spacer" />
          {draft && <button type="button" className="btn" disabled={status === 'saving'} onClick={() => save(true)}>Save draft</button>}
          <SaveButton status={status} />
        </footer>
      </form>
      {entryId && !draft && <section className="card card-b form-links"><EntryLinks key={`${entryId}${status}`} id={entryId} onShow={onShow} /></section>}
    </div>
  )
}
