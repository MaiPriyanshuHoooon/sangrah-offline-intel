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
// SANGRAH in Arial Bold, as outlines so no font is needed
const WORD = 'M12.00 104.35L12.00 104.35L17.01 103.87Q17.46 106.35 18.84 107.51Q20.22 108.67 22.57 108.67L22.57 108.67Q25.06 108.67 26.32 107.64Q27.58 106.60 27.58 105.22L27.58 105.22Q27.58 104.33 27.05 103.71Q26.52 103.08 25.20 102.62L25.20 102.62Q24.29 102.31 21.08 101.53L21.08 101.53Q16.94 100.52 15.27 99.05L15.27 99.05Q12.92 96.98 12.92 94.01L12.92 94.01Q12.92 92.09 14.03 90.43Q15.13 88.76 17.21 87.89Q19.28 87.02 22.22 87.02L22.22 87.02Q27.02 87.02 29.45 89.09Q31.87 91.15 31.99 94.61L31.99 94.61L26.85 94.83Q26.52 92.90 25.43 92.05Q24.34 91.21 22.17 91.21L22.17 91.21Q19.93 91.21 18.66 92.11L18.66 92.11Q17.84 92.69 17.84 93.67L17.84 93.67Q17.84 94.56 18.61 95.19L18.61 95.19Q19.58 95.99 23.34 96.86Q27.09 97.73 28.89 98.67Q30.69 99.60 31.71 101.21Q32.72 102.83 32.72 105.20L32.72 105.20Q32.72 107.36 31.51 109.24Q30.29 111.12 28.06 112.03Q25.84 112.94 22.52 112.94L22.52 112.94Q17.69 112.94 15.09 110.75Q12.50 108.55 12.00 104.35ZM49.83 87.45L60.04 112.50L54.44 112.50L52.21 106.81L42.03 106.81L39.92 112.50L34.46 112.50L44.39 87.45L49.83 87.45ZM43.61 102.59L50.56 102.59L47.05 93.29L43.61 102.59ZM67.60 112.50L62.82 112.50L62.82 87.45L67.83 87.45L78.26 104.18L78.26 87.45L83.04 87.45L83.04 112.50L77.88 112.50L67.60 96.16L67.60 112.50ZM106.23 103.29L100.34 103.29L100.34 99.07L111.43 99.07L111.43 109.05Q109.81 110.59 106.75 111.76Q103.68 112.93 100.53 112.93L100.53 112.93Q96.53 112.93 93.56 111.28Q90.59 109.63 89.09 106.56Q87.59 103.49 87.59 99.89L87.59 99.89Q87.59 95.97 89.26 92.93Q90.93 89.89 94.15 88.27L94.15 88.27Q96.60 87.02 100.25 87.02L100.25 87.02Q105.00 87.02 107.67 88.98Q110.34 90.93 111.10 94.38L111.10 94.38L105.99 95.32Q105.45 93.48 103.96 92.41Q102.48 91.34 100.25 91.34L100.25 91.34Q96.88 91.34 94.89 93.44Q92.90 95.55 92.90 99.68L92.90 99.68Q92.90 104.14 94.91 106.37Q96.93 108.60 100.20 108.60L100.20 108.60Q101.82 108.60 103.44 107.98Q105.07 107.36 106.23 106.47L106.23 106.47L106.23 103.29ZM121.34 112.50L116.20 112.50L116.20 87.45L127.03 87.45Q131.11 87.45 132.96 88.12Q134.82 88.80 135.93 90.52Q137.04 92.25 137.04 94.47L137.04 94.47Q137.04 97.29 135.35 99.13Q133.67 100.96 130.31 101.44L130.31 101.44Q131.98 102.40 133.07 103.54Q134.16 104.69 136.00 107.61L136.00 107.61L139.11 112.50L132.96 112.50L129.23 107.05Q127.25 104.13 126.52 103.37Q125.79 102.60 124.98 102.32Q124.16 102.04 122.38 102.04L122.38 102.04L121.34 102.04L121.34 112.50ZM121.34 91.68L121.34 98.04L125.15 98.04Q128.85 98.04 129.77 97.73Q130.70 97.43 131.22 96.67Q131.74 95.92 131.74 94.79L131.74 94.79Q131.74 93.53 131.05 92.75Q130.36 91.98 129.11 91.77L129.11 91.77Q128.49 91.68 125.36 91.68L125.36 91.68L121.34 91.68ZM154.67 87.45L164.88 112.50L159.28 112.50L157.05 106.81L146.86 106.81L144.76 112.50L139.30 112.50L149.23 87.45L154.67 87.45ZM148.45 102.59L155.40 102.59L151.89 93.29L148.45 102.59ZM172.77 112.50L167.62 112.50L167.62 87.45L172.77 87.45L172.77 97.31L182.85 97.31L182.85 87.45L188.00 87.45L188.00 112.50L182.85 112.50L182.85 101.55L172.77 101.55L172.77 112.50Z'
const TXT = (fill, dy = 0, op = 1) => `<path d="${WORD}" fill="${fill}" opacity="${op}" transform="translate(0 ${dy})"/>`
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
