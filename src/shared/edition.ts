// What differs between the editions as plain data; each edition's config.ts fills this in. Used by main and renderer.
export type EditionConfig = {
  id: 'army' | 'police'
  name: string // window title, dialogs, file names
  sub: string // under the name in the sidebar
  tagline: string // on the lock screen
  userData?: string // own data folder; unset = Electron's default for the app name
  searchHint: string
  heatKm: number // size of the heat halo round a place on the map
  town: boolean // entries sit within a town, not across the country: closer zoom, near places share a ring
  demoWhenEmpty: boolean // sample data can be loaded into an empty register, also in the installed app
  tree: { kind: string; levels: string[]; add: string } // the one master list that is a tree
  lists: [kind: string, label: string, key: string, icon: string][]
}
