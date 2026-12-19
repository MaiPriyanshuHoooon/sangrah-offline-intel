# SANGRAH — code review and security audit

Date: 19 Dec 2026 · Scope: whole tool (`src/main`, `src/preload`, `src/renderer`, `src/shared`) · Method: threat model (STRIDE) → line review → attack attempts.

## Threat model

| Asset | Who attacks | Boundary |
|---|---|---|
| Register data (entries, links, attachments) | Someone with the laptop, a lost backup drive, a malicious file | DB file, `files/`, backup folder, renderer → IPC |
| Password / DB key | Someone at the keyboard, a copied `auth.json` | Lock screen, `auth.json`, process memory |
| Audit trail | An operator hiding an action | `audit` table |
| Reports | Crafted entry text | Report HTML → preview iframe / PDF window |

## What is already strong

| Control | Where |
|---|---|
| Whole DB encrypted (SQLCipher, 256-bit key); attachments AES-256-GCM with a key derived via HKDF | `db.ts`, `files.ts` |
| Password → scrypt (N=2¹⁵, r=8); DB key sealed under the password, separate 120-bit recovery key | `auth.ts` |
| Constant-time hash compare | `verifyPassword` |
| Renderer: `contextIsolation`, `sandbox`, no `nodeIntegration`; only `window.api` | `index.ts`, `preload` |
| No network: every request except `file:`/`map:`/`data:`/`blob:` is cancelled; new windows and navigation denied | `index.ts` |
| CSP `default-src 'self'`, no `unsafe-eval`; no `innerHTML`/`eval` anywhere | `index.html` |
| All SQL parameterised; table names from a fixed allowlist; FTS text reduced to quoted words | `entries.ts`, `links.ts` |
| Every data IPC handler refuses while locked (`need()`) | `index.ts` |
| Audit log append-only (triggers block UPDATE/DELETE) | `db.ts` |
| Report HTML escaped; preview iframe has no scripts; PDF window `javascript:false` | `reports.ts`, `Report.tsx` |
| `map://` resolves inside its folder only (`../` refused) | `mappack.ts` |
| Restore checks the backup opens with the current key and passes `quick_check` before swapping; old data kept aside | `backup.ts` |
| Idle lock (OS idle time) + lock on OS screen lock; keys dropped on lock | `index.ts` |

## Findings

| ID | Severity | Finding | How it is exploited | Fix |
|---|---|---|---|---|
| S1 | **High** | Packaged app keeps Electron's default menu with **Toggle Developer Tools**; on the lock screen a console can call `window.api.unlock()` in a loop. No limit on wrong passwords. | View → Toggle Developer Tools, then a loop of `window.api.unlock(guess)` | DevTools off in the packaged build; app menu without dev items; wrong passwords throttled (delay doubles after 5 misses, kept in `auth.json` so a restart doesn't reset it) |
| S2 | **Medium** | If `auth.json` is missing but `sangrah.db` exists, the app treats it as first run, writes a **new** password file and then fails to open the DB — the real password file is replaced. | Delete `auth.json`, set any password at the "first run" screen | Refuse first-run setup when a register already exists; tell the operator to restore `auth.json` from a backup |
| S3 | **Medium** | Attachment rows store an **absolute** path. After restoring a backup on another PC (or another user folder) every attachment breaks; the path also comes from data rather than from the app. | Restore the backup into a different data folder | Resolve attachments by file name inside the app's own `files/` folder |
| S4 | Medium | IPC handlers don't check which page sent the call. Only one window has the preload today, so this is defence in depth. | — | Accept IPC only from the main window |
| S5 | Low | Main process doesn't cap text sizes (form caps input at 2000). | Send a 50 MB input over IPC | Same caps in `validate` (input 2000, other text 500) |
| S6 | Low | Report `from`/`to` dates go into the HTML unescaped (no script can run there, but it's still markup). | Send `<b>` as a date | Dates checked against `YYYY-MM-DD` |
| S7 | Low | `xlsx` 0.18.5 has two advisories (prototype pollution, ReDoS) — both in **reading** files. SANGRAH only writes Excel, so not reachable. | `npm audit` | No change; re-check before release |
| S8 | Ship | Packaged `.exe` must turn off Electron fuses (`RunAsNode`, `--inspect`), otherwise `SANGRAH.exe --inspect` attaches a debugger to the main process. | — | Add `@electron/fuses` in the installer step (P7-03) |
| S9 | Low | scrypt N=2¹⁵ is acceptable; OWASP now suggests N=2¹⁷. A stolen `auth.json` can be guessed offline at scrypt speed. | — | Strong-password rules already enforced; raise N with a stored cost parameter in a later version |

## Code review (non-security)

| Area | Note |
|---|---|
| Structure | Main process logic is pure functions over a `db` handle (`entries`, `links`, `insight`, `reports`) — easy to test; `index.ts` only wires IPC. Good. |
| Tests | One `node:test` file covers auth, DB, entries, links, reports, backup; each check is distinct. |
| Renderer | Views talk only to `window.api`; colours only via CSS variables. |
| Small fix | `linkEntry` checks shared appointments with `Array.includes` inside the loop → use a `Set` |

## Algorithm complexity

| Algorithm | Time | Comment |
|---|---|---|
| Link suggestions (per save) | O(W · (a + t)) — W = live entries within ±`link_days`, a/t = appointments/tags per entry | Date-window query on the `entry_date` index; words via one FTS5 query instead of comparing texts; formation tree via one recursive CTE. Never scans the whole register, so this is already the right order. Only micro-gain left: `Set` for appointments (done). |
| Duplicate check (per save) | O(W₁ · L) — W₁ = entries within ±1 day, L = text length | Trigram Jaccard on a tiny window |
| Dashboard duplicates | O(n · k) — sorted by date, inner loop stops after 1 day | Sliding window, not n² |
| Search | FTS5 index + indexed filters, one ranked query, capped at 500 | |
| Formation sub-tree | Recursive CTE, O(size of sub-tree) | |
| Link selected (k entries) | O(k²) pairs | Inherent: every pair is stored |
| Map draw-area | O(n · p) point-in-polygon | n pins, p polygon points |
