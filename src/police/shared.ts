import { today } from '../shared/validate.ts'

// Things two inputs can share. A phone also covers an IMEI; an account is a bank account or a UPI ID; an ID number is Aadhaar, PAN, passport, voter ID or driving licence.
export const ENTITY = { person: 'Person', gang: 'Gang or group', phone: 'Phone or IMEI', vehicle: 'Vehicle', account: 'Account or UPI', idno: 'ID number' } as const
export type EntityKind = keyof typeof ENTITY
export const ENTITY_KINDS = Object.keys(ENTITY) as EntityKind[]

export const ROLES = ['Suspect', 'Accused', 'Leader', 'Member', 'Associate', 'Courier', 'Supplier', 'Organiser', 'Witness', 'Victim', 'Minor']
export const PROTECTED = ['Victim', 'Minor'] // names of these can be masked in reports
export const VERIFICATION = ['Unverified', 'Verified', 'Found false']
export const PRIORITY = ['Low', 'Med', 'High']
export const STAGES = ['Under inquiry', 'FIR registered', 'Under investigation', 'Charge sheet filed', 'Under trial', 'Closed']
export const PERSON_STATUS = ['Wanted', 'On bail', 'In custody', 'Absconding', 'Under watch', 'Released']
export const RESULTS = ['No result', 'Seizure', 'Arrest', 'Prevented']

