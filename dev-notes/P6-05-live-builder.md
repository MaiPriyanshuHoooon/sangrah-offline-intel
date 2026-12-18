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

## Update: strip, real map, page height
- Scope, dates, categories and letter/message fields moved to one horizontal strip above the page; the outline keeps contents, summary, assessment, recommendations, signature.
- Map extract: `mapExtract(pack, pins)` in `Basemap.tsx` renders light tiles off-screen (MapLibre, `preserveDrawingBuffer`), draws pins, labels, north arrow and scale bar, returns a JPEG. Cached by pin set, so typing doesn't re-render tiles. Falls back to the SVG extract when no pack.
- Page height = bottom of the last block in the iframe body (appendices sit after the letter), re-measured by a ResizeObserver; `scrollHeight` could never shrink, which left a blank tail after switching from SPOTREP.
- Debug: blank tail → log `measure()`; wheel not scrolling → the iframe must stay `pointer-events:none`.

## Update: one settings bar
- All settings (Scope, Letter/Message, Contents, Summary, Assessment, Recommendations, Signature) are tabs in one horizontal bar with a short status beside each (scope name, file no, ✓ when written).
- Clicking a tab opens its fields in a panel inside the bar (pushes the page down, never covers it); clicking again closes it. The page gets the full width.
