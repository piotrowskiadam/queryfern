import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { AppError } from '../errors';
import { DATA_DIR } from '../paths';

export interface BackupResult {
  outputDir: string;
  databasePath: string;
  copied: string[];
  createdAt: string;
}

/**
 * Creates a consistent online backup of the Agency SQLite database using `VACUUM INTO`, plus copies the
 * filesystem cache and favicons when present. Credentials stay encrypted in workspace_credentials; no `.env`
 * or secrets are copied.
 */
export function backupAgencyData(
  db: DatabaseSync,
  outputDirRaw: string,
  options: { dataDir?: string } = {},
): BackupResult {
  if (!outputDirRaw || !outputDirRaw.trim()) {
    throw new AppError(400, 'Provide an output directory for the backup.', 'INVALID_BACKUP_DIR');
  }
  const outputDir = path.resolve(outputDirRaw);
  const dataDir = path.resolve(options.dataDir || DATA_DIR);
  fs.mkdirSync(outputDir, { recursive: true });
  const databasePath = path.join(outputDir, 'agency.sqlite');
  for (const suffix of ['', '-wal', '-shm']) {
    fs.rmSync(`${databasePath}${suffix}`, { force: true });
  }
  const escaped = databasePath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);

  const copied: string[] = [];
  for (const dirName of ['cache', 'favicons']) {
    const source = path.join(dataDir, dirName);
    if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) continue;
    if (path.resolve(source) === path.resolve(path.join(outputDir, dirName))) continue;
    fs.cpSync(source, path.join(outputDir, dirName), { recursive: true });
    copied.push(dirName);
  }
  const createdAt = new Date().toISOString();
  fs.writeFileSync(
    path.join(outputDir, 'backup-manifest.json'),
    JSON.stringify({ formatVersion: 1, createdAt, database: 'agency.sqlite', directories: copied }, null, 2),
    'utf8',
  );
  return { outputDir, databasePath, copied, createdAt };
}

export function validateBackupDatabase(filePath: string): void {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new AppError(400, `Backup file not found: ${resolved}`, 'BACKUP_NOT_FOUND');
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(resolved, { readOnly: true });
    const integrity = db.prepare('PRAGMA integrity_check').get() as { integrity_check?: string } | undefined;
    if (integrity?.integrity_check !== 'ok') {
      throw new Error(`integrity_check returned ${integrity?.integrity_check ?? 'no result'}`);
    }
    const tables = new Set(
      (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((row) => row.name),
    );
    for (const required of ['schema_migrations', 'workspaces', 'users', 'memberships', 'sessions', 'projects', 'reports']) {
      if (!tables.has(required)) throw new Error(`missing table ${required}`);
    }
  } catch (error) {
    throw new AppError(
      400,
      `That file is not a valid Queryfern Agency database backup: ${error instanceof Error ? error.message : String(error)}`,
      'INVALID_BACKUP',
    );
  } finally {
    try {
      db?.close();
    } catch {
      // ignore
    }
  }
}

/**
 * Restores an Agency SQLite backup file into `dbPath`. The caller must stop the server first. Keeps the
 * previous database as `<dbPath>.before-restore-<timestamp>` instead of deleting it.
 */
export function restoreAgencyDatabase(
  dbPathRaw: string,
  backupFilePath: string,
  options: { yes: boolean },
): { restored: boolean; previousBackupPath: string | null } {
  if (!options.yes) {
    throw new AppError(400, 'Restore is destructive. Re-run with --yes after stopping the Agency server.', 'RESTORE_CONFIRMATION_REQUIRED');
  }
  const backupPath = path.resolve(backupFilePath);
  validateBackupDatabase(backupPath);
  const dbPath = path.resolve(dbPathRaw);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  let previousBackupPath: string | null = null;
  if (fs.existsSync(dbPath)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    previousBackupPath = `${dbPath}.before-restore-${stamp}`;
    fs.renameSync(dbPath, previousBackupPath);
  }
  for (const suffix of ['-wal', '-shm']) fs.rmSync(`${dbPath}${suffix}`, { force: true });
  const temp = `${dbPath}.restore-${process.pid}.tmp`;
  fs.copyFileSync(backupPath, temp);
  fs.renameSync(temp, dbPath);
  return { restored: true, previousBackupPath };
}
