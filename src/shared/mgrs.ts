// WGS-84 lat/lon → MGRS grid ref (e.g. "43S FT 1234 5678"), offline. digits per axis: 4 = 10 m, 5 = 1 m.
// ponytail: ignores the Norway/Svalbard zone exceptions and the poles; fine for India.
export function mgrs(lat: number, lon: number, digits = 4): string {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2)
  const zone = Math.floor((lon + 180) / 6) + 1, lon0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180
  const p = lat * Math.PI / 180, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p)
  const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = c * (lon * Math.PI / 180 - lon0)
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p))
  const x = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000
  let y = k0 * (M + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720))
  if (lat < 0) y += 1e7
  const band = 'CDEFGHJKLMNPQRSTUVWXX'[Math.floor((lat + 80) / 8)]
  const set = zone % 3, col = ['STUVWXYZ', 'ABCDEFGH', 'JKLMNPQR'][set][Math.floor(x / 1e5) - 1]
  const row = 'ABCDEFGHJKLMNPQRSTUV'[(Math.floor(y / 1e5) + (zone % 2 ? 0 : 5)) % 20]
  const cut = (v: number) => String(Math.floor((v % 1e5) / 10 ** (5 - digits))).padStart(digits, '0')
  return `${zone}${band} ${col}${row} ${cut(x)} ${cut(y)}`
}
