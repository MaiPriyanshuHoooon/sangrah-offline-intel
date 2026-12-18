import { CITIES } from './cities.ts'

// Sample master lists for the demo. Div/Bde numbers are sample values.
type Node = [string, Node[]?]

const FORMATIONS: Node[] = [
  ['Northern Command', [
    ['XIV Corps', [['3 Div', [['102 Bde'], ['114 Bde']]], ['8 Div', [['121 Bde'], ['192 Bde']]]]],
    ['XV Corps', [['19 Div', [['161 Bde'], ['268 Bde']]], ['28 Div', [['5 Bde'], ['104 Bde']]]]],
    ['XVI Corps', [['10 Div', [['16 Bde'], ['52 Bde']]], ['25 Div', [['93 Bde'], ['120 Bde']]]]]
  ]],
  ['Western Command', [
    ['II Corps', [['22 Div', [['31 Bde'], ['44 Bde']]]]],
    ['IX Corps', [['26 Div', [['36 Bde'], ['168 Bde']]]]],
    ['XI Corps', [['7 Div', [['48 Bde'], ['65 Bde']]], ['21 Div', [['73 Bde'], ['89 Bde']]]]]
  ]],
  ['Central Command', [['Uttar Bharat Area', [['6 Div', [['9 Bde'], ['99 Bde']]]]]]]
]

const ARMS = ['Infantry', 'Armoured Corps', 'Mechanised Infantry', 'Regiment of Artillery', 'Corps of Engineers', 'Corps of Signals',
  'Army Air Defence', 'Army Aviation', 'Special Forces', 'Army Service Corps', 'Army Ordnance Corps', 'EME', 'Army Medical Corps', 'Intelligence Corps']

const CATEGORIES = ['HUMINT', 'SIGINT', 'IMINT', 'OSINT', 'ELINT', 'TECHINT', 'OBS / Patrol report']

const APPOINTMENTS = ['GOC-in-C', 'GOC (Corps)', 'GOC (Div)', 'Bde Cdr', 'CO', '2IC', 'Coy Cdr', 'Pl Cdr', 'Sect Cdr',
  'Adjt', 'QM', 'IO', 'Sub Maj', 'JCO', 'Battery Cdr', 'OP Officer']

// name, lat, lon (approximate)
const LOCATIONS: [string, number, number][] = [
  ['Leh', 34.164, 77.585], ['Kargil', 34.557, 76.126], ['Drass', 34.430, 75.760], ['Siachen Base Camp', 35.220, 77.140],
  ['Nyoma', 33.205, 78.650], ['Chushul', 33.580, 78.660], ['Srinagar', 34.084, 74.797], ['Baramulla', 34.198, 74.364],
  ['Kupwara', 34.531, 74.255], ['Uri', 34.085, 74.043], ['Gurez', 34.633, 74.840], ['Poonch', 33.773, 74.093],
  ['Rajouri', 33.378, 74.312], ['Akhnoor', 32.866, 74.737], ['Jammu', 32.726, 74.857], ['Kathua', 32.370, 75.520],
  ['Pathankot', 32.264, 75.643], ['Gurdaspur', 32.040, 75.400], ['Amritsar', 31.634, 74.872], ['Ferozepur', 30.925, 74.613],
  ['Fazilka', 30.403, 74.028], ['Bathinda', 30.211, 74.945], ['Ambala', 30.378, 76.776], ['Shimla', 31.104, 77.173],
  ['Kaza', 32.226, 78.072], ['Dehradun', 30.316, 78.032], ['Joshimath', 30.555, 79.565], ['Harsil', 31.039, 78.744],
  ['Pithoragarh', 29.583, 80.218], ['Dharchula', 29.847, 80.537]
]

const q = (s: string) => `'${s.replace(/'/g, "''")}'`

