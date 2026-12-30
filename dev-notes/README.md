
| P2-01 | Filter search on every field + sub-formations | `src/main/entries.ts`, `src/renderer/views/Register.tsx` | [P2-01-filter-search.md](P2-01-filter-search.md) |
| P2-02 | FTS5 word search | `src/main/entries.ts`, `src/renderer/views/Register.tsx` | [P2-02-word-search.md](P2-02-word-search.md) |
| P2-03 | Grouped results with counts | `src/renderer/views/Register.tsx` | [P2-03-grouped-results.md](P2-03-grouped-results.md) |
| P2-04 | Duplicate check on save | `src/main/entries.ts`, `src/renderer/views/EntryForm.tsx` | [P2-04-duplicate-check.md](P2-04-duplicate-check.md) |
| P3-01 | Link rules engine | `src/main/links.ts`, `src/main/db.ts`, `src/main/entries.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P3-01-link-rules.md](P3-01-link-rules.md) |
| P3-02 | Confirm / Reject / Later workflow | `src/main/links.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P3-02-link-decisions.md](P3-02-link-decisions.md) |
| P5-01 | Dashboard | `src/main/insight.ts`, `src/main/entries.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P5-01-dashboard.md](P5-01-dashboard.md) |
| P5-02 | Profile pages | `src/main/insight.ts`, `src/main/entries.ts`, `src/main/links.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P5-02-profiles.md](P5-02-profiles.md) |
| P5-03 | Timeline view | `src/main/insight.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P5-03-timeline.md](P5-03-timeline.md) |
| P6-01 | Report builder + A4 preview (service writing format) | `src/main/reports.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P6-01-report-builder.md](P6-01-report-builder.md) |
| P6-02 | PDF via printToPDF with classification header/footer | `src/main/reports.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P6-02-pdf.md](P6-02-pdf.md) |
| P6-03 | Excel export | `src/main/reports.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P6-03-excel-export.md](P6-03-excel-export.md) |
| P7-01 | Backup and restore | `src/main/backup.ts`, `src/main/db.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P7-01-backup-restore.md](P7-01-backup-restore.md) |
| P7-04 | Performance check with 100k seeded entries | `src/main/entries.ts`, `src/main/links.ts`, `src/main/db.ts` | [P7-04-performance.md](P7-04-performance.md) |
| P5-04 | Audit log view | `src/main/db.ts`, `src/renderer/views/Audit.tsx` | [P5-04-audit-view.md](P5-04-audit-view.md) |
| P7-05 | Option 6 UI in the real app | `src/renderer/*`, `src/main/entries.ts`, `src/shared/validate.ts` | [P7-05-option6-ui.md](P7-05-option6-ui.md) |
| P4-01 | Tile basemap from a .pmtiles pack over map:// (Range reads) | `src/main/mappack.ts`, `src/renderer/views/Basemap.tsx` | [P4-01-map-pack.md](P4-01-map-pack.md) |
| P4-02 | Offline SVG map: pins, heat, measure, draw area, time slider | `src/renderer/views/MapView.tsx` | [P4-02-svg-map.md](P4-02-svg-map.md) |
| P0-07 | Radar lock screen | `src/renderer/views/LockRadar.tsx` | [P0-07-radar-lock.md](P0-07-radar-lock.md) |
| P1-06 | Formation tree, list scroll, change password, demo data | `Settings.tsx`, `auth.ts`, `demo.ts` | [P1-06-settings-v2.md](P1-06-settings-v2.md) |
| P4-06 | Map search over places index + lat/long | `MapView.tsx`, `scripts/places.mjs` | [P4-06-map-search.md](P4-06-map-search.md) |
| P4-07 | Army map: grid reference on a clicked point, lat and long in entry details | `MapView.tsx`, `src/army/ui.tsx` | [P4-07-army-point-details.md](P4-07-army-point-details.md) |
| P6-04 | SPOTREP/INTREP, grading, MGRS | `reports.ts`, `mgrs.ts` | [P6-04-signal-formats.md](P6-04-signal-formats.md) |
| P6-05 | Live outline report builder | `Report.tsx` | [P6-05-live-builder.md](P6-05-live-builder.md) |
| P8-01 | One codebase builds the army or the police app | `electron.vite.config.ts` | [P8-01-edition-split.md](P8-01-edition-split.md) |
| P8-02 | Police entry with category fields, people and numbers, drafts and an action | `src/police/schema.ts` | [P8-02-register-entry.md](P8-02-register-entry.md) |
| P8-03 | Two entries sharing a person, phone, vehicle, account or group become a possible link | `src/police/links.ts` | [P8-03-links.md](P8-03-links.md) |
| P8-04 | Finds entries on any detail and draws what the result is connected to | `src/police/views/Register.tsx` | [P8-04-search-chart.md](P8-04-search-chart.md) |
| P8-05 | Everything recorded about one person, gang, place, phone, vehicle, account or station | `src/police/insight.ts` | [P8-05-profiles.md](P8-05-profiles.md) |
| P8-06 | Work assigned on entries, its results, and the overview | `src/police/views/Actions.tsx` | [P8-06-actions-dashboard.md](P8-06-actions-dashboard.md) |
| P8-07 | Police station limits and a dated route drawn on the offline map | `src/police/stations.ts` | [P8-07-map-limits-route.md](P8-07-map-limits-route.md) |
| P8-08 | Input summary, profile, area and action-taken reports as PDF or Excel | `src/police/reports.ts` | [P8-08-reports-masking.md](P8-08-reports-masking.md) |
| P8-09 | Made-up entries for trying an empty register | `src/police/demo.ts` | [P8-09-sample-data.md](P8-09-sample-data.md) |
| P8-11 | The box at the top searches every field; Ctrl K also finds people, numbers and profiles | `src/police/entries.ts` | [P8-11-one-search.md](P8-11-one-search.md) |
| P8-12 | Any text cut short with … shows in full when pointed at, in both editions | `src/renderer/ui.tsx` | [P8-12-hover-text.md](P8-12-hover-text.md) |
| P8-13 | The map opens on the whole country, stays as it was left, and a click gives place, latitude and longitude | `src/renderer/views/MapView.tsx` | [P8-13-map-view-mark.md](P8-13-map-view-mark.md) |
| P8-14 | The map as it is on screen can go into any report | `src/renderer/views/MapView.tsx` | [P8-14-map-view-report.md](P8-14-map-view-report.md) |
| P8-15 | Search and link marks every link confirmed, possible or rejected | `src/police/views/Chart.tsx` | [P8-15-rejected-links.md](P8-15-rejected-links.md) |
| P8-16 | Links to review fills the right side; cards for rising activity and names seen in more than one station | `src/police/insight.ts` | [P8-16-dashboard-insight.md](P8-16-dashboard-insight.md) |
| P8-10 | The police installer, tested on Windows 11 | `build/police.cjs` | [P8-10-windows-test.md](P8-10-windows-test.md) |
| P8-17–19 | User guide, installation guide and brochure as PDFs | `docs/guide/police/` | [P8-17-guides-brochure.md](P8-17-guides-brochure.md) |
| P8-20 | Heat on the map stays visible at street level | `src/renderer/views/MapView.tsx` | [P8-20-heat-zoom.md](P8-20-heat-zoom.md) |
| P8-21 | Serial number starts with the category | `src/main/entries.ts` | [P8-21-category-serial.md](P8-21-category-serial.md) |
| P8-22 | Open and read attachments (PDF, Word, OCR) | `src/renderer/reader.ts` | [P8-22-file-viewer.md](P8-22-file-viewer.md) |
| P8-23 | Search inside attachments | `src/main/attachments.ts` | [P8-23-search-in-files.md](P8-23-search-in-files.md) |
| P8-24 | Details found in a file, confirm or ignore | `src/police/found.ts` | [P8-24-found-in-file.md](P8-24-found-in-file.md) |
| P8-25 | Faster word search | `src/main/entries.ts` | [P8-25-search-speed.md](P8-25-search-speed.md) |
| P8-26 | Reading progress for attachments | `src/renderer/views/Files.tsx` | [P8-26-reading-progress.md](P8-26-reading-progress.md) |
| P8-27 | More details picked out of files | `src/main/details.ts` | [P8-27-details-in-files.md](P8-27-details-in-files.md) |
| P8-28 | ID numbers on entries | `src/police/shared.ts` | [P8-28-id-numbers.md](P8-28-id-numbers.md) |
| P8-29 | Drag and drop attachments | `src/renderer/views/Files.tsx` | [P8-29-drag-drop.md](P8-29-drag-drop.md) |
