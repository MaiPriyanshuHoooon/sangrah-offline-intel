# P7-05 — Option 6 UI in the real app

**What:** the renderer now uses the final mockup's stylesheet and markup (shell, lock, dashboard, search, settings); other screens follow screen by screen.

## Algorithm
1. `theme.css` = option 6 stylesheet copied as-is, plus a small alias block so not-yet-ported screens keep working.
2. Shell = `.hy` grid: collapsible sidebar (peek on hover), top bar (search, clock, theme, ?, inspector), main, inspector, keybar.
3. Global keys in `Shell`: 1–6 views, `/` search, `N` new, `?` help, `Esc` back (a 30-deep view history).
4. Lock screen: first run ticks `PW_RULES` live; main re-checks `strongPassword` so the rules can't be skipped.
5. Hairline folio figure: kernel + figure copied to `hairline.js`, lazily imported and mounted by `<Folios>`.
6. Loading uses `<Skeleton>` card shells; segmented controls use `<Seg>` with a sliding highlight.
7. Master lists: remove only when no entry (or sub-formation) uses the item; audited as `list_remove`.

## Files changed
| File | Change |
|---|---|
| `src/renderer/theme.css` | option 6 stylesheet + aliases, skeleton, settings tree |
| `src/renderer/App.tsx` | shell, lock screen, shortcuts |
| `src/renderer/ui.tsx` | `Ic`, `Folios`, `Seg`, `Count`, `Skeleton`, `CatChip`, `LinkBadge` |
| `src/renderer/hairline.js` | Hairline kernel and register figure |
| `src/renderer/views/Dashboard.tsx` | new, live insight + link review |
| `src/renderer/views/Register.tsx` | option 6 search layout, grouping |
| `src/renderer/views/Settings.tsx` | formation tree, remove, sliding panes |
| `src/main/entries.ts` | `removeListItem` |
| `src/shared/validate.ts` | `PW_RULES`, `strongPassword` |

## Key function
```ts
export function Seg<T extends string>({ items, value, onChange, sm }: { items: [T, ReactNode][]; value: T; onChange: (v: T) => void; sm?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), hl = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const on = ref.current?.querySelector<HTMLElement>('button.on')
    if (on && hl.current) Object.assign(hl.current.style, { width: `${on.offsetWidth}px`, transform: `translateX(${on.offsetLeft}px)` })
  })
  return (
    <div ref={ref} className={`seg ${sm ? 'sm' : ''}`} role="tablist">
      <span ref={hl} className="seg-hl" aria-hidden="true" />
      {items.map(([v, l]) => <button key={v} type="button" role="tab" aria-selected={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}
```
`src/renderer/ui.tsx`

## How to debug
- Screen looks unstyled: the class names must match `design/mockups/option-6-hybrid/index.html`; grep the class in `theme.css`.
- Folios missing: `window.HL_FIG` undefined means `hairline.js` didn't load; it hides under 1100 px width by design.
- Remove refused: check `removeListItem` counts; covered in `tests/foundation.test.ts` (links test).
- Dropdowns: `Select` in `ui.tsx` replaces native `<select>` (macOS menus cover the button). Fields are outlined via `--field-line`; focus darkens the border, no blue ring.
- Multi-select: `picked` set in `Register.tsx`, X toggles the focused row, `.selbar` bulk actions; `linkSelected` (main/links.ts) adds a `manual` link row per pair.
- Toasts: module store in `ui.tsx` (`toast(msg, [label, fn])`, `<Toasts />` in the shell). Undo for delete uses `undeleteEntry`.
- Ctrl/Cmd K: `views/Palette.tsx`; entries come from `api.search({ text })` after 2 letters.
- Motion: `.stagger` children get `--i` from nth-child in CSS; `fly()` in `ui.tsx` for decided links; profile title shares a view-transition name with the clicked place.
- Backup card at the top of Settings; restore is hold-to-confirm.
