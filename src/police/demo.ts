import type Database from 'better-sqlite3-multiple-ciphers'
import { addListItem, createEntry, closeAction, listActions, updateEntity } from './entries.ts'
import { linkEntry } from './links.ts'
import { listLinks, setLinkStatus } from '../main/links.ts'
import { addDays, today } from '../shared/validate.ts'
import type { EntRef, PDraft } from './shared.ts'

// Made-up town, people and numbers, as in the proposal's screens. No real station or person.
const LAT = 30.2, LON = 76.9
const PLACES: [string, number, number][] = [['Bus stand', 0, 0], ['Market Road', .012, .008], ['Town Square', -.004, .022], ['Rail Yard', -.016, -.014], ['Warehouse 7', -.006, .05], ['Highway KM 34', .02, .046], ['River Ghat', -.028, .034], ['Forest Camp Rd', .034, -.03], ['Village C', -.036, -.034]]
const ring = (w: number, s: number, e: number, n: number) => JSON.stringify([[[LON + w, LAT + s], [LON + e, LAT + s], [LON + e, LAT + n], [LON + w, LAT + n], [LON + w, LAT + s]]])
const STATIONS: [string, string][] = [['PS Town A', ring(-.02, -.05, .03, .045)], ['PS East Gate', ring(.03, -.05, .08, .045)], ['PS Hillside', ring(-.07, -.05, -.02, .045)]]
const AT: Record<string, string> = { 'Warehouse 7': 'PS East Gate', 'Highway KM 34': 'PS East Gate', 'River Ghat': 'PS East Gate', 'Forest Camp Rd': 'PS Hillside', 'Village C': 'PS Hillside' }

const A: EntRef = { kind: 'person', name: 'Person A', alias: 'B', role: 'Courier' }, VAN: EntRef = { kind: 'vehicle', name: 'XX00XX0000' }, PHONE: EntRef = { kind: 'phone', name: '98XXXXXX10' }
const G1: EntRef = { kind: 'gang', name: 'Group 1' }, CAR: EntRef = { kind: 'vehicle', name: 'XX00YY0001' }
type Row = [ago: number, cat: string, place: string, input: string, ents: EntRef[], more?: Partial<PDraft>, act?: [string, string, number, string?]]
const V = 'Verified'
const ROWS: Row[] = [
  [12, 'Narcotics', 'Bus stand', 'White van seen twice near the bus stand after dark', [VAN], { grading: 'A2', verification: V }],
  [10, 'Narcotics', 'Bus stand', 'Same white van parked behind the bus stand for one hour', [VAN], { grading: 'A2', verification: V }, ['Check ownership of the vehicle', 'PS Town A', -5]],
  [8, 'Organised crime', 'Market Road', 'Person A met two members of Group 1 at a tea stall', [A, G1], { grading: 'B2', verification: V, extra: { leader: 'Person C', area: 'Market Road', rivals: 'Group 2', status: 'On bail', previous: '2' } }, ['Verify hideout near Rail Yard', 'Crime Branch', -3]],
  [6, 'Narcotics', 'River Ghat', 'Phone used at River Ghat to fix a meeting', [PHONE], { grading: 'B2', verification: V, extra: { substance: 'Ganja', route: 'East Gate to River Ghat' } }, ['Trace supply point at River Ghat', 'Narcotics cell', -2]],
  [4, 'Narcotics', 'Bus stand', 'Person A using the van to move a consignment on 18th', [A, VAN], { grading: 'B2', verification: V, priority: 'High', mo: 1, extra: { substance: 'Ganja', quantity: '12', unit: 'kg', route: 'East Gate to River Ghat' } } as Partial<PDraft>, ['Meet source S-014 again', 'Narcotics cell', 1]],
  [3, 'Organised crime', 'Market Road', 'Phone of Person A active near Market Road shops', [PHONE, A], { grading: 'C3' }, ['Identify user of the second phone', 'Crime Branch', -1]],
  [1, 'Organised crime', 'Warehouse 7', 'Two vehicles unloading after midnight, Group 1 men present', [G1, CAR], { grading: 'B3', persons: 6, persons_approx: true }],
  [0, 'Law and order', 'Town Square', 'Gathering of about 200 planned at Town Square', [{ kind: 'person', name: 'Organiser D', role: 'Organiser' }], { grading: 'B2', verification: V, persons: 200, persons_approx: true, extra: { event: 'Protest', organiser: 'Organiser D', expected: '200', permission: 'Applied for', force: '1 platoon' } }, ['Plan deployment at Town Square', 'PS Town A', 2]],
  [0, 'Narcotics', 'Bus stand', 'Courier names a contact known as B', [{ kind: 'person', name: 'Person E', alias: 'B', role: 'Courier' }], { grading: 'C3', extra: { memo: 'SM 14/2026' } }, ['Identify the contact known as B', 'Narcotics cell', 3]],
  [2, 'Extremism and terrorism', 'Forest Camp Rd', 'Group of 6 to 8 seen moving north with rucksacks', [{ kind: 'gang', name: 'Outfit X' }], { grading: 'C2', persons: 7, persons_approx: true, priority: 'High', extra: { outfit: 'Outfit X', weapons: '2 long weapons', camp: 'Forest camp', direction: 'N' } }, ['Share input with neighbouring district', 'Special Branch', 1]],
  [5, 'Extremism and terrorism', 'Forest Camp Rd', 'Cooking smoke and tents seen inside the forest', [{ kind: 'gang', name: 'Outfit X' }], { grading: 'B3', extra: { camp: 'Forest camp' } }],
  [7, 'Organised crime', 'Rail Yard', 'Shopkeeper received an extortion call from Group 1', [G1, { kind: 'person', name: 'Shopkeeper K', role: 'Victim' }, { kind: 'phone', name: '98XXXXXX22' }], { grading: 'A1', verification: V, fir_no: 'FIR 41/2026', act_section: 'BNS 308', case_stage: 'Under investigation' }, ['Record statement of the shopkeeper', 'PS Town A', -4, 'Arrest']],
  [9, 'Other', 'Village C', 'Unknown persons asking about vacant houses', [], { grading: 'D4', verification: 'Found false' }, ['Beat check of vacant houses', 'PS Hillside', -6, 'No result']],
  [11, 'Narcotics', 'Highway KM 34', 'Truck stopped, 4 kg seized from the tool box', [CAR, { kind: 'account', name: 'sample.k@bank' }], { grading: 'A1', verification: V, seized: '4 kg ganja, 1 phone', fir_no: 'FIR 38/2026', act_section: 'NDPS 20', case_stage: 'FIR registered', mo: 1, extra: { substance: 'Ganja', quantity: '4', unit: 'kg', memo: 'SM 11/2026' } } as Partial<PDraft>, ['Search the owner’s godown', 'Narcotics cell', -7, 'Seizure']],
  [14, 'Law and order', 'Town Square', 'Festival crowd expected, parking to be shifted', [], { grading: 'A2', verification: V, extra: { event: 'Festival', expected: '3000', permission: 'Given', force: '2 sections' } }, ['Traffic plan for the festival', 'PS Town A', -10, 'Prevented']]
]

