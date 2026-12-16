# SANGRAH — Software Design Specification

## 1. Architecture

```mermaid
flowchart LR
  subgraph Renderer[Renderer · React]
    UI[Screens] --> API[window.api]
  end
  subgraph Preload
    API --> IPC[contextBridge → ipcRenderer.invoke]
  end
  subgraph Main[Main · Node]
    IPC --> H[IPC handlers]
    H --> DB[(SQLCipher DB)]
    H --> FS[Encrypted attachments]
    H --> PDF[printToPDF]
    H --> XL[SheetJS]
    MP[map:// protocol] --> PACK[(map pack .pmtiles)]
  end
  UI -. tiles .-> MP
```

- **Main** owns everything with power: DB, files, crypto, printing. **Renderer** only calls `window.api.*`.
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. No remote content, and the CSP allows only `self` + `map:`.

## 2. Modules (src/)
| Path | Job |
|---|---|
| `main/index.ts` | window, protocol, IPC registration, idle lock timer |
| `main/db.ts` | open SQLCipher DB, migrations, registered SQL functions (haversine, trigram) |
| `main/auth.ts` | first-run password set, scrypt verify, DB key derivation |
| `main/entries.ts` | CRUD, S No, duplicate check, audit writes |
| `main/search.ts` | filter → SQL builder, FTS5, grouping |
| `main/links.ts` | link rules → candidates, status changes |
| `main/reports.ts` | build report HTML → PDF / Excel |
| `main/backup.ts` | SQLite backup API → external drive, restore |
| `preload/index.ts` | typed `window.api` bridge |
| `renderer/` | React screens, `theme.css` (tokens only), motion helpers |

## 3. Data model

```mermaid
erDiagram
  formation ||--o{ formation : parent
  entry }o--|| location : at
  entry }o--|| formation : about
  entry }o--|| arm : arm
  entry }o--|| category : cat
  entry ||--o{ entry_appointment : has
  appointment ||--o{ entry_appointment : in
  entry ||--o{ attachment : has
  entry ||--o{ link : a
  entry ||--o{ link : b
```

| Table | Key columns |
|---|---|
| `formation` | id, name, parent_id |
| `arm`, `category`, `appointment` | id, name |
| `location` | id, name, lat, lon, grid_ref |
| `entry` | id, sno, date, location_id, formation_id, arm_id, category_id, input, strength, strength_approx, source, collected_on, tags, grid_ref, remarks, priority, created_at, updated_at, deleted_at |
| `entry_appointment` | entry_id, appointment_id |
| `entry_fts` | FTS5 over input, tags, remarks, source (kept in sync by triggers) |
| `attachment` | id, entry_id, name, mime, path (encrypted blob on disk) |
| `link` | a_id, b_id (a<b), rule, status (possible/confirmed/rejected/later), decided_at |
| `audit` | id, at, action, entity, entity_id, detail (UPDATE/DELETE blocked by triggers) |
| `setting` | key, value (idle minutes, classification text, unit header) |

Deletes are soft (`deleted_at`), so the audit trail and links stay intact.

## 4. Key flows

```mermaid
sequenceDiagram
  participant O as Operator
  participant R as Renderer
  participant M as Main
  O->>R: fill form
  R->>M: entries.checkDuplicate(draft)
  M-->>R: similar entries (if any)
  O->>R: Save
  R->>M: entries.create(draft)
  M->>M: insert + audit + link candidates
  M-->>R: entry + possible links
  O->>R: Confirm / Reject / Later
  R->>M: links.setStatus
```

## 5. UI
- Screens: Dashboard, New entry, Search and link, Map, Profiles, Reports, Settings (lists, backup).
- Theme: CSS variables only (Case File light + dark). The look comes from the mockup picked in `design/mockups/`.
- Motion rules: [design/MOTION.md](../design/MOTION.md).
