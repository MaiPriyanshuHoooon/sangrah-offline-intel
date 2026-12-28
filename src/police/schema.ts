import { FILES_SQL } from '../main/attachments.ts'
import { citiesSql } from '../main/seed.ts'

const q = (s: string) => `'${s.replace(/'/g, "''")}'`
const seed = (table: string, names: string[]) => names.map((n) => `INSERT INTO ${table} (name) VALUES (${q(n)});`).join('\n')

// Police register. Tables the shared code uses (entry, location, category, attachment, link, audit, setting) keep the same names.
// Each item = one schema version; appended, never edited.
export const MIGRATIONS = [
  `
  CREATE TABLE station (id INTEGER PRIMARY KEY, name TEXT NOT NULL, parent_id INTEGER REFERENCES station(id), boundary TEXT, UNIQUE (parent_id, name));
  CREATE TABLE category (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE mo (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE source_type (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE team (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
  CREATE TABLE location (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, lat REAL, lon REAL, grid_ref TEXT);
  CREATE TABLE entry (
    id INTEGER PRIMARY KEY, sno TEXT NOT NULL UNIQUE, date TEXT NOT NULL, occurred_on TEXT,
    category_id INTEGER REFERENCES category(id), input TEXT NOT NULL, location_id INTEGER REFERENCES location(id), station_id INTEGER REFERENCES station(id),
    mo_id INTEGER REFERENCES mo(id), persons INTEGER, persons_approx INTEGER NOT NULL DEFAULT 0,
    source_type_id INTEGER REFERENCES source_type(id), source_code TEXT, grading TEXT,
    verification TEXT NOT NULL DEFAULT 'Unverified' CHECK (verification IN ('Unverified','Verified','Found false')),
    priority TEXT CHECK (priority IN ('Low','Med','High')), fir_no TEXT, act_section TEXT, case_stage TEXT, seized TEXT,
    expires_on TEXT, review_on TEXT, shared_with TEXT, tags TEXT, remarks TEXT,
    extra TEXT, extra_text TEXT, draft INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT, deleted_at TEXT
  );
  CREATE INDEX entry_live_date ON entry(date) WHERE deleted_at IS NULL AND draft = 0;
  CREATE INDEX entry_live_location ON entry(location_id, date) WHERE deleted_at IS NULL AND draft = 0;
  CREATE INDEX entry_live_station ON entry(station_id, date) WHERE deleted_at IS NULL AND draft = 0;
  CREATE TABLE entity (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('person','gang','phone','vehicle','account')), name TEXT NOT NULL, key TEXT NOT NULL,
    alias TEXT, status TEXT, previous_cases INTEGER, review_on TEXT, notes TEXT, protect INTEGER NOT NULL DEFAULT 0, UNIQUE (kind, key)
  );
  CREATE TABLE entry_entity (entry_id INTEGER REFERENCES entry(id), entity_id INTEGER REFERENCES entity(id), role TEXT, alias TEXT, PRIMARY KEY (entry_id, entity_id));
  CREATE INDEX entry_entity_e ON entry_entity(entity_id);
  CREATE TABLE action (
    id INTEGER PRIMARY KEY, entry_id INTEGER NOT NULL REFERENCES entry(id), task TEXT NOT NULL, team_id INTEGER REFERENCES team(id), due TEXT,
    result TEXT CHECK (result IN ('No result','Seizure','Arrest','Prevented')), outcome TEXT, closed_on TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX action_entry ON action(entry_id);
  CREATE VIRTUAL TABLE entry_fts USING fts5(input, tags, remarks, source_code, fir_no, act_section, seized, extra_text, content='entry', content_rowid='id');
  CREATE TRIGGER entry_ai AFTER INSERT ON entry BEGIN
    INSERT INTO entry_fts(rowid, input, tags, remarks, source_code, fir_no, act_section, seized, extra_text) VALUES (new.id, new.input, new.tags, new.remarks, new.source_code, new.fir_no, new.act_section, new.seized, new.extra_text);
  END;
  CREATE TRIGGER entry_au AFTER UPDATE ON entry BEGIN
    INSERT INTO entry_fts(entry_fts, rowid, input, tags, remarks, source_code, fir_no, act_section, seized, extra_text) VALUES ('delete', old.id, old.input, old.tags, old.remarks, old.source_code, old.fir_no, old.act_section, old.seized, old.extra_text);
    INSERT INTO entry_fts(rowid, input, tags, remarks, source_code, fir_no, act_section, seized, extra_text) VALUES (new.id, new.input, new.tags, new.remarks, new.source_code, new.fir_no, new.act_section, new.seized, new.extra_text);
  END;
  CREATE TABLE attachment (id INTEGER PRIMARY KEY, entry_id INTEGER REFERENCES entry(id), name TEXT, mime TEXT, path TEXT);
  CREATE TABLE link (
    a_id INTEGER REFERENCES entry(id), b_id INTEGER REFERENCES entry(id), rule TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'possible' CHECK (status IN ('possible','confirmed','rejected','later')),
    decided_at TEXT, reason TEXT, PRIMARY KEY (a_id, b_id, rule), CHECK (a_id < b_id)
  );
  CREATE INDEX link_b ON link(b_id);
  CREATE TABLE audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL DEFAULT (datetime('now')), action TEXT NOT NULL, entity TEXT, entity_id INTEGER, detail TEXT);
  CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
  CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT, 'audit is append-only'); END;
  CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT);
  INSERT INTO setting VALUES ('idle_minutes','10'), ('classification','RESTRICTED'), ('link_km','0.5'), ('link_days','30'), ('link_min','2'), ('link_rules','person,phone,vehicle,account,gang,location,mo,words,tags,source');
  `,
  [
    seed('category', ['Organised crime', 'Narcotics', 'Extremism and terrorism', 'Law and order', 'Other']),
    seed('mo', ['Concealed in vehicle', 'Courier by bus or train', 'Parcel or post', 'House break-in', 'Extortion call', 'Online fraud', 'Snatching on two-wheeler', 'Arms supply', 'Crowd mobilisation by message']),
    seed('source_type', ['Informer', 'Beat report', 'Seizure memo', 'Open source', 'Other agency', 'Complaint', 'Technical']),
    seed('team', ['Narcotics cell', 'Crime Branch', 'Special Branch', 'STF', 'District intelligence cell']),
    citiesSql()
  ].join('\n'),
  FILES_SQL,
  // ID numbers as a kind of detail. SQLite can't change a CHECK, so both tables are made again and filled from the old ones.
  `CREATE TEMP TABLE ee_old AS SELECT * FROM entry_entity;
  DROP TABLE entry_entity;
  CREATE TABLE entity_new (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('person','gang','phone','vehicle','account','idno')), name TEXT NOT NULL, key TEXT NOT NULL,
    alias TEXT, status TEXT, previous_cases INTEGER, review_on TEXT, notes TEXT, protect INTEGER NOT NULL DEFAULT 0, UNIQUE (kind, key)
  );
  INSERT INTO entity_new SELECT id, kind, name, key, alias, status, previous_cases, review_on, notes, protect FROM entity;
  DROP TABLE entity;
  ALTER TABLE entity_new RENAME TO entity;
  CREATE TABLE entry_entity (entry_id INTEGER REFERENCES entry(id), entity_id INTEGER REFERENCES entity(id), role TEXT, alias TEXT, PRIMARY KEY (entry_id, entity_id));
  INSERT INTO entry_entity SELECT entry_id, entity_id, role, alias FROM ee_old;
  DROP TABLE ee_old;
  CREATE INDEX entry_entity_e ON entry_entity(entity_id);
  UPDATE setting SET value = value || ',idno' WHERE key = 'link_rules';`
]