// Extra fields a category opens: [key, label, choices?]
type Field = [key: string, label: string, choices?: string[]]
export const EXTRA: Record<string, Field[]> = {
  'Organised crime': [['leader', 'Leader'], ['area', 'Area of influence'], ['rivals', 'Rival groups'], ['allies', 'Allied groups'], ['status', 'Wanted or bail status', PERSON_STATUS], ['previous', 'Previous cases']],
  Narcotics: [['substance', 'Substance', ['Ganja', 'Charas', 'Opium', 'Heroin', 'Cocaine', 'MDMA', 'Methamphetamine', 'Pharmaceutical', 'Other']], ['quantity', 'Quantity'], ['unit', 'Unit', ['g', 'kg', 'tablets', 'bottles', 'litres']], ['route', 'Route'], ['origin', 'Suspected origin'], ['memo', 'Seizure memo number']],
  'Extremism and terrorism': [['outfit', 'Outfit'], ['weapons', 'Weapons seen'], ['camp', 'Camp or hideout type', ['Forest camp', 'House', 'Rented room', 'Cave', 'Moving, no camp', 'Other']], ['direction', 'Direction of movement', ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']]],
  'Law and order': [['event', 'Event type', ['Protest', 'Rally', 'Procession', 'Strike', 'Festival', 'Election meeting', 'Other']], ['organiser', 'Organiser'], ['expected', 'Expected crowd'], ['actual', 'Actual crowd'], ['permission', 'Permission', ['Given', 'Refused', 'Applied for', 'Not applied for']], ['force', 'Force deployed']]
}

export type EntRef = { id?: number; kind: EntityKind; name: string; alias?: string; role?: string }
export type NewAction = { task: string; team_id?: number | null; due?: string | null }
export type PDraft = {
  date: string; occurred_on?: string | null; category_id: number; input: string; location_id: number; station_id?: number | null; mo_id?: number | null
  persons?: number | null; persons_approx?: boolean; source_type_id?: number | null; source_code?: string | null; grading?: string | null
  verification?: string; priority?: string | null; fir_no?: string | null; act_section?: string | null; case_stage?: string | null; seized?: string | null
  expires_on?: string | null; review_on?: string | null; shared_with?: string | null; tags?: string | null; remarks?: string | null
  extra?: Record<string, string>; entities?: EntRef[]; action?: NewAction | null; draft?: boolean
}
export type PEntry = Omit<PDraft, 'extra' | 'entities' | 'action' | 'draft'> & {
  id: number; sno: string; draft: number; extra: string | null; entities_json: string; created_at: string
  location: string; lat: number | null; lon: number | null; station: string | null; district: string | null; category: string; mo: string | null; source_type: string | null
  attachment_count: number; file_hit?: string; open_actions: number; link: 'linked' | 'pending' | 'none'
}
export type EntityOnEntry = { id: number; kind: EntityKind; name: string; alias: string | null; role: string | null; protect: number }
export const entitiesOf = (e: { entities_json: string }) => JSON.parse(e.entities_json || '[]') as EntityOnEntry[]
export type Action = { id: number; entry_id: number; sno: string; input: string; task: string; team_id: number | null; team: string | null; due: string | null; result: string | null; outcome: string | null; closed_on: string | null; state: 'Overdue' | 'Pending' | 'Closed' }

type Item = { id: number; name: string }
export type PLists = {
  stations: (Item & { parent_id: number | null; boundary: string | null })[]; categories: Item[]; mos: Item[]; sources: Item[]; teams: Item[]; gangs: Item[]
  locations: (Item & { lat: number; lon: number })[]
  demo: boolean // sample data was loaded
}

const ID_TYPE = /^(aadhaar|pan|passport|voter id|driving licence)\b[^A-Z0-9]*/i
// One spelling per value, so "+91 98765 43210" and "9876543210" are the same phone. '' = not in the right format.
export function keyOf(kind: EntityKind, v: string): string {
  const t = v.trim()
  if (kind === 'phone') { // X stands for a digit that isn't known: 98XXXXXX10
    const d = t.toUpperCase().replace(/[^\dX]/g, ''), n = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d[0] === '0' ? d.slice(1) : d
    return /^([6-9][\dX]{9}|\d{15})$/.test(n) ? n : ''
  }
  if (kind === 'vehicle') { const p = t.toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(p) ? p : '' }
  if (kind === 'account') { const a = t.replace(/\s/g, '').toLowerCase(); return /^([\w.-]{2,}@[a-z][a-z0-9.]+|\d{9,18})$/.test(a) ? a : '' }
  if (kind === 'idno') { // the type may stand in front: "PAN ABCPS1234K" and "ABCPS1234K" are the same
    const n = t.replace(ID_TYPE, '').toUpperCase().replace(/[ /-]/g, '')
    return /^aadhaar/i.test(t) ? (/^\d{12}$/.test(n) ? n : '') : /^(?=(.*\d){4})(?!.*XXXX)[A-Z0-9]{6,20}$/.test(n) ? n : ''
  }
  return t.toLowerCase().replace(/\s+/g, ' ')
}
const FORMAT: Record<EntityKind, string> = {
  person: 'Enter a name.', gang: 'Enter a name.', phone: 'Phone: 10 digits (X for an unknown digit), or a 15-digit IMEI.', vehicle: 'Vehicle number like PB01AB1234.', account: 'Account: 9 to 18 digits, or a UPI ID like name@bank.', idno: 'ID number like Aadhaar 1234 5678 9012 or PAN ABCPS1234K.'
}

const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const TEXTS = ['fir_no', 'act_section', 'seized', 'shared_with', 'tags', 'remarks'] as const

// Field-level errors, checked in the form and again in main. A draft may be incomplete, but what is filled must be valid.
export function validate(d: Partial<PDraft>): Record<string, string> {
  const e: Record<string, string> = {}
  if (!isDate(d.date)) e.date = 'Pick a date.'
  else if (d.date! > today()) e.date = "Date can't be in the future."
  if (!d.draft) {
    if (!d.category_id) e.category_id = 'Choose one.'
    if (!d.location_id) e.location_id = 'Choose one.'
    if (!d.input?.trim()) e.input = 'Describe the input.'
  }
  if ((d.input?.length ?? 0) > 2000) e.input = 'Keep it under 2000 characters.'
  for (const k of TEXTS) if (String(d[k] ?? '').length > 500) e[k] = 'Keep it under 500 characters.'
  for (const k of ['occurred_on', 'expires_on', 'review_on'] as const) if (d[k] && !isDate(d[k])) e[k] = 'Pick a date.'
  if (d.persons != null && (!Number.isInteger(d.persons) || d.persons < 0)) e.persons = 'Whole number, 0 or more.'
  // A code only: this stops an informer's name from being typed here.
  if (d.source_code && !/^[A-Za-z]{1,3}-?\d{1,6}$/.test(d.source_code.trim())) e.source_code = 'Code only, like S-014. Never a name.'
  if (d.grading && !/^[A-F][1-6]$/.test(d.grading)) e.grading = 'Pick a grading like B2.'
  if (d.verification && !VERIFICATION.includes(d.verification)) e.verification = 'Choose one.'
  if (d.priority && !PRIORITY.includes(d.priority)) e.priority = 'Choose one.'
  if (d.case_stage && !STAGES.includes(d.case_stage)) e.case_stage = 'Choose one.'
  for (const v of Object.values(d.extra ?? {})) if (String(v ?? '').length > 300) e.extra = 'Keep each detail under 300 characters.'
  for (const x of d.entities ?? []) {
    if (!(x.kind in ENTITY) || !keyOf(x.kind, x.name) || x.name.length > 120) e.entities = `${x.name || 'Empty'}: ${FORMAT[x.kind] ?? 'unknown kind.'}`
    else if ((x.alias?.length ?? 0) > 200) e.entities = 'Keep aliases under 200 characters.'
  }
  const a = d.action
  if (a && (a.task?.trim() || a.team_id || a.due)) {
    if (!a.task?.trim()) e.action = 'Say what is to be done.'
    else if (a.task.length > 300) e.action = 'Keep it under 300 characters.'
    else if (a.due && !isDate(a.due)) e.action = 'Pick a due date.'
  }
  return e
}
