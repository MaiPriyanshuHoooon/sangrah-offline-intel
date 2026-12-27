export type Draft = {
  date: string; location_id: number; formation_id: number; arm_id: number; category_id: number
  input: string; strength?: number | null; strength_approx?: boolean; appointment_ids?: number[]
  source?: string; collected_on?: string; tags?: string; grid_ref?: string; remarks?: string; priority?: 'Low' | 'Med' | 'High' | null
  grading?: string | null // source reliability A–F + information credibility 1–6, e.g. 'B2'
}

// Local calendar date (UTC would be a day behind in IST before 0530 h).
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

// Shift a YYYY-MM-DD date by n days (UTC maths, so no DST surprises).
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)

// Field-level errors so the form can mark each bad field.
export function validate(d: Partial<Draft>): Record<string, string> {
  const e: Record<string, string> = {}
  if (!d.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) e.date = 'Pick a date.'
  else if (d.date > today()) e.date = "Date can't be in the future."
  for (const k of ['location_id', 'formation_id', 'arm_id', 'category_id'] as const) if (!d[k]) e[k] = 'Choose one.'
  if (!d.input?.trim()) e.input = 'Describe the input.'
  else if (d.input.length > 2000) e.input = 'Keep it under 2000 characters.'
  for (const k of ['source', 'tags', 'grid_ref', 'remarks', 'collected_on'] as const) if (String(d[k] ?? '').length > 500) e[k] = 'Keep it under 500 characters.'
  if (d.strength != null && (!Number.isInteger(d.strength) || d.strength < 0)) e.strength = 'Whole number, 0 or more.'
  if (d.grading && !/^[A-F][1-6]$/.test(d.grading)) e.grading = 'Pick a grading like B2.'
  return e
}

// First-run password rules; the lock screen ticks them off and main enforces them.
export const PW_RULES: [string, string, (v: string) => boolean][] = [
  ['len', 'At least 8 characters', (v) => v.length >= 8],
  ['up', 'An uppercase letter (A–Z)', (v) => /[A-Z]/.test(v)],
  ['lo', 'A lowercase letter (a–z)', (v) => /[a-z]/.test(v)],
  ['num', 'A number (0–9)', (v) => /\d/.test(v)],
  ['sp', 'A special character (@ # $ …)', (v) => /[^A-Za-z0-9\s]/.test(v)]
]
export const strongPassword = (v: string) => PW_RULES.every(([, , ok]) => ok(v))

// Admiralty grading: how reliable the source is (A–F) and how likely the information is true (1–6).
export const RELIABILITY = ['Completely reliable', 'Usually reliable', 'Fairly reliable', 'Not usually reliable', 'Unreliable', 'Reliability cannot be judged']
export const CREDIBILITY = ['Confirmed', 'Probably true', 'Possibly true', 'Doubtful', 'Improbable', 'Truth cannot be judged']
export const gradingText = (g: string) => `${g[0]}${g[1]} · ${RELIABILITY['ABCDEF'.indexOf(g[0])]}, ${CREDIBILITY[+g[1] - 1].toLowerCase()}`