export function seedSql(): string {
  const out: string[] = []
  let id = 0
  const walk = (nodes: Node[], parent: number | null) => {
    for (const [name, kids] of nodes) {
      const me = ++id
      out.push(`INSERT INTO formation (id, name, parent_id) VALUES (${me}, ${q(name)}, ${parent ?? 'NULL'});`)
      if (kids) walk(kids, me)
    }
  }
  walk(FORMATIONS, null)
  for (const a of ARMS) out.push(`INSERT INTO arm (name) VALUES (${q(a)});`)
  for (const c of CATEGORIES) out.push(`INSERT INTO category (name) VALUES (${q(c)});`)
  for (const a of APPOINTMENTS) out.push(`INSERT INTO appointment (name) VALUES (${q(a)});`)
  for (const [n, lat, lon] of LOCATIONS) out.push(`INSERT INTO location (name, lat, lon) VALUES (${q(n)}, ${lat}, ${lon});`)
  return out.join('\n')
}

// Added with the all-India map pack: the other commands and places across India.
const INDIA_FORMATIONS: Node[] = [
  ['Eastern Command', [
    ['III Corps', [['57 Div', [['301 Bde'], ['302 Bde']]]]],
    ['IV Corps', [['5 Div', [['303 Bde'], ['304 Bde']]]]],
    ['XXXIII Corps', [['17 Div', [['305 Bde'], ['306 Bde']]], ['27 Div', [['307 Bde']]]]]
  ]],
  ['South Western Command', [['X Corps', [['18 Div', [['308 Bde'], ['309 Bde']]]]], ['I Corps', [['4 Div', [['310 Bde']]]]]]],
  ['Southern Command', [['XII Corps', [['11 Div', [['311 Bde'], ['312 Bde']]]]], ['XXI Corps', [['36 Div', [['313 Bde']]]]], ['Dakshin Bharat Area']]]
]

const INDIA_LOCATIONS: [string, number, number][] = [
  ['Delhi', 28.613, 77.209], ['Bahadurgarh', 28.692, 76.924], ['Jaipur', 26.912, 75.787], ['Bikaner', 28.022, 73.312],
  ['Sri Ganganagar', 29.904, 73.877], ['Jodhpur', 26.239, 73.024], ['Jaisalmer', 26.915, 70.908], ['Barmer', 25.746, 71.392],
  ['Bhuj', 23.253, 69.670], ['Ahmedabad', 23.023, 72.571], ['Bhopal', 23.260, 77.413], ['Jhansi', 25.448, 78.569],
  ['Lucknow', 26.847, 80.946], ['Mumbai', 19.076, 72.878], ['Pune', 18.520, 73.857], ['Secunderabad', 17.440, 78.499],
  ['Bengaluru', 12.972, 77.594], ['Chennai', 13.083, 80.271], ['Kochi', 9.931, 76.267], ['Kolkata', 22.573, 88.364],
  ['Siliguri', 26.727, 88.395], ['Gangtok', 27.339, 88.607], ['Nathu La', 27.386, 88.831], ['Tawang', 27.586, 91.859],
  ['Bomdila', 27.264, 92.424], ['Tezpur', 26.633, 92.800], ['Guwahati', 26.144, 91.736], ['Shillong', 25.578, 91.893],
  ['Dimapur', 25.906, 93.727], ['Imphal', 24.817, 93.937], ['Agartala', 23.831, 91.287], ['Walong', 28.130, 97.000],
  ['Port Blair', 11.623, 92.726]
]

// Parents are found by name, so every name here is new to the tree.
export function indiaSql(): string {
  const out: string[] = []
  const walk = (nodes: Node[], parent: string | null) => {
    for (const [name, kids] of nodes) {
      out.push(`INSERT INTO formation (name, parent_id) VALUES (${q(name)}, ${parent ? `(SELECT id FROM formation WHERE name = ${q(parent)})` : 'NULL'});`)
      if (kids) walk(kids, name)
    }
  }
  walk(INDIA_FORMATIONS, null)
  for (const [n, lat, lon] of INDIA_LOCATIONS) out.push(`INSERT OR IGNORE INTO location (name, lat, lon) VALUES (${q(n)}, ${lat}, ${lon});`)
  return out.join('\n')
}

// Every Indian city on the map pack, for the location list (names already there are kept as they are).
export const citiesSql = () => CITIES.map(([n, lat, lon]) => `INSERT OR IGNORE INTO location (name, lat, lon) VALUES (${q(n)}, ${lat}, ${lon});`).join('\n')
