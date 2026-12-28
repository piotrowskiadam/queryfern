import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { openAgencyDatabase } from '../agency/db';
import { createWorkspaceWithOwner, findUserByEmail, getMembershipForUser } from '../agency/users';
import { importFreelancerData, readFreelancerCredentials, readFreelancerLists } from '../agency/import';
import { backupAgencyData, restoreAgencyDatabase, validateBackupDatabase } from '../agency/operations';
import { createAgencyProjectStore } from '../agency/stores';
import { getWorkspaceCredentials } from '../agency/workspace';

const ORIGINAL_ENCRYPTION_KEY = process.env.QUERYFERN_ENCRYPTION_KEY;
const tempDirs: string[] = [];

function makeTempDir(prefix = 'qf-agency-ops-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  if (ORIGINAL_ENCRYPTION_KEY === undefined) delete process.env.QUERYFERN_ENCRYPTION_KEY;
  else process.env.QUERYFERN_ENCRYPTION_KEY = ORIGINAL_ENCRYPTION_KEY;
});

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

describe('Agency Freelancer import', () => {
  it('imports lists/projects, preserves timestamps and domains, encrypts credentials, audits, and is idempotent', async () => {
    process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString('base64');
    const db = openAgencyDatabase(':memory:');
    const created = await createWorkspaceWithOwner(db, {
      workspaceName: 'Agency Import',
      name: 'Owner',
      email: 'owner@example.com',
      password: 'owner password 12345',
    });

    const dataDir = makeTempDir('qf-freelancer-data-');
    const listsPayload = {
      lists: [
        {
          id: 'lst_freelance1',
          name: 'Client One',
          description: 'Content sprint',
          keywords: ['seo tools', 'keyword research', 'SEO TOOLS'],
          targetDomain: 'example.com',
          createdAt: '2025-01-02T03:04:05.000Z',
          updatedAt: '2025-02-03T04:05:06.000Z',
        },
        {
          id: 'lst_freelance2',
          name: 'Client Two',
          description: '',
          keywords: ['local seo'],
          targetDomain: null,
          createdAt: '2025-03-01T00:00:00.000Z',
          updatedAt: '2025-03-02T00:00:00.000Z',
        },
      ],
    };
    const listsJson = JSON.stringify(listsPayload, null, 2);
    fs.writeFileSync(path.join(dataDir, 'lists.json'), listsJson);
    fs.writeFileSync(
      path.join(dataDir, 'settings.json'),
      JSON.stringify({ apiKey: Buffer.from('import@example.com:super-secret-import').toString('base64') }),
    );
    fs.mkdirSync(path.join(dataDir, 'cache'));
    fs.writeFileSync(path.join(dataDir, 'cache', 'ignored.json'), '{}');

    const parsed = readFreelancerLists(dataDir);
    expect(parsed.lists).toHaveLength(2);
    expect(parsed.warnings).toEqual([]);
    const creds = readFreelancerCredentials(dataDir);
    expect(creds?.login).toBe('import@example.com');

    const first = importFreelancerData(db, { dataDir, importCredentials: true });
    expect(first).toMatchObject({
      workspaceId: created.workspaceId,
      projectsImported: 2,
      projectsSkipped: 0,
      keywordsImported: 3,
      credentialsImported: true,
      credentialsSkipped: false,
    });
    expect(first.warnings).toEqual([]);

    const projects = db
      .prepare('SELECT id, name, description, target_domain, created_at, updated_at FROM projects WHERE workspace_id = ? ORDER BY name')
      .all(created.workspaceId) as Array<Record<string, string | null>>;
    expect(projects).toHaveLength(2);
    expect(projects[0]).toMatchObject({
      name: 'Client One',
      description: 'Content sprint',
      target_domain: 'example.com',
      created_at: '2025-01-02T03:04:05.000Z',
      updated_at: '2025-02-03T04:05:06.000Z',
    });
    expect(projects[1]).toMatchObject({ name: 'Client Two', target_domain: null });
    const keywords = db
      .prepare('SELECT keyword FROM project_keywords WHERE project_id = ? ORDER BY sort_order')
      .all(projects[0].id as string) as Array<{ keyword: string }>;
    expect(keywords.map((row) => row.keyword)).toEqual(['seo tools', 'keyword research']);

    const stored = getWorkspaceCredentials(db, created.workspaceId);
    expect(stored?.login).toBe('import@example.com');
    expect(Buffer.from(stored!.header, 'base64').toString('utf8')).toBe('import@example.com:super-secret-import');
    const credentialRow = db
      .prepare('SELECT ciphertext, login_masked FROM workspace_credentials WHERE workspace_id = ?')
      .get(created.workspaceId) as { ciphertext: string; login_masked: string };
    expect(credentialRow.ciphertext).not.toContain('super-secret-import');
    expect(credentialRow.login_masked).not.toContain('import@');

    const audit = db.prepare('SELECT action, metadata_json FROM audit_log WHERE workspace_id = ? AND action = ?').get(
      created.workspaceId,
      'workspace.imported',
    ) as { action: string; metadata_json: string };
    expect(audit.metadata_json).toContain('"projectsImported":2');
    expect(audit.metadata_json).not.toContain('super-secret-import');

    const sourceListsAfter = fs.readFileSync(path.join(dataDir, 'lists.json'), 'utf8');
    expect(sourceListsAfter).toBe(listsJson);

    const second = importFreelancerData(db, { dataDir, importCredentials: true });
    expect(second).toMatchObject({
      projectsImported: 0,
      projectsSkipped: 2,
      keywordsImported: 0,
      credentialsImported: false,
      credentialsSkipped: true,
    });
    expect(second.warnings.join(' ')).toContain('already has DataForSEO credentials');
    expect(db.prepare('SELECT COUNT(*) AS count FROM projects WHERE workspace_id = ?').get(created.workspaceId)).toEqual({ count: 2 });
  });

  it('reads credentials from .env as fallback and reports missing workspaces clearly', async () => {
    const dataDir = makeTempDir('qf-freelancer-env-');
    fs.writeFileSync(path.join(dataDir, 'lists.json'), JSON.stringify({ lists: [] }));
    fs.writeFileSync(path.join(dataDir, '.env'), 'DATAFORSEO_LOGIN=env@example.com\nDATAFORSEO_PASSWORD=env-password-123\n');
    const creds = readFreelancerCredentials(dataDir);
    expect(creds?.login).toBe('env@example.com');
    expect(Buffer.from(creds!.header, 'base64').toString('utf8')).toBe('env@example.com:env-password-123');

    process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 6).toString('base64');
    const db = openAgencyDatabase(':memory:');
    expect(() => importFreelancerData(db, { dataDir })).toThrow(/No Agency workspace exists yet/);

    const created = await createWorkspaceWithOwner(db, {
      workspaceName: 'Env Agency',
      name: 'Owner',
      email: 'env-owner@example.com',
      password: 'env owner password 123',
    });
    const summary = importFreelancerData(db, { dataDir, importCredentials: true });
    expect(summary.projectsImported).toBe(0);
    expect(summary.credentialsImported).toBe(true);
    const stored = getWorkspaceCredentials(db, created.workspaceId);
    expect(Buffer.from(stored!.header, 'base64').toString()).toBe('env@example.com:env-password-123');
    const owner = findUserByEmail(db, 'env-owner@example.com')!;
    expect(getMembershipForUser(db, owner.id)?.workspaceId).toBe(created.workspaceId);
  });
});

