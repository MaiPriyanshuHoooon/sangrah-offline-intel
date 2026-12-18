import { app, net, protocol } from 'electron'
import { existsSync, openSync, readSync, closeSync, statSync, readdirSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

// Map pack (replaceable .pmtiles) lives outside the app; fonts and sprites ship inside it.
export const mapsDir = () => (app.isPackaged ? join(process.env.PROGRAMDATA ?? app.getPath('userData'), 'SANGRAH', 'maps') : join(app.getAppPath(), 'maps'))
const assetsDir = () => (app.isPackaged ? join(process.resourcesPath, 'map') : join(app.getAppPath(), 'resources', 'map'))

// context.pmtiles is a small low-zoom pack of the wider region, drawn under the main pack so the overview has no blank edges.
export const CONTEXT = 'context.pmtiles'
export const packName = () => (existsSync(mapsDir()) ? readdirSync(mapsDir()).find((f) => f.endsWith('.pmtiles') && f !== CONTEXT) ?? null : null)
export const hasContext = () => existsSync(join(mapsDir(), CONTEXT))

// The dev renderer runs on localhost, so map:// answers need CORS (Range makes fetch send a preflight).
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Range, If-Match', 'Access-Control-Expose-Headers': 'Content-Range, Content-Length, ETag' }

// Before app ready: map:// must allow fetch (pmtiles reads byte ranges with it).
export const registerMapScheme = () =>
  protocol.registerSchemesAsPrivileged([{ scheme: 'map', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

// Resolves inside root only, so ../ can't reach other files.
const inside = (root: string, rel: string) => { const p = resolve(root, decodeURIComponent(rel)); return p.startsWith(root + sep) ? p : null }

// Answers Range requests from the file itself, so a multi-GB pack is never read whole.
function range(file: string, header: string | null) {
  const size = statSync(file).size
  const m = /bytes=(\d+)-(\d*)/.exec(header ?? '')
  const a = m ? +m[1] : 0, b = m && m[2] ? Math.min(+m[2], size - 1) : size - 1
  const buf = Buffer.alloc(Math.max(0, b - a + 1)), fd = openSync(file, 'r')
  try { readSync(fd, buf, 0, buf.length, a) } finally { closeSync(fd) }
  return new Response(buf, { status: m ? 206 : 200, headers: { ...CORS, 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': String(buf.length), ...(m ? { 'Content-Range': `bytes ${a}-${b}/${size}` } : {}) } })
}

export function handleMap() {
  protocol.handle('map', (req) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    const u = new URL(req.url), rel = u.pathname.slice(1)
    const file = u.host === 'pack' ? inside(mapsDir(), rel) : u.host === 'assets' ? inside(assetsDir(), rel) : null
    if (!file || !existsSync(file)) return new Response('Not found', { status: 404 })
    if (u.host === 'pack') return range(file, req.headers.get('Range'))
    return net.fetch(pathToFileURL(file).toString()).then((r) => new Response(r.body, { status: r.status, headers: { ...CORS, 'Content-Type': r.headers.get('Content-Type') ?? 'application/octet-stream' } }))
  })
}
