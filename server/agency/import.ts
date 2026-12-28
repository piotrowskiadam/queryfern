import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import type { KeywordList } from '../../shared/types';
import { AppError } from '../errors';
import { sanitizeKeywords } from '../store';
import { normalizeTargetDomain } from '../domains';
import { credentialFromLoginPassword, normalizeCredential } from '../config';
import { writeAudit } from './audit';
import { withAgencyTransaction, type AgencyDatabase } from './db';
import { getWorkspaceCredentials, saveWorkspaceCredentials } from './workspace';

export interface FreelancerImportSummary {
  workspaceId: string;
  projectsImported: number;
  projectsSkipped: number;
  keywordsImported: number;
  credentialsImported: boolean;
  credentialsSkipped: boolean;
  warnings: string[];
}

export function resolveImportWorkspace(db: AgencyDatabase, workspaceId?: string): string {
  if (workspaceId) {
    const row = db.prepare('SELECT id FROM workspaces WHERE id = ?').get(workspaceId) as { id: string } | undefined;
    if (!row) throw new AppError(404, `Workspace ${workspaceId} was not found.`, 'WORKSPACE_NOT_FOUND');
    return row.id;
  }
  const row = db.prepare('SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1').get() as { id: string } | undefined;
  if (!row) {
    throw new AppError(
      400,
      'No Agency workspace exists yet. Complete first-run setup in the browser (or create an owner) before importing Freelancer data.',
      'WORKSPACE_NOT_FOUND',
    );
  }
  return row.id;
}

export function resolveImportActor(db: AgencyDatabase, workspaceId: string, actorId?: string): string {
  if (actorId) {
    const row = db
      .prepare('SELECT user_id FROM memberships WHERE workspace_id = ? AND user_id = ?')
      .get(workspaceId, actorId) as { user_id: string } | undefined;
    if (!row) throw new AppError(404, `User ${actorId} is not a member of this workspace.`, 'USER_NOT_FOUND');
    return row.user_id;
  }
  const row = db
    .prepare(
      `SELECT m.user_id FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.workspace_id = ? AND m.role = 'admin' AND u.disabled_at IS NULL
       ORDER BY m.created_at ASC LIMIT 1`,
    )
    .get(workspaceId) as { user_id: string } | undefined;
  if (!row) throw new AppError(400, 'No active admin exists in the workspace for the audit trail.', 'NO_ADMIN');
  return row.user_id;
}

interface RawFreelancerListsFile {
  lists?: unknown;
}

/** Reads a Freelancer `.data/lists.json` file without touching or modifying it. */
export function readFreelancerLists(dataDir: string): { lists: KeywordList[]; warnings: string[] } {
  const file = path.join(path.resolve(dataDir), 'lists.json');
  if (!fs.existsSync(file)) {
    throw new AppError(400, `Freelancer data file not found: ${file}`, 'FREELANCER_DATA_NOT_FOUND');
  }
  let parsed: RawFreelancerListsFile;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as RawFreelancerListsFile;
  } catch (error) {
    throw new AppError(400, `Could not read ${file}: ${error instanceof Error ? error.message : String(error)}`, 'FREELANCER_DATA_INVALID');
  }
  if (!Array.isArray(parsed?.lists)) {
    throw new AppError(400, `${file} does not contain a lists array.`, 'FREELANCER_DATA_INVALID');
  }
  const warnings: string[] = [];
  const lists: KeywordList[] = [];
  const seen = new Set<string>();
  for (const [index, raw] of parsed.lists.entries()) {
    if (!raw || typeof raw !== 'object') {
      warnings.push(`Skipped list #${index + 1}: not an object.`);
      continue;
    }
    const item = raw as Partial<KeywordList>;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > 80) {
      warnings.push(`Skipped list #${index + 1}: missing or invalid name.`);
      continue;
    }
    if (seen.has(name.toLowerCase())) {
      warnings.push(`Skipped duplicate list name “${name}”.`);
      continue;
    }
    seen.add(name.toLowerCase());
    const rawKeywords = sanitizeKeywords(item.keywords);
    const keywords = rawKeywords.slice(0, 100);
    if (rawKeywords.length > keywords.length) {
      warnings.push(`List “${name}” has ${rawKeywords.length} keywords; kept the first 100 (Agency limit).`);
    }
    const rawDescription = typeof item.description === 'string' ? item.description.trim() : '';
    const description = rawDescription.slice(0, 240);
    if (rawDescription.length > description.length) {
      warnings.push(`List “${name}” description was truncated to 240 characters.`);
    }
    let targetDomain: string | null = null;
    if (typeof item.targetDomain === 'string' && item.targetDomain.trim()) {
      targetDomain = normalizeTargetDomain(item.targetDomain);
      if (!targetDomain) warnings.push(`List “${name}”: ignored invalid tracked domain.`);
    }
    const now = new Date().toISOString();
    const createdAt = typeof item.createdAt === 'string' && Number.isFinite(Date.parse(item.createdAt)) ? item.createdAt : now;
    const updatedAt = typeof item.updatedAt === 'string' && Number.isFinite(Date.parse(item.updatedAt)) ? item.updatedAt : createdAt;
    const id = typeof item.id === 'string' && /^lst_[a-zA-Z0-9_-]+$/.test(item.id) ? item.id : `lst_${crypto.randomBytes(5).toString('hex')}`;
    lists.push({ id, name, description, keywords, createdAt, updatedAt, targetDomain });
  }
  return { lists, warnings };
}