export function addDemo(db: Database.Database) {
  const id = (t: string, name: string) => (db.prepare(`SELECT id FROM ${t} WHERE name = ?`).get(name) as { id: number } | undefined)?.id
  const need = (kind: Parameters<typeof addListItem>[1], t: string, name: string, more = {}) => id(t, name) ?? addListItem(db, kind, { name, ...more })
  const district = need('station', 'station', 'District X')
  for (const [n, b] of STATIONS) { const s = need('station', 'station', n, { parent_id: district }); db.prepare('UPDATE station SET boundary = ? WHERE id = ?').run(b, s); need('team', 'team', n) }
  for (const [n, dy, dx] of PLACES) need('location', 'location', n, { lat: LAT + dy, lon: LON + dx })
  need('gang', 'entity', 'Group 1'); need('gang', 'entity', 'Outfit X')
  const src = (n: string) => id('source_type', n) ?? null, now = today()
  let made = 0
  for (const [ago, cat, place, input, entities, more, act] of [...ROWS].sort((a, b) => b[0] - a[0])) {
    const { mo, ...rest } = (more ?? {}) as Partial<PDraft> & { mo?: number }
    const d: PDraft = {
      date: addDays(now, -ago), occurred_on: addDays(now, -ago), category_id: id('category', cat)!, input, location_id: id('location', place)!, station_id: id('station', AT[place] ?? 'PS Town A'),
      mo_id: mo ? id('mo', 'Concealed in vehicle') : null, source_type_id: src(made % 2 ? 'Informer' : 'Beat report'), source_code: made % 2 ? 'S-014' : null, review_on: addDays(now, ago > 10 ? -1 : 90), entities, ...rest,
      action: act ? { task: act[0], team_id: id('team', act[1]), due: addDays(now, act[2]) } : null
    }
    const r = createEntry(db, d, true)
    if (!r.ok) continue
    made++; linkEntry(db, r.id)
    if (act?.[3]) closeAction(db, listActions(db, { entry_id: r.id })[0].id, act[3])
  }
  // A few links already decided, so profiles show both kinds.
  for (const l of listLinks(db)) if (l.rules.includes('vehicle') || l.rules.includes('phone')) setLinkStatus(db, l.a.id, l.b.id, 'confirmed')
  const a = id('entity', 'Person A'); if (a) updateEntity(db, a, { alias: 'B', status: 'On bail', previous_cases: 2, review_on: addDays(now, 90) })
  db.prepare(`INSERT OR REPLACE INTO setting VALUES ('demo', '1')`).run()
  return made
}
