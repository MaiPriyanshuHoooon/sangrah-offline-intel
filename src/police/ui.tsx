import { useEffect, useState } from 'react'
import type { EditionUi } from '../renderer/edition'
import { fmtDate, toast } from '../renderer/ui'
import { gradingText, today } from '../shared/validate'
import { api } from './api'
import { ENTITY, ENTITY_KINDS, EXTRA, entitiesOf, type Action, type PEntry, type PLists } from './shared'
import Actions from './views/Actions'
import Dashboard from './views/Dashboard'
import EntryForm from './views/EntryForm'
import PoliceMap from './views/Map'
import Profile from './views/Profile'
import Register from './views/Register'
import Report from './views/Report'
import { VerBadge } from './views/parts'

function EntryActions({ id }: { id: number }) {
  const [xs, setXs] = useState<Action[]>([])
  useEffect(() => { api.actions({ entry_id: id }).then(setXs) }, [id])
  return xs.map((a) => <span key={a.id} style={{ display: 'contents' }}><dt>Action</dt><dd>{a.task}. {a.team ?? 'Not assigned'}, {a.result ?? a.state.toLowerCase()}{a.due && a.state !== 'Closed' ? `, due ${fmtDate(a.due)}` : ''}</dd></span>)
}

// Police edition pages.
export const ui: EditionUi = {
  nav: [
    ['dashboard', 'dashboard', 'Dashboard', 'Dash'], ['entry', 'entry', 'New entry', 'New'], ['all', 'sheet', 'All entries', 'All'], ['search', 'search', 'Search and link', 'Find'],
    ['profile', 'profile', 'Profiles', 'Prof'], ['map', 'map', 'Map view', 'Map'], ['actions', 'check', 'Actions', 'Act'], ['report', 'report', 'Reports', 'Rpt']
  ],
  page: (c) => {
    const { view, go, select, open, toReport, toProfile } = c, lists = c.lists as PLists, fresh = () => go('entry')
    if (view === 'entry') return <EntryForm key={c.editId ?? 'new'} lists={lists} editId={c.editId} onDone={() => go('all')} onShow={select} reload={c.reload} />
    if (view === 'all' || view === 'search') return <Register key={view} chart={view === 'search'} lists={lists} text={c.q} focus={c.focus} only={c.only} onAll={() => c.setOnly(undefined)} onOpen={open} onSelect={select} onNew={fresh} onReport={toReport} onProfile={toProfile} />
    if (view === 'dashboard') return <Dashboard lists={lists} q={c.q} go={go} onOpen={open} onSelect={select} onProfile={toProfile} reload={c.reload} />
    if (view === 'map') return <PoliceMap onShot={() => toast('This map view will be in the report.', ['Open report', () => go('report')])} lists={lists} onSelect={select} reload={c.reload} onShowIds={(ids) => { go('search'); c.setOnly(ids) }} onReport={toReport} />
    if (view === 'profile') return <Profile lists={lists} start={c.prof} onSelect={select} onOpen={open} onNew={fresh} onProfile={toProfile} onReport={(kind, id, name) => { c.setScope({ kind, id, name }); c.setPicks(undefined); go('report') }} />
    if (view === 'actions') return <Actions lists={lists} onSelect={select} />
    return <Report lists={lists} scope={c.scope} ids={c.picks} onClearIds={() => c.setPicks(undefined)} />
  },
  details: (e: PEntry) => {
    const extra = JSON.parse(e.extra ?? '{}') as Record<string, string>
    const rows: [string, string | null | undefined][] = [
      ['Received', fmtDate(e.date)], ['Occurred', e.occurred_on && fmtDate(e.occurred_on)], ['Location', e.location], ['Lat, long', e.lat != null && e.lon != null ? `${e.lat.toFixed(4)}, ${e.lon.toFixed(4)}` : null], ['Station', [e.station, e.district].filter(Boolean).join(', ')],
      ...entitiesOf(e).map((x) => [ENTITY[x.kind], `${x.name}${x.alias ? ` (alias ${x.alias})` : ''}${x.role ? `, ${x.role.toLowerCase()}` : ''}`] as [string, string]),
      ...(EXTRA[e.category] ?? []).map(([k, l]) => [l, extra[k]] as [string, string | undefined]),
      ['Modus operandi', e.mo], ['Persons', e.persons == null ? null : `${e.persons_approx ? 'about ' : ''}${e.persons}`], ['Source', [e.source_type, e.source_code].filter(Boolean).join(' ')], ['Grading', e.grading && gradingText(e.grading)],
      ['FIR or GD', e.fir_no], ['Act, section', e.act_section], ['Case stage', e.case_stage], ['Seized', e.seized], ['Shared with', e.shared_with], ['Review on', e.review_on && fmtDate(e.review_on)], ['Expires', e.expires_on && fmtDate(e.expires_on)], ['Tags', e.tags], ['Remarks', e.remarks]
    ]
    return <>{rows.filter(([, v]) => v).map(([k, v], i) => <span key={i} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></span>)}<EntryActions id={e.id} /></>
  },
  badges: (e: PEntry) => <>{e.draft ? <span className="badge">Draft</span> : <VerBadge v={e.verification} />}{[e.review_on, e.expires_on].some((d) => d && d <= today()) && <span className="badge false">Review due</span>}</>,
  // people, numbers and groups come from the register, by name, alias or part of a number
  find: async (text) => (await Promise.all(ENTITY_KINDS.map((k) => api.entities(k, text, 5)))).flat().map((x) => ({ kind: x.kind, id: x.id, label: `${x.name}${x.alias ? ` (${x.alias})` : ''} · ${ENTITY[x.kind]}`, icon: x.kind === 'person' ? 'user' : 'link' })),
  profiles: (l: PLists) => [
    ...l.locations.map((x) => ({ kind: 'location', id: x.id, label: x.name, icon: 'pin' })), ...l.stations.map((s) => ({ kind: 'station', id: s.id, label: s.name, icon: 'shield' }))
  ],
  settingsExtra: ({ kind, reload }) => kind === 'station' && <section className="card entry-form"><div><h3>Police station limits</h3><p className="hint">Choose a GeoJSON file with one area per police station. It needs a name and, if possible, a district for each. Matching stations get their limits; others are added.</p></div>
    <div><button className="btn" onClick={async () => { const r = await api.importLimits(); if (!r) return; if ('error' in r) return toast(r.error); reload(); toast(`Limits set for ${r.set} stations${r.added ? `, ${r.added} new` : ''}${r.skipped ? `. ${r.skipped} areas had no name or shape` : ''}.`) }}>Load limits from file</button></div></section>
}
