# P6-05 — Report builder: outline + live page

**What:** format and classification in a top bar with Excel/PDF; collapsible sections on the left; the A4 page on the right rebuilds as you type.

## Algorithm
1. All form state lives in one object `r`, saved to `localStorage.rep`.
2. Any change to `r`, scope, dates or picked ids starts a 250 ms timer; when it fires, `opts()` → `reportHtml` → `srcDoc`.
3. A stale result is dropped (`off` flag) so fast typing never shows an older page.
4. The page is drawn at 794 px and scaled with `transform` to fit the pane; height is read from the iframe after load.
5. SPOTREP/INTREP swap the letterhead section for the message header (precedence, from, to, info).

## Files changed
| File | Change |
|---|---|
| `src/renderer/views/Report.tsx` | rewritten as outline + live page |
| `src/renderer/theme.css` | `.rep-top`, `.rep-body`, `.rep-sec`, `.rep-page` |

## Key function
```ts
  // Live preview: rebuilt shortly after any change, so the page always matches the form.
  useEffect(() => {
    let off = false
    const t = setTimeout(async () => { const h = await window.api.reportHtml(await opts()); if (!off) setHtml(h) }, 250)
    return () => { off = true; clearTimeout(t) }
  }, [r, scope, from, to, ids, lists])

```
`src/renderer/views/Report.tsx`

## How to debug
- Preview blank: log `h.length` in the timer; check `reportHtml` in main for a throw.
- Page cut off: `measure()` reads `scrollHeight` after `onLoad`; the iframe needs `sandbox="allow-same-origin"` for that.
