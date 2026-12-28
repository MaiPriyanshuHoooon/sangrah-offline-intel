import type { Filter } from './entries'
import type { EntityKind } from './shared'

// Kept apart from insight.ts, which needs the database and can't be loaded in the window.
export type PKind = EntityKind | 'location' | 'station'
export const KINDS: [PKind, string][] = [['person', 'Person'], ['gang', 'Gang'], ['location', 'Place'], ['phone', 'Phone'], ['vehicle', 'Vehicle'], ['account', 'Account'], ['idno', 'ID number'], ['station', 'Station']]
export const profileFilter = (kind: PKind, id: number): Filter => (kind === 'location' ? { location_id: id } : kind === 'station' ? { station_id: id } : { entity_id: id })
