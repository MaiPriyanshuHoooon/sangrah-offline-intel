import { useEffect, useRef } from 'react'

// Lock screen backdrop: a quiet radar sweep with fading contacts. Each key pings; the mouse reads bearing and range.
// The compass ring turns to the device's real heading when it has a compass sensor (most laptops don't: then north-up).
const PTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const point = (d: number) => PTS[Math.round(d / 45) % 8]

// Heading of the way the screen faces, from the sensor quaternion (world frame: x east, y north, z up).
function heading([x, y, z, w]: number[]) {
  const rot = (v: number[]) => { // q * v * q^-1
    const [a, b, c] = v, ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c
    return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]
  }
  let v = rot([0, 0, -1]) // out of the back of the screen = where the user looks
  if (Math.abs(v[2]) > 0.8) v = rot([0, 1, 0]) // lying flat: use the top edge instead
  return ((Math.atan2(v[0], v[1]) * 180) / Math.PI + 360) % 360
}
export default function LockRadar() {
  const cv = useRef<HTMLCanvasElement>(null), hud = useRef<HTMLDivElement>(null), hdg = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const c = cv.current!, g = c.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim()
    const blips = Array.from({ length: 16 }, () => ({ a: Math.random() * 6.283, r: 0.15 + Math.random() * 0.8 }))
    const pings: number[] = []
    let mx = -1, my = -1, raf = 0, hd: number | null = null, shown = 0
    let sensor: { start(): void; stop(): void; quaternion?: number[] | null; addEventListener(t: string, f: () => void): void } | undefined
    try {
      const S = (window as unknown as { AbsoluteOrientationSensor?: new (o: object) => NonNullable<typeof sensor> }).AbsoluteOrientationSensor
      if (S) { sensor = new S({ frequency: 20, referenceFrame: 'device' }); sensor.addEventListener('reading', () => { if (sensor?.quaternion) hd = heading(sensor.quaternion) }); sensor.addEventListener('error', () => { hd = null }); sensor.start() }
    } catch { sensor = undefined }
    const key = () => { pings.push(performance.now()); if (pings.length > 6) pings.shift() }
    const move = (e: PointerEvent) => { const r = c.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top }
    document.addEventListener('keydown', key); document.addEventListener('pointermove', move)
    const draw = (now: number) => {
      const w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio
      if (c.width !== w * d || c.height !== h * d) { c.width = w * d; c.height = h * d }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
      const cx = w / 2, cy = h / 2, R = Math.hypot(w, h) * 0.42, a = still ? 0.8 : ((now / 1000) * 0.9) % 6.283
      const ink = css('--ink-3'), acc = css('--accent')
      g.strokeStyle = ink; g.globalAlpha = 0.16
      for (let i = 1; i <= 6; i++) { g.beginPath(); g.arc(cx, cy, (R * i) / 6, 0, 7); g.stroke() }
      g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke()
      const sweep = g.createConicGradient(a - 0.7, cx, cy); sweep.addColorStop(0, 'transparent'); sweep.addColorStop(0.11, acc); sweep.addColorStop(0.112, 'transparent')
      g.globalAlpha = 0.16; g.fillStyle = sweep; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill()
      g.fillStyle = acc
      for (const b of blips) { const since = (((a - b.a) % 6.283) + 6.283) % 6.283; g.globalAlpha = Math.max(0, 0.8 - since / 4); g.beginPath(); g.arc(cx + Math.cos(b.a) * b.r * R, cy + Math.sin(b.a) * b.r * R, 2.5, 0, 7); g.fill() }
      g.strokeStyle = acc
      for (const t of pings) { const k = (now - t) / 1600; if (k < 0 || k > 1) continue; g.globalAlpha = (1 - k) * 0.6; g.beginPath(); g.arc(cx, cy, k * R, 0, 7); g.stroke() }
      // Compass ring: the heading you face sits under the top mark
      if (hd != null) shown += ((((hd - shown) % 360) + 540) % 360 - 180) * 0.15
      const rc = Math.min(w, h) * 0.44, turn = (-(hd == null ? 0 : shown) * Math.PI) / 180
      g.globalAlpha = 0.5; g.strokeStyle = ink; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.beginPath(); g.arc(cx, cy, rc, 0, 7); g.stroke()
      for (let d = 0; d < 360; d += 5) {
        const t = turn + ((d - 90) * Math.PI) / 180, l = d % 45 === 0 ? 14 : d % 15 === 0 ? 8 : 4
        g.beginPath(); g.moveTo(cx + Math.cos(t) * rc, cy + Math.sin(t) * rc); g.lineTo(cx + Math.cos(t) * (rc - l), cy + Math.sin(t) * (rc - l)); g.stroke()
        if (d % 45 === 0) { g.font = `${d % 90 ? 600 : 700} ${d % 90 ? 11 : 14}px ui-monospace, monospace`; g.fillStyle = d === 0 ? acc : ink; g.fillText(PTS[d / 45], cx + Math.cos(t) * (rc - 28), cy + Math.sin(t) * (rc - 28)) }
      }
      g.globalAlpha = 0.9; g.fillStyle = acc; g.beginPath(); g.moveTo(cx, cy - rc + 2); g.lineTo(cx - 7, cy - rc - 10); g.lineTo(cx + 7, cy - rc - 10); g.fill()
      g.globalAlpha = 1
      if (hdg.current) hdg.current.textContent = hd == null ? 'NO COMPASS SENSOR · NORTH UP' : `HDG ${String(Math.round(hd) % 360).padStart(3, '0')}° ${point(hd)}`
      if (hud.current) hud.current.textContent = mx < 0 ? 'SURV RADAR · SECTOR CLEAR'
        : `BRG ${String(Math.round(((Math.atan2(mx - cx, cy - my) * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0')}° · RNG ${((Math.hypot(mx - cx, my - cy) / R) * 20).toFixed(1)} km`
      if (!still) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); sensor?.stop(); document.removeEventListener('keydown', key); document.removeEventListener('pointermove', move) }
  }, [])
  return <><canvas ref={cv} className="lock-radar" /><div ref={hud} className="lock-hud num" /><div ref={hdg} className="lock-hud lock-hdg num" /></>
}
