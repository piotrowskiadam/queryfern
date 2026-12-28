import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR, ensureDataDirs } from '../paths';

export type AgencyDatabase = DatabaseSync;

const MIGRATIONS: Array<{ version: number; sql: string }> = [
  {
    version: 1,
    sql: `
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  password_changed_at TEXT,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  disabled_at TEXT,
  last_login_at TEXT
);

CREATE TABLE memberships (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT,
  ip_hash TEXT,
  user_agent TEXT
);
CREATE INDEX idx_sessions_user ON sessions (user_id);

CREATE TABLE workspace_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  budget_cap_usd REAL NOT NULL DEFAULT 0,
  cache_ttl_hours INTEGER NOT NULL DEFAULT 168,
  agency_name TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE workspace_credentials (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  login_masked TEXT,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  target_domain TEXT,
  default_location_code INTEGER,
  default_language_code TEXT,
  client_label TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (workspace_id, name)
);
CREATE INDEX idx_projects_workspace ON projects (workspace_id, updated_at);

CREATE TABLE project_keywords (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  keyword_key TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  added_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (project_id, keyword_key)
);

CREATE TABLE usage_entries (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  endpoint TEXT NOT NULL,
  label TEXT NOT NULL,
  cost_usd REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_usage_workspace_month ON usage_entries (workspace_id, created_at);

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_hint TEXT NOT NULL,
  password_hash TEXT,
  branding_json TEXT,
  snapshot_json TEXT NOT NULL,
  supersedes_report_id TEXT REFERENCES reports(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT,
  revoked_at TEXT
);
CREATE INDEX idx_reports_workspace_project ON reports (workspace_id, project_id, created_at);

CREATE TABLE report_views (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL,
  viewer_key TEXT
);
CREATE INDEX idx_report_views_report ON report_views (report_id, viewed_at);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_workspace ON audit_log (workspace_id, created_at);
`,
  },
  {
    version: 2,
    sql: `
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_runs_per_day INTEGER NOT NULL DEFAULT 1;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_hour_utc INTEGER NOT NULL DEFAULT 3;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_include_serp INTEGER NOT NULL DEFAULT 1;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_location_code INTEGER NOT NULL DEFAULT 2840;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_language_code TEXT NOT NULL DEFAULT 'en';
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_set_at TEXT;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_last_run_at TEXT;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_last_status TEXT;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_last_message TEXT;
ALTER TABLE workspace_settings ADD COLUMN refresh_schedule_last_summary_json TEXT;
`,
  },
  {
    version: 3,
    sql: `
CREATE TABLE project_refresh_schedules (
  project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0,
  runs_per_day INTEGER NOT NULL DEFAULT 1,
  hour_utc INTEGER NOT NULL DEFAULT 3,
  include_serp INTEGER NOT NULL DEFAULT 1,
  location_code INTEGER NOT NULL DEFAULT 2840,
  language_code TEXT NOT NULL DEFAULT 'en',
  set_at TEXT,
  last_run_at TEXT,
  last_status TEXT,
  last_message TEXT,
  last_summary_json TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_project_schedules_workspace ON project_refresh_schedules (workspace_id, enabled);
`,
  },
  {
    version: 4,
    sql: `
ALTER TABLE workspace_settings ADD COLUMN logo_mime TEXT;
ALTER TABLE workspace_settings ADD COLUMN logo_data TEXT;
ALTER TABLE workspace_settings ADD COLUMN logo_updated_at TEXT;
`,
  },
];

export function openAgencyDatabase(dbPath = path.join(DATA_DIR, 'agency.sqlite')): AgencyDatabase {
  if (dbPath !== ':memory:') {
    ensureDataDirs();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  migrateAgencyDatabase(db);
  return db;
}

export function migrateAgencyDatabase(db: AgencyDatabase): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL
  );`);
  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>;
  const applied = new Set(appliedRows.map((row) => Number(row.version)));
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(migration.sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(migration.version, new Date().toISOString());
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback failure
      }
      throw error;
    }
  }
}

export function withAgencyTransaction<T>(db: AgencyDatabase, callback: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw error;
  }
}
