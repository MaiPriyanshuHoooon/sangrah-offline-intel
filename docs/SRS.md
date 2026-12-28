# SANGRAH — Software Requirements Specification

Source: `SANGRAH Proposal.pdf` (9 pages). One workstation, one operator, fully offline, no generative AI (OCR for attached pictures uses a small local model).

## 1. Users and environment
- One authorised operator per workstation (Windows 10/11 64-bit, i7, 64 GB RAM, 2 TB SSD).
- No network. Updates are delivered offline (installer + map pack).

## 2. Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | Password login; the app locks after N idle minutes (default 10) |
| FR-02 | Every add/change/delete/report/backup is written to an append-only activity log with date-time |
| FR-03 | Master lists: formations (tree: Command → Corps → Div → Bde → Unit), arms, categories, appointments, locations (name + lat/lon + grid ref). Set up once, can be added to later |
| FR-04 | New entry form with 9 fields: S No (auto, by category: `HUM-0001`), Date, Location, Corps/Formation, Regiment/Arms, Input (free text), Strength (exact or approx), Category, Appointment(s) |
| FR-05 | Optional fields: source, collection date, tags, grid ref, remarks, priority (Low/Med/High) |
| FR-06 | Attachments (photos, sketches, documents) stored encrypted, opened in the app, their text searchable |
| FR-07 | Location is picked from the list or by clicking on the map |
| FR-08 | Edit and delete an entry (delete needs a hold-to-confirm; it's logged) |
| FR-09 | Search on any field or a mix: date range, location, formation (with sub-formations), arms, category, appointment, tags, source, words in the input |
| FR-10 | Duplicate check while saving: warns if a very similar entry exists |
| FR-11 | Link rules: same location / within X km, same formation (with sub-formations), same arms, same appointment, same period, same words, same tags or source |
| FR-12 | Possible links are shown; the operator marks each one Confirmed / Rejected / Later. Only confirmed links show as confirmed in profiles and reports |
| FR-13 | Search results are grouped by shared location, formation and appointment, with counts and totals |
| FR-14 | Offline map: pins coloured by category, busy-area highlight, zoom, measure distance |
| FR-15 | Draw an area on the map to list the entries inside it |
| FR-16 | Time slider on the map to see changes over days |
| FR-17 | Dashboard: totals, links waiting, possible duplicates, recent-entries map, entries per day, split by category, most-reported formation/location/appointment, latest entries |
| FR-18 | Profile page for each location, formation and appointment: timeline, key facts, entries, map |
| FR-19 | Timeline view of entries in date order next to the map |
| FR-20 | Consolidated report: choose the contents (summary, tables, map extract, timeline), print or save as PDF |
| FR-21 | Export report tables to Excel |
| FR-22 | Classification marking printed at the top and bottom of every report page |
| FR-23 | One-click backup to an external drive, and restore |
| FR-24 | Light (Case File) and dark themes |

## 3. Non-functional requirements
| ID | Requirement |
|---|---|
| NFR-01 | Fully offline: no network calls at runtime |
| NFR-02 | All entries and attachments encrypted at rest (AES-256) |
| NFR-03 | Search returns in < 300 ms with 100k entries; the app stays usable up to 1M |
| NFR-04 | Installs as a normal Windows program (NSIS installer) |
| NFR-05 | Map area can be changed or extended without reinstalling the app |
| NFR-06 | Accessible: keyboard navigation, visible focus, `prefers-reduced-motion` respected |
| NFR-07 | Every result is explainable: links come from visible rules, never guesses |

## 4. Report format (demo)
Based on general Indian service writing conventions; **to be confirmed with the senior**.
- Classification centred at the top and bottom of every page.
- Header: Tele (left), HQ / unit, PIN, c/o APO (right).
- File No `No ____/GS(Int)/__` (left), date `16 Dec 2026` (right).
- Addressee(s), then Subject in capitals, underlined.
- Numbered paras `1.`, sub-paras `(a)`, `(b)`.
- Signature block on the right: (Name), Rank, Appointment.
- Encls, Copy to, Internal distribution.
- Two templates: **INTSUM-style periodic summary** and **consolidated input report**.

## 5. Out of scope
AI/ML of any kind, multi-user or network sync, online maps, mobile app.
