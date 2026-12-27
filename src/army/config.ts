import type { EditionConfig } from '../shared/edition.ts'

const config: EditionConfig = {
  id: 'army', name: 'SANGRAH', sub: 'Input register', tagline: 'Input Management & Analysis',
  searchHint: 'Search entries, S No, places…', heatKm: 25, fitEntries: false, demoWhenEmpty: false,
  tree: { kind: 'formation', levels: ['Command', 'Corps', 'Division', 'Brigade', 'Unit'], add: 'Add command' },
  lists: [
    ['formation', 'Formations', 'formations', 'layers'], ['location', 'Locations', 'locations', 'pin'], ['arm', 'Regt / Arms', 'arms', 'shield'],
    ['category', 'Categories', 'categories', 'tag'], ['appointment', 'Appointments', 'appointments', 'user']
  ]
}
export default config
