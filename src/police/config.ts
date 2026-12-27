import type { EditionConfig } from '../shared/edition.ts'

const config: EditionConfig = {
  id: 'police', name: 'SANGRAH Police Edition', sub: 'Police Edition', tagline: 'Police Edition', userData: 'SANGRAH Police Edition',
  searchHint: 'Search person, phone, vehicle, place…', heatKm: 0.4, fitEntries: true, demoWhenEmpty: true,
  tree: { kind: 'station', levels: ['District', 'Police station'], add: 'Add district' },
  lists: [
    ['station', 'Police stations', 'stations', 'shield'], ['location', 'Locations', 'locations', 'pin'], ['gang', 'Gangs and groups', 'gangs', 'user'],
    ['category', 'Categories', 'categories', 'tag'], ['mo', 'Modus operandi', 'mos', 'details'], ['source', 'Source types', 'sources', 'eye'], ['team', 'Teams (assigned to)', 'teams', 'folder']
  ]
}
export default config
