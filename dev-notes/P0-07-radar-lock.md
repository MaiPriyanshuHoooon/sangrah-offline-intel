# P0-07 — Radar lock screen

**What:** the lock screen backdrop is a radar sweep; contacts fade after the beam passes, each key press sends a ping ring, the mouse reads bearing and range.

## Algorithm
1. One canvas, one `requestAnimationFrame` loop; colours read from CSS variables each frame so the theme switch applies.
2. Sweep angle = time × 0.9 rad/s; a conic gradient draws the beam.
3. Blip alpha = 0.8 − (angle since the beam passed) / 4.
4. Pings: timestamps of keydowns; ring radius grows over 1.6 s.
5. Reduced motion: one still frame.
6. Compass ring: `AbsoluteOrientationSensor` (Windows sensor fusion) gives a quaternion; rotate the screen's back (−z) into the world frame, heading = atan2(east, north). Lying flat → use the top edge (+y). The ring turns by −heading, smoothed along the shortest arc.
7. No sensor (Macs, most laptops) → ring stays north-up and the HUD says so.

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/LockRadar.tsx` | new |
| `src/renderer/App.tsx` | lock screen uses it instead of the folios |

## Key function
```ts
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
      g.globalAlpha = 1
      if (hud.current) hud.current.textContent = mx < 0 ? 'SURV RADAR · SECTOR CLEAR'
        : `BRG ${String(Math.round(((Math.atan2(mx - cx, cy - my) * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0')}° · RNG ${((Math.hypot(mx - cx, my - cy) / R) * 20).toFixed(1)} km`
      if (!still) raf = requestAnimationFrame(draw)
    }
```
`src/renderer/views/LockRadar.tsx`

## How to debug
- Heading stuck at "NO COMPASS SENSOR": `'AbsoluteOrientationSensor' in window` and Windows Settings → Privacy → Location/sensors.
- `IndexSizeError` from `arc`: a negative radius; pings stamped after the frame time are skipped.