describe('Agency backup and restore operations', () => {
  it('creates an online SQLite backup with cache/favicons and restores it while keeping the previous DB', async () => {
    process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const root = makeTempDir('qf-agency-backup-');
    const dataDir = path.join(root, 'data');
    const dbPath = path.join(dataDir, 'agency.sqlite');
    const db = openAgencyDatabase(dbPath);
    const created = await createWorkspaceWithOwner(db, {
      workspaceName: 'Backup Agency',
      name: 'Owner',
      email: 'backup@example.com',
      password: 'backup owner password 1',
    });
    const store = createAgencyProjectStore(db, created.workspaceId, created.userId);
    store.createKeywordList({ name: 'Backed up project', description: 'keep me', keywords: ['seo tools'], targetDomain: 'example.com' });
    fs.mkdirSync(path.join(dataDir, 'cache'), { recursive: true });
    fs.mkdirSync(path.join(dataDir, 'favicons'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'cache', 'entry.json'), '{"cachedAt":"2025-01-01","value":1}');
    fs.writeFileSync(path.join(dataDir, 'favicons', 'icon.bin'), 'icon');

    const outputDir = path.join(root, 'backup');
    const result = backupAgencyData(db, outputDir, { dataDir });
    expect(result.outputDir).toBe(outputDir);
    expect(result.copied.sort()).toEqual(['cache', 'favicons']);
    expect(fs.existsSync(path.join(outputDir, 'agency.sqlite'))).toBe(true);
    expect(fs.existsSync(path.join(outputDir, 'backup-manifest.json'))).toBe(true);
    expect(fs.readFileSync(path.join(outputDir, 'cache', 'entry.json'), 'utf8')).toContain('2025-01-01');
    expect(fs.readFileSync(path.join(outputDir, 'backup-manifest.json'), 'utf8')).not.toContain('backup@example.com');
    validateBackupDatabase(path.join(outputDir, 'agency.sqlite'));
    db.close();

    // Destructive restore must require --yes.
    expect(() => restoreAgencyDatabase(dbPath, path.join(outputDir, 'agency.sqlite'), { yes: false })).toThrow(/destructive/);

    // Simulate data loss after the backup, then restore.
    fs.rmSync(dbPath, { force: true });
    const restored = restoreAgencyDatabase(dbPath, path.join(outputDir, 'agency.sqlite'), { yes: true });
    expect(restored.restored).toBe(true);
    expect(restored.previousBackupPath).toBeNull();
    const reopened = openAgencyDatabase(dbPath);
    expect(reopened.prepare('SELECT COUNT(*) AS count FROM projects').get()).toEqual({ count: 1 });
    expect(reopened.prepare('SELECT COUNT(*) AS count FROM users').get()).toEqual({ count: 1 });

    const secondRestore = restoreAgencyDatabase(dbPath, path.join(outputDir, 'agency.sqlite'), { yes: true });
    expect(secondRestore.previousBackupPath).toBeTruthy();
    expect(fs.existsSync(secondRestore.previousBackupPath!)).toBe(true);
    reopened.close();

    const badFile = path.join(root, 'not-a-db.sqlite');
    fs.writeFileSync(badFile, 'not sqlite');
    expect(() => validateBackupDatabase(badFile)).toThrow(/not a valid Queryfern Agency database backup/);
    expect(() => restoreAgencyDatabase(dbPath, path.join(root, 'missing.sqlite'), { yes: true })).toThrow(/Backup file not found/);
  });
});
