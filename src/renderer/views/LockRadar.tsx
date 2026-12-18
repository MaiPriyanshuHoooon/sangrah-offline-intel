import { useEffect, useRef } from 'react'

// Lock screen backdrop: a quiet radar sweep with fading contacts. Each key pings; the mouse reads bearing and range.
export default function LockRadar() {
  const cv = useRef<HTMLCanvasElement>(null), hud = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const c = cv.current!, g = c.getContext('2d')!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    // Theme colours are read once and again only when the theme changes, not every frame.
    let ink = '', acc = ''
    const colours = () => { const s = getComputedStyle(document.documentElement); ink = s.getPropertyValue('--ink-3').trim(); acc = s.getPropertyValue('--accent').trim() }
    colours()
    const mo = new MutationObserver(colours); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] })
    const blips = Array.from({ length: 16 }, () => ({ a: Math.random() * 6.283, r: 0.15 + Math.random() * 0.8 }))
    const pings: number[] = []
    let mx = -1, my = -1, raf = 0, last = ''
    const key = () => { pings.push(performance.now()); if (pings.length > 6) pings.shift() }
    const move = (e: PointerEvent) => { const r = c.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top }
    document.addEventListener('keydown', key); document.addEventListener('pointermove', move)
    const draw = () => {
      const now = performance.now(), w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio)
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) }
      g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
      const cx = w / 2, cy = h / 2, R = Math.hypot(w, h) * 0.42, a = still ? 0.8 : ((now / 1000) * 0.9) % 6.283
      g.strokeStyle = ink; g.globalAlpha = 0.16
      g.beginPath()
      for (let i = 1; i <= 6; i++) { g.moveTo(cx + (R * i) / 6, cy); g.arc(cx, cy, (R * i) / 6, 0, 6.283) }
      g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke()
      const sweep = g.createConicGradient(a - 0.7, cx, cy); sweep.addColorStop(0, 'transparent'); sweep.addColorStop(0.11, acc); sweep.addColorStop(0.112, 'transparent')
      g.fillStyle = sweep; g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.fill()
      g.fillStyle = acc
      for (const b of blips) { const since = (((a - b.a) % 6.283) + 6.283) % 6.283, al = 0.8 - since / 4; if (al <= 0) continue; g.globalAlpha = al; g.beginPath(); g.arc(cx + Math.cos(b.a) * b.r * R, cy + Math.sin(b.a) * b.r * R, 2.5, 0, 6.283); g.fill() }
      g.strokeStyle = acc
      for (const t of pings) { const k = Math.max(0, (now - t) / 1600); if (k > 1) continue; g.globalAlpha = (1 - k) * 0.6; g.beginPath(); g.arc(cx, cy, k * R, 0, 6.283); g.stroke() }
      g.globalAlpha = 1
      const txt = mx < 0 ? 'SURV RADAR · SECTOR CLEAR'
        : `BRG ${String(Math.round(((Math.atan2(mx - cx, cy - my) * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0')}° · RNG ${((Math.hypot(mx - cx, my - cy) / R) * 20).toFixed(1)} km`
      if (txt !== last && hud.current) { hud.current.textContent = txt; last = txt } // DOM write only on change
    }
    // A throw in one frame must never stop the sweep, so the next frame is booked first.
    const loop = () => { if (!still) raf = requestAnimationFrame(loop); try { draw() } catch (e) { console.error(e) } }
    loop()
    const resize = () => still && draw(); addEventListener('resize', resize)
    return () => { cancelAnimationFrame(raf); mo.disconnect(); removeEventListener('resize', resize); document.removeEventListener('keydown', key); document.removeEventListener('pointermove', move) }
  }, [])
  return <><canvas ref={cv} className="lock-radar" /><div ref={hud} className="lock-hud num" /></>
}
