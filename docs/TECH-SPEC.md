# SANGRAH — Technical Specification

## 1. Stack
| Layer | Choice | Why |
|---|---|---|
| Shell | Electron | Predictable bundled Chromium, `printToPDF`, mature native modules. Tauri on Windows is WebView2 (also Chromium) and needs that runtime bundled for offline installs, so it has no real size or speed win |
| Build | electron-vite + TypeScript | One config for main/preload/renderer |
| UI | React + `motion` | Springs, layout and shared-element animation |
| DB | `better-sqlite3-multiple-ciphers` | SQLite + SQLCipher encryption + FTS5, synchronous and fast |
| Map | `maplibre-gl` + `pmtiles` | Vector tiles from one local file |
| Excel | SheetJS (`xlsx`) | Writes .xlsx with no server |
| Installer | electron-builder (NSIS) | Normal Windows install |
| Charts | hand-written SVG | Bar/line charts are a few lines each |

## 2. Security
- **Password:** scrypt(N=2^15, r=8, p=1) with a random 16-byte salt. The hash and salt are stored in `auth.json` beside the DB.
- **DB key:** a second scrypt derivation of the password with a different salt, passed to `PRAGMA key`. A wrong password means the DB won't open; no key is kept on disk.
- **Attachments:** AES-256-GCM per file, with a key derived from the DB key. File = `iv(12) | tag(16) | ciphertext`.
- **Reading attachments:** PDF (pdf.js) and pictures (Tesseract OCR, English) are read in the sandboxed renderer, Word and text in main. All local. The text is kept in the encrypted database.
- **Idle lock:** the main process tracks the last input (renderer pings on activity). After the timeout it closes the DB and shows the lock screen.
- **Audit:** `audit` rows are insert-only (triggers raise on UPDATE/DELETE).
- **Electron hardening:** contextIsolation, sandbox, no nodeIntegration, strict CSP, all navigation and `window.open` blocked.

## 3. Algorithms
| Feature | Algorithm |
|---|---|
| S No | First three letters of the category + that code's own zero-padded count (`NAR-0001`), inside the insert transaction. Entries saved before this keep their `SGR` number |
| Duplicate check | Candidates: date ±1 day AND (same location OR haversine ≤ 1 km). Score: trigram Jaccard of the normalised input text. Warn when ≥ 0.8 |
| Sub-formations | Recursive CTE over `formation.parent_id` |
| Distance | Haversine registered as SQL function `km(lat1,lon1,lat2,lon2)` |
| Word search | FTS5 `MATCH` with prefix queries, ranked by bm25 |
| Link candidates | On save, for each enabled rule, query matching entries. Insert as `possible` unless a decision already exists for that pair |
| Grouping | `GROUP BY` location/formation/appointment over the filtered set |
| Draw area | Point-in-polygon (ray casting) on the renderer over visible pins |
| Busy areas | MapLibre heatmap layer |

## 4. Offline map
- **Bundled in the app:** `maplibre-gl`, `style.json`, glyph PBFs (`fonts/{fontstack}/{range}.pbf`), sprites.
- **Map pack** (separate, replaceable): `C:\ProgramData\SANGRAH\maps\<area>.pmtiles` + `manifest.json` `{ name, bounds, minzoom, maxzoom }`.
- `protocol.handle('map', …)` serves the bundled assets and pack files. `pmtiles` reads byte ranges from the pack.
- **Demo area:** North India (bbox ≈ lon 72.5–81.5, lat 27.5–37: J&K, Ladakh, HP, Punjab, Haryana, Delhi, Uttarakhand), max zoom 13 to keep the file a few GB, built with `pmtiles extract` from a Protomaps build. To change the area: copy in a new `.pmtiles` and update the manifest.

## 5. Reports
1. The renderer builds the report HTML (A4 print CSS, classification in the fixed header and footer).
2. Main loads it in a hidden window and calls `webContents.printToPDF({ pageSize: 'A4', displayHeaderFooter: true })` with the classification in the header/footer templates.
3. Excel: the same row arrays go to SheetJS `json_to_sheet`, one sheet per table.

## 6. Backup
- `VACUUM INTO '<dir>\sangrah.db'` (a consistent copy that keeps the cipher and key; `db.backup()` refuses an encrypted source) plus a copy of the attachments folder (still encrypted) and `auth.json` to `<drive>\SANGRAH-backup-YYYYMMDD-HHMM\`.
- Restore: pick a folder → verify it opens with the current key (read-only, `quick_check`) → move the live files to `data\pre-restore-<stamp>\` → copy the backup in → reopen.

## 7. Build and test
- `npm run dev` (Mac dev), `npm run build:win` (on the Windows VM, so the native module is built for win32-x64).
- Tests: Node built-in `node:test`, a few files only (duplicate scoring, link rules, crypto round-trip).
