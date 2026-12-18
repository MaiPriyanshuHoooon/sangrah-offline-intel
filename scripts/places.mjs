// Builds the offline place index for map search from the map pack's "places" layer.
// node scripts/places.mjs maps/india.pmtiles resources/map/places.json [zoom] [kinds]
import { PMTiles } from 'pmtiles'
import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { openSync, readSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const [file, out, z = '12', kinds = 'city,town,village,hamlet,suburb,neighbourhood'] = process.argv.slice(2)
const fd = openSync(file, 'r')
const src = {
  getKey: () => file,
  getBytes: async (offset, length) => { const b = Buffer.alloc(length); readSync(fd, b, 0, length, offset); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + length) } }
}
const p = new PMTiles(src), h = await p.getHeader(), Z = +z, want = new Set(kinds.split(','))
const lon2x = (lon) => Math.floor(((lon + 180) / 360) * 2 ** Z)
const lat2y = (lat) => Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** Z)
const seen = new Map()
for (let x = lon2x(h.minLon); x <= lon2x(h.maxLon); x++) for (let y = lat2y(h.maxLat); y <= lat2y(h.minLat); y++) {
  const t = await p.getZxy(Z, x, y); if (!t) continue
  let buf = Buffer.from(t.data); if (buf[0] === 0x1f) buf = gunzipSync(buf)
  const layer = new VectorTile(new PbfReader(buf)).layers.places; if (!layer) continue
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i), pr = f.properties, kind = pr.kind_detail || pr.kind
    if (!want.has(kind) || !pr.name) continue
    const [lon, lat] = f.toGeoJSON(x, y, Z).geometry.coordinates
    const name = pr['name:en'] || pr.name, key = `${name}|${lat.toFixed(2)}|${lon.toFixed(2)}`
    if (!seen.has(key)) seen.set(key, [name, +lat.toFixed(5), +lon.toFixed(5), kind, pr.script ?? ''])
  }
}
const rows = [...seen.values()]
writeFileSync(out, JSON.stringify(rows))
const by = {}; for (const r of rows) by[r[3]] = (by[r[3]] ?? 0) + 1
console.log(rows.length, by)
