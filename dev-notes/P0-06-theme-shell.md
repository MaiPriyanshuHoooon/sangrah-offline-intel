# P0-06 — App shell + Case File theme + dark toggle

## Algorithm
1. All colours are CSS variables in theme.css; `data-theme` on <html> picks paper or dark.
2. Toggle: save the click point to --x/--y, then `document.startViewTransition(flip)`; CSS animates a clip-path circle growing from the click.
3. Reduced motion → no animation, the theme just switches.

## Files changed
| File | Change |
|---|---|
| `src/renderer/theme.css` | tokens + reveal |
| `src/renderer/App.tsx` | Shell, toggleTheme |

## Key function
```ts
function toggleTheme(e: MouseEvent) {
  const root = document.documentElement
  const flip = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'paper' : 'dark'; localStorage.theme = root.dataset.theme }
  root.style.setProperty('--x', `${e.clientX}px`)
  root.style.setProperty('--y', `${e.clientY}px`)
  document.startViewTransition ? document.startViewTransition(flip) : flip()
}
```
`src/renderer/App.tsx:33`

## How to debug
- No reveal animation → `document.startViewTransition` is missing (old Chromium); it falls back to an instant switch.
- Dark = graphite (neutral greys, silver accent). Theme and lock are icon buttons; sun/moon swap with blur + rotate.
- Dev only: accessibility on + no background throttling, so UI automation can see and repaint the window.
- Theme icon is one SVG (core circle + mask cut + rays). CSS on [data-theme] morphs sun ↔ moon: rays spin and scale out, the cut circle slides in to carve the crescent. Lock shackle lifts on hover, snaps on press.
