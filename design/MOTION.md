# Motion and polish guide

Picked from 5 reference reels. Only motion that suits a serious military tool. Everything respects `prefers-reduced-motion` (state changes stay, movement goes).

## Motion → where it's used
| Pattern | Where |
|---|---|
| Rolling / count-up numbers | Dashboard stat cards, search counts |
| Staggered entry | Lists, search results, link panel |
| Skeleton → content | Every view while data loads |
| Text swap + drawn check | Save → Saved |
| Error shake + real-time validation | Entry form fields |
| Button morphs into spinner | Generate report, Backup |
| Origin-aware popovers | Menus and pickers grow from the click point |
| Interruptible springs | All transitions (can be reversed mid-way) |
| Shared-element transition | Entry row → profile page |
| Fly to list | Confirmed link moves into the confirmed list |
| Animated theme switch | Circular reveal from the toggle (View Transitions API) |
| Sliding tab highlight | Segmented controls, nav |
| Cards grow from where they sit | Open entry detail / map panel |
| Hold-to-confirm | Delete entry, Restore backup |
| Floating toolbar + selection stack | Multi-select in search (bulk confirm link / add to report) |
| Animated empty state | Empty search, no links, first run |

Skipped: confetti, particle burst, gooey, 3D tilt, card-stack hover, squash/stretch, swipe actions, elastic overscroll.

## Polish rules
- Tabular numbers; slashed-zero mono font for S No and figures.
- Keep the focus ring. No text under 11px, no thin weights at small sizes.
- Every shade of a colour from one hue; palettes in OKLCH; gradients `in oklch`.
- Shadows tinted to the surface. In dark mode, show depth with lighter surfaces.
- Concentric radius: inner = outer − padding.
- Alpha borders (`rgb(0 0 0 / .12)`) so they work on any surface.
- Icon stroke weight matches the text next to it; blur(4px) on an outgoing icon in swaps.
- No sideways scroll, buttons on one line, fewer alignment lines, `100dvh`.
- Report: hanging quote marks.
