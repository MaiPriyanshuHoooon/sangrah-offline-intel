// Writes build/icon.svg (flat), build/logo-3d.svg and build/icon.ico. Run: npx electron scripts/make-icons.cjs
const { app, BrowserWindow } = require('electron')
const fs = require('fs'), path = require('path')
const OUT = path.join(__dirname, '..', 'build')
const P = Math.PI * 2, f = (n) => n.toFixed(2)
const ann = (R, r) => `M${100 - R},100a${R},${R} 0 1,0 ${2 * R},0a${R},${R} 0 1,0 ${-2 * R},0ZM${100 - r},100a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`
function chakra(c) {
  let t = '', s = ''
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * P - P / 4, b = ((i + 1) / 36) * P - P / 4, m = (a + b) / 2
    t += `M${f(100 + 65 * Math.cos(a))},${f(100 + 65 * Math.sin(a))}L${f(100 + 80 * Math.cos(m))},${f(100 + 80 * Math.sin(m))}L${f(100 + 65 * Math.cos(b))},${f(100 + 65 * Math.sin(b))}Z`
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * P + P / 16; s += `M${f(100 + 24 * Math.cos(a))},${f(100 + 24 * Math.sin(a))}L${f(100 + 52 * Math.cos(a))},${f(100 + 52 * Math.sin(a))}` }
  return `<path d="${t}" fill="${c}"/><path d="${ann(66.5, 58)}" fill="${c}" fill-rule="evenodd"/><path d="${ann(54.3, 51.7)}" fill="${c}" fill-rule="evenodd"/><path d="${s}" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/><path d="${ann(15, 6)}" fill="${c}" fill-rule="evenodd"/>`
}
const BAND = 'M6 82H194L186 100L194 118H6L14 100Z'
const TXT = (fill, dy = 0, op = 1) => `<text x="100" y="${113.5 + dy}" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="800" font-size="35" textLength="176" lengthAdjust="spacingAndGlyphs" fill="${fill}" opacity="${op}">SANGRAH</text>`
const CUT = '<mask id="cut"><rect width="200" height="200" fill="#fff"/><rect y="77" width="200" height="46" fill="#000"/></mask>'
const art = (c) => `<g mask="url(#cut)">${chakra(c)}</g><path d="${BAND}" fill="${c}"/>`
const svg = (defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs>${CUT}${defs}</defs>${body}</svg>\n`

const flat = svg('', `<rect width="200" height="200" rx="36" fill="#2b2f22"/>${art('#c9b77a')}${TXT('#2b2f22')}`)
const metal = svg(
  `<linearGradient id="br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e7b0"/><stop offset=".45" stop-color="#d3bd78"/><stop offset=".75" stop-color="#a88f4c"/><stop offset="1" stop-color="#7a6532"/></linearGradient>` +
  `<linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e3a8"/><stop offset=".5" stop-color="#cdb46c"/><stop offset="1" stop-color="#957c3c"/></linearGradient>` +
  `<radialGradient id="bg" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#454b37"/><stop offset=".6" stop-color="#2b2f22"/><stop offset="1" stop-color="#181b12"/></radialGradient>` +
  `<linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d7458"/><stop offset=".5" stop-color="#2b2f22"/><stop offset="1" stop-color="#0d0f09"/></linearGradient>` +
  `<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>`,
  `<rect x="1" y="1" width="198" height="198" rx="38" fill="url(#rim)"/><rect x="4" y="4" width="192" height="192" rx="35" fill="url(#bg)"/>` +
  `<g transform="translate(1.5 3.5)" filter="url(#sh)" opacity=".75">${art('#050603')}</g>` + // cast shadow
  `<g transform="translate(.9 1.3)">${art('#4f4220')}</g><g transform="translate(-.7 -.8)">${art('#fff8dc')}</g>` + // bevel edges
  `<g mask="url(#cut)">${chakra('url(#br)')}</g><path d="${BAND}" fill="url(#bd)"/>` +
  `<path d="M8 84H192" stroke="#fffbe6" stroke-width=".8" opacity=".8"/><path d="M8 116H192" stroke="#5a4a22" stroke-width=".8" opacity=".7"/>` +
  TXT('#fff3c8', 0.9, 0.55) + TXT('#262a1c'))

// ICO = 6-byte header, 16-byte entry per image, then the PNGs.
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length)
  head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4)
  let off = head.length
  pngs.forEach(([sz, buf], i) => {
    const e = 6 + 16 * i
    head[e] = sz >= 256 ? 0 : sz; head[e + 1] = sz >= 256 ? 0 : sz
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6)
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12)
    off += buf.length
  })
  return Buffer.concat([head, ...pngs.map((p) => p[1])])
}

app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, 'icon.svg'), flat)
  fs.writeFileSync(path.join(OUT, 'logo-3d.svg'), metal)
  const w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
  await w.loadURL('data:text/html,<body style="margin:0">')
  const png = (src, sz) => w.webContents.executeJavaScript(`new Promise((ok) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = c.height = ${sz}; c.getContext('2d').drawImage(i, 0, 0, ${sz}, ${sz}); ok(c.toDataURL('image/png').split(',')[1]) }; i.src = 'data:image/svg+xml;base64,${Buffer.from(src).toString('base64')}' })`).then((b) => Buffer.from(b, 'base64'))
  // Small sizes use the flat mark, large ones the 3D badge.
  const sizes = [[16, flat], [24, flat], [32, flat], [48, flat], [64, metal], [128, metal], [256, metal]]
  const pngs = []
  for (const [sz, src] of sizes) pngs.push([sz, await png(src, sz)])
  fs.writeFileSync(path.join(OUT, 'icon.ico'), ico(pngs))
  fs.writeFileSync(path.join(OUT, 'icon.png'), await png(metal, 512))
  app.quit()
})
