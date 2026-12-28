import type { Entry, Lists } from '../preload'
import type { EditionUi } from '../renderer/edition'
import { fmtDate, formationPaths } from '../renderer/ui'
import { mgrs } from '../shared/mgrs'
import { gradingText } from '../shared/validate'
import EntryForm from '../renderer/views/EntryForm'
import Register from '../renderer/views/Register'
import Dashboard from '../renderer/views/Dashboard'
import MapView from '../renderer/views/MapView'
import Profile from '../renderer/views/Profile'
import Report from '../renderer/views/Report'

// Army edition pages.
export const ui: EditionUi = {
  nav: [
    ['dashboard', 'dashboard', 'Dashboard', 'Dash'], ['entry', 'entry', 'New entry', 'New'], ['search', 'search', 'Search and link', 'Find'],
    ['map', 'map', 'Map', 'Map'], ['profile', 'profile', 'Profiles', 'Prof'], ['report', 'report', 'Report builder', 'Rpt']
  ],
  page: (c) => {
    const { view, lists, go, select, open, toReport } = c, fresh = () => go('entry')
    if (view === 'entry') return <EntryForm key={c.editId ?? 'new'} lists={lists} editId={c.editId} onDone={() => go('search')} reload={c.reload} />
    if (view === 'search') return <Register lists={lists} text={c.q} focus={c.focus} only={c.only} onAll={() => c.setOnly(undefined)} onOpen={open} onSelect={select} onNew={fresh} onReport={toReport} />
    if (view === 'dashboard') return <Dashboard onOpen={open} onSelect={select} onPick={select} onProfile={c.toProfile} onNew={fresh} onReport={() => go('report')} onSearch={() => go('search')} q={c.q} />
    if (view === 'map') return <MapView lists={lists} onSelect={select} reload={c.reload} onShowIds={(ids) => { go('search'); c.setOnly(ids) }} onReport={toReport} />
    if (view === 'profile') return <Profile lists={lists} start={c.prof} onSelect={select} onPeek={c.setSel} onOpen={open} onNew={fresh} onReport={(kind, id, name) => { c.setScope({ kind, id, name }); c.setPicks(undefined); go('report') }} />
    return <Report lists={lists} scope={c.scope} ids={c.picks} onClearIds={() => c.setPicks(undefined)} />
  },
  details: (e: Entry) => <>
    <dt>Date</dt><dd className="num">{fmtDate(e.date)}</dd>
    <dt>Location</dt><dd>{e.location}</dd>
    {e.lat != null && e.lon != null && <><dt>Lat, long</dt><dd className="num">{e.lat.toFixed(4)}, {e.lon.toFixed(4)}</dd></>}
    <dt>Formation</dt><dd>{e.formation}</dd>
    <dt>Regt / Arms</dt><dd>{e.arm}</dd>
    <dt>Strength</dt><dd className="num">{e.strength == null ? '–' : `${e.strength_approx ? '~' : ''}${e.strength}`}</dd>
    <dt>Appointments</dt><dd>{e.appointments ?? '–'}</dd>
    <dt>Source</dt><dd>{e.source || '–'}</dd>
    <dt>Grid ref</dt><dd className="num">{e.grid_ref || (e.lat != null && e.lon != null ? mgrs(e.lat, e.lon) : '–')}</dd>
    <dt>Grading</dt><dd>{e.grading ? gradingText(e.grading) : '–'}</dd>
  </>,
  profiles: (lists: Lists) => [
    ...lists.locations.map((l) => ({ kind: 'location', id: l.id, label: l.name, icon: 'pin' })),
    ...formationPaths(lists.formations).map((f) => ({ kind: 'formation', id: f.id, label: f.label, icon: 'profile' })),
    ...lists.appointments.map((a) => ({ kind: 'appointment', id: a.id, label: a.name, icon: 'profile' }))
  ]
}
