import type Database from 'better-sqlite3-multiple-ciphers'
import { createEntry } from './entries.ts'
import { linkEntry } from './links.ts'
import { today } from '../shared/validate.ts'

// Developer-only sample entries so the map, profiles, links and reports have something to show.
const PLACES = ['Kargil', 'Drass', 'Leh', 'Chushul', 'Nyoma', 'Uri', 'Kupwara', 'Gurez', 'Poonch', 'Rajouri', 'Akhnoor', 'Pathankot', 'Fazilka', 'Jaisalmer', 'Barmer', 'Bhuj', 'Gangtok', 'Nathu La', 'Tawang', 'Walong', 'Siliguri', 'Imphal']
const TEXT: Record<string, string[]> = {
  HUMINT: ['Source reports movement of porters towards the ridge', 'Villagers report strangers asking about the bridge', 'Source reports new supply dump near the nala', 'Local contact reports convoy of trucks at night'],
  SIGINT: ['Increase in radio traffic, two new call signs', 'Short bursts on HF after midnight', 'Unknown net active on VHF near the post'],
  IMINT: ['New shelters seen on UAV imagery', 'Fresh vehicle tracks on imagery near the pass', 'Construction of a helipad seen on imagery'],
  OSINT: ['Local news reports road widening near the border', 'Social media posts show troop movement by rail'],
  ELINT: ['New radar emission detected across the valley'],
  TECHINT: ['Recovered drone parts identified as commercial quadcopter'],
  'OBS / Patrol report': ['Fresh tracks on the ridge NE of post', 'Patrol saw smoke from the forward slope', 'OP reports movement of 4 men along the ridgeline', 'Patrol found an abandoned camp site']
}

export function addDemo(db: Database.Database, n = 90) {
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) // fixed seed: same demo every time
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
  const ids = (sql: string, ...a: unknown[]) => (db.prepare(sql).all(...a) as { id: number }[]).map((r) => r.id)
  const locs = ids(`SELECT id FROM location WHERE name IN (${PLACES.map(() => '?').join(',')})`, ...PLACES)
  const forms = ids('SELECT id FROM formation WHERE id NOT IN (SELECT parent_id FROM formation WHERE parent_id IS NOT NULL)')
  const arms = ids('SELECT id FROM arm'), appts = ids('SELECT id FROM appointment')
  const cats = db.prepare('SELECT id, name FROM category').all() as { id: number; name: string }[]
  const end = new Date(today() + 'T00:00:00Z')
  let made = 0
  for (let i = 0; i < n; i++) {
    const c = pick(cats), d = new Date(end); d.setUTCDate(d.getUTCDate() - Math.floor(rnd() ** 1.4 * 45))
    const r = createEntry(db, {
      date: d.toISOString().slice(0, 10), location_id: pick(locs), formation_id: pick(forms), arm_id: pick(arms), category_id: c.id,
      input: pick(TEXT[c.name] ?? TEXT.HUMINT), strength: rnd() < .6 ? 2 + Math.floor(rnd() * 30) : null, strength_approx: rnd() < .5,
      appointment_ids: [pick(appts)], source: `SRC-${1 + Math.floor(rnd() * 9)}`, tags: pick(['night', 'vehicles', 'ridge', 'bridge', 'radio', '']),
      priority: pick(['Low', 'Med', 'High', null] as const)
    }, true)
    if (r.ok) { linkEntry(db, r.id); made++ }
  }
  return made
}