/** Reads Freelancer DataForSEO credentials from settings.json or .env without logging/returning them to output. */
export function readFreelancerCredentials(dataDir: string): { header: string; login: string } | null {
  const dir = path.resolve(dataDir);
  const settingsFile = path.join(dir, 'settings.json');
  if (fs.existsSync(settingsFile)) {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) as { apiKey?: unknown };
      if (typeof settings.apiKey === 'string' && settings.apiKey.trim()) {
        try {
          return normalizeCredential(settings.apiKey);
        } catch {
          // Fall back to environment credentials if the stored key is malformed.
        }
      }
    } catch {
      // Ignore unreadable settings and try .env.
    }
  }
  const envFile = path.join(dir, '.env');
  if (!fs.existsSync(envFile)) return null;
  try {
    const env = dotenv.parse(fs.readFileSync(envFile, 'utf8'));
    if (env.DATAFORSEO_API_KEY && env.DATAFORSEO_API_KEY.trim()) {
      try {
        return normalizeCredential(env.DATAFORSEO_API_KEY);
      } catch {
        // try login/password below
      }
    }
    if (env.DATAFORSEO_LOGIN && env.DATAFORSEO_PASSWORD) {
      return credentialFromLoginPassword(env.DATAFORSEO_LOGIN, env.DATAFORSEO_PASSWORD);
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Imports Freelancer keyword lists (and optionally encrypted DataForSEO credentials) into the first Agency
 * workspace. Idempotent: existing projects with the same name (case-insensitive) are skipped; credentials are
 * only replaced with `replaceCredentials: true`. The Freelancer data directory is only read, never modified.
 */
export function importFreelancerData(
  db: AgencyDatabase,
  input: {
    dataDir: string;
    workspaceId?: string;
    actorId?: string;
    importCredentials?: boolean;
    replaceCredentials?: boolean;
  },
): FreelancerImportSummary {
  if (!input.dataDir || !input.dataDir.trim()) {
    throw new AppError(400, 'Provide the path to a Freelancer .data directory.', 'FREELANCER_DATA_NOT_FOUND');
  }
  const dataDir = path.resolve(input.dataDir);
  if (!fs.existsSync(dataDir) || !fs.statSync(dataDir).isDirectory()) {
    throw new AppError(400, `Freelancer data directory not found: ${dataDir}`, 'FREELANCER_DATA_NOT_FOUND');
  }
  const workspaceId = resolveImportWorkspace(db, input.workspaceId);
  const actorId = resolveImportActor(db, workspaceId, input.actorId);
  const { lists, warnings } = readFreelancerLists(dataDir);
  const now = new Date().toISOString();

  let projectsImported = 0;
  let projectsSkipped = 0;
  let keywordsImported = 0;
  let credentialsImported = false;
  let credentialsSkipped = false;

  withAgencyTransaction(db, () => {
    const existing = db.prepare('SELECT id, name FROM projects WHERE workspace_id = ?').all(workspaceId) as Array<{
      id: string;
      name: string;
    }>;
    const existingNames = new Set(existing.map((row) => row.name.trim().toLowerCase()));
    const existingIds = new Set(existing.map((row) => row.id));
    const insertProject = db.prepare(
      `INSERT INTO projects (id, workspace_id, name, description, target_domain, default_location_code, default_language_code,
        client_label, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`,
    );
    const insertKeyword = db.prepare(
      `INSERT INTO project_keywords (project_id, keyword, keyword_key, sort_order, added_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );

    for (const list of lists) {
      const key = list.name.trim().toLowerCase();
      if (existingNames.has(key)) {
        projectsSkipped += 1;
        continue;
      }
      let id = list.id;
      while (existingIds.has(id)) id = `lst_${crypto.randomBytes(5).toString('hex')}`;
      existingIds.add(id);
      existingNames.add(key);
      insertProject.run(id, workspaceId, list.name, list.description, list.targetDomain, actorId, list.createdAt, list.updatedAt);
      list.keywords.forEach((keyword, index) => {
        insertKeyword.run(id, keyword, keyword.toLowerCase(), index, actorId, list.createdAt);
      });
      projectsImported += 1;
      keywordsImported += list.keywords.length;
    }

  });

  // Credentials saving manages its own transaction, so it runs after the project import transaction.
  if (input.importCredentials) {
    const hasCredentials = getWorkspaceCredentials(db, workspaceId) !== null;
    if (hasCredentials && !input.replaceCredentials) {
      credentialsSkipped = true;
      warnings.push('Workspace already has DataForSEO credentials; skipped import (pass --replace-credentials to overwrite).');
    } else {
      const candidate = readFreelancerCredentials(dataDir);
      if (!candidate) {
        warnings.push('No DataForSEO credentials found in settings.json or .env of the Freelancer data directory.');
      } else {
        try {
          saveWorkspaceCredentials(db, workspaceId, actorId, candidate);
          credentialsImported = true;
        } catch (error) {
          warnings.push(`Could not import DataForSEO credentials: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  }

  if (projectsImported > 0 || credentialsImported) {
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'workspace.imported',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: {
        source: 'freelancer',
        projectsImported,
        projectsSkipped,
        keywordsImported,
        credentialsImported,
        importedAt: now,
      },
    });
  }

  return { workspaceId, projectsImported, projectsSkipped, keywordsImported, credentialsImported, credentialsSkipped, warnings };
}
