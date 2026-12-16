# Dev notes (Priyanshu's review folder)

One file per feature: what it does, the algorithm, the files changed and the full key function, so it can be reviewed and debugged. File name = feature ID, e.g. `P2-04-duplicate-check.md`. Template: [_TEMPLATE.md](_TEMPLATE.md).

| Feature | Algorithm | Files | Note |
|---|---|---|---|
| P0-01 | Hardened window + offline request filter | `package.json`, `electron.vite.config.ts`, `src/main/index.ts`, `src/preload/index.ts` | [P0-01-scaffold.md](P0-01-scaffold.md) |
| P0-02 | SQLCipher key + versioned migrations | `src/main/db.ts` | [P0-02-encrypted-db.md](P0-02-encrypted-db.md) |
| P0-03 | scrypt hash + separate scrypt DB key | `src/main/auth.ts`, `src/main/index.ts`, `src/renderer/App.tsx` | [P0-03-password-login.md](P0-03-password-login.md) |
| P0-04 | OS idle time poll → close DB | `src/main/index.ts` | [P0-04-idle-lock.md](P0-04-idle-lock.md) |
| P0-05 | RAISE triggers block UPDATE/DELETE | `src/main/db.ts` | [P0-05-audit-log.md](P0-05-audit-log.md) |
| P0-06 | CSS vars + View Transition circle reveal | `src/renderer/theme.css`, `src/renderer/App.tsx` | [P0-06-theme-shell.md](P0-06-theme-shell.md) |
| P1-01 | Master lists + seed data | `src/main/seed.ts`, `src/main/entries.ts`, `src/renderer/views/Settings.tsx` | [P1-01-master-lists.md](P1-01-master-lists.md) |
| P1-02 | New entry form, 9 fields, auto S No | `src/shared/validate.ts`, `src/main/entries.ts`, `src/renderer/views/EntryForm.tsx` | [P1-02-entry-form.md](P1-02-entry-form.md) |
| P1-03 | Optional fields | `src/renderer/views/EntryForm.tsx` | [P1-03-optional-fields.md](P1-03-optional-fields.md) |
| P1-04 | Encrypted attachments | `src/main/files.ts`, `src/main/index.ts` | [P1-04-encrypted-attachments.md](P1-04-encrypted-attachments.md) |
| P1-05 | Edit / delete with hold-to-confirm | `src/renderer/ui.tsx`, `src/main/entries.ts`, `src/renderer/views/Register.tsx` | [P1-05-edit-delete.md](P1-05-edit-delete.md) |
