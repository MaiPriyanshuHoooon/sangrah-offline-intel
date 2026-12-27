# P8-12 — Full text on hover

**What:** Any text cut short with … shows in full when pointed at, in both editions.

## Algorithm
1. One listener on the window looks at the element under the pointer and three parents.
2. Cut = the content is wider (or taller, for clamped text) than its box.
3. `data-tip` gives an element its own text, as on the graph's bars.

## Files changed
| File | Change |
|---|---|
| `src/renderer/ui.tsx` | `Tips` |
| `src/renderer/App.tsx` | mounted once |

## Key function
```ts
export function Tips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; up: boolean; end: boolean }>()
  useEffect(() => {
    let t = 0, on: Element | null = null
    const hide = () => { clearTimeout(t); on = null; setTip(undefined) }
    const cut = (el: HTMLElement) => {
      if (el instanceof HTMLInputElement) return el.type === 'text' || el.type === 'search' ? el.scrollWidth > el.clientWidth + 1 : false
      const c = getComputedStyle(el); if (c.overflowX === 'visible') return false
      return (c.textOverflow === 'ellipsis' || c.whiteSpace === 'nowrap') ? el.scrollWidth > el.clientWidth + 1 : c.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 1
    }
    const over = (e: PointerEvent) => {
      let el = e.target instanceof HTMLElement ? e.target : null, text = ''
      for (let i = 0; el && i < 4; i++, el = el.parentElement) {
        if (el.dataset.tip) { text = el.dataset.tip; break }
        if (cut(el)) { text = el instanceof HTMLInputElement ? el.value : el.innerText; break }
      }
      if (el && el === on) return
      hide(); if (!el || !text.trim()) return
      on = el; const at = el, x = e.clientX
      t = window.setTimeout(() => {
        const r = at.getBoundingClientRect(), own = !!at.dataset.tip, up = own ? r.top > 80 : innerHeight - r.bottom < 120, end = own && x > innerWidth / 2 // grows away from the nearer edge
        setTip({ text: text.trim().slice(0, 600), x: end ? Math.max(8, innerWidth - x - 40) : Math.max(8, own ? x - 40 : Math.min(innerWidth - 372, r.left)), y: up ? innerHeight - r.top + 6 : r.bottom + 6, up, end })
      }, at.dataset.tip ? 60 : 250)
    }
    addEventListener('pointerover', over); addEventListener('scroll', hide, true); addEventListener('pointerdown', hide); addEventListener('keydown', hide); document.documentElement.addEventListener('pointerleave', hide)
    return () => { hide(); removeEventListener('pointerover', over); removeEventListener('scroll', hide, true); removeEventListener('pointerdown', hide); removeEventListener('keydown', hide); document.documentElement.removeEventListener('pointerleave', hide) }
  }, [])
  return tip ? createPortal(<div className="tip" role="tooltip" style={{ [tip.end ? 'right' : 'left']: tip.x, [tip.up ? 'bottom' : 'top']: tip.y }}>{tip.text}</div>, document.body) : null
}
```
`src/renderer/ui.tsx:270`

## How to debug
- No label: log `cut(el)`; an element with visible overflow never counts as cut.
- the check that covers it: by hand: narrow the window and point at a place name
