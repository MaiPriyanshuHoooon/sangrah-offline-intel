export type Draft = {
  date: string; location_id: number; formation_id: number; arm_id: number; category_id: number
  input: string; strength?: number | null; strength_approx?: boolean; appointment_ids?: number[]
  source?: string; collected_on?: string; tags?: string; grid_ref?: string; remarks?: string; priority?: 'Low' | 'Med' | 'High' | null
}

// Local calendar date (UTC would be a day behind in IST before 0530 h).
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

// Field-level errors so the form can mark each bad field.
export function validate(d: Partial<Draft>): Record<string, string> {
  const e: Record<string, string> = {}
  if (!d.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) e.date = 'Pick a date.'
  else if (d.date > today()) e.date = "Date can't be in the future."
  for (const k of ['location_id', 'formation_id', 'arm_id', 'category_id'] as const) if (!d[k]) e[k] = 'Choose one.'
  if (!d.input?.trim()) e.input = 'Describe the input.'
  if (d.strength != null && (!Number.isInteger(d.strength) || d.strength < 0)) e.strength = 'Whole number, 0 or more.'
  return e
}
