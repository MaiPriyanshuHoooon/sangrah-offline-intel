# SANGRAH — project rules

Offline Electron app for army input registers. Specs in `docs/`, plan in `phases/`.

## Workflow
- Follow the ponytail skill: simplest thing that works, no speculative abstractions.
- After every feature or fix:
  1. Commit (Conventional Commits, small, author Priyanshu Malik only, no Claude attribution). Don't push (no remote).
  2. Update that feature's row in `phases/phase-N-*.md` (status ✅, commit hash, dev-note link) and the overview in `phases/README.md`.
  3. Write `dev-notes/<ID>-<slug>.md` from `_TEMPLATE.md`: algorithm, files changed, the full key function, how to debug. Add a row to `dev-notes/README.md`.
- Comments: short, one line, only where the code isn't obvious.
- Tests: `node:test` in `tests/`. Extend an existing test before adding a file. Never duplicate a check that already exists.
- Windows-only checks (native module, installer, print) go on the user's Windows VM: ask the user to start it.

## Code rules
- The renderer never touches Node: everything goes through `window.api` (preload) → IPC → main.
- No network calls. No CDN. All assets are bundled.
- Colours and radii only via CSS variables in `src/renderer/theme.css`.
- UI follows `design/MOTION.md` and the apple-design skill.
