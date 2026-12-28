import type { SettingsInfo } from '../../shared/types';
import type { AgencyDatabase } from './db';
import { withAgencyTransaction } from './db';
import { AppError } from '../errors';
import type { ContextCredentials } from '../context';
import { loginFromHeader, maskLogin } from '../config';
import { decryptSecret, encryptSecret } from './crypto';
import { writeAudit } from './audit';

export interface WorkspaceInfo {
  id: string;
  name: string;
  agencyName: string | null;
  budgetCap: number;
  cacheTtlHours: number;
  createdAt: string;
}

export function getWorkspaceInfo(db: AgencyDatabase, workspaceId: string): WorkspaceInfo {
  const row = db
    .prepare(
      `SELECT w.id, w.name, w.created_at, ws.agency_name, ws.budget_cap_usd, ws.cache_ttl_hours
       FROM workspaces w
       LEFT JOIN workspace_settings ws ON ws.workspace_id = w.id
       WHERE w.id = ?`,
    )
    .get(workspaceId) as
    | {
        id: string;
        name: string;
        created_at: string;
        agency_name: string | null;
        budget_cap_usd: number | null;
        cache_ttl_hours: number | null;
      }
    | undefined;
  if (!row) throw new AppError(404, 'Workspace not found.', 'WORKSPACE_NOT_FOUND');
  return {
    id: row.id,
    name: row.name,
    agencyName: row.agency_name ?? null,
    budgetCap: Number(row.budget_cap_usd || 0),
    cacheTtlHours: Number(row.cache_ttl_hours || 168),
    createdAt: row.created_at,
  };
}

export function getWorkspaceSettingsInfo(db: AgencyDatabase, workspaceId: string): SettingsInfo {
  const row = db
    .prepare('SELECT budget_cap_usd, cache_ttl_hours FROM workspace_settings WHERE workspace_id = ?')
    .get(workspaceId) as { budget_cap_usd: number | null; cache_ttl_hours: number | null } | undefined;
  return {
    budgetCap: Number(row?.budget_cap_usd || 0),
    cacheTtlHours: Number(row?.cache_ttl_hours || 168),
  };
}

export function updateWorkspace(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  patch: { name?: unknown; agencyName?: unknown; budgetCap?: unknown; cacheTtlHours?: unknown },
): WorkspaceInfo {
  const current = getWorkspaceInfo(db, workspaceId);
  let nextName = current.name;
  if (patch.name !== undefined) {
    const name = typeof patch.name === 'string' ? patch.name.trim() : '';
    if (!name || name.length > 80) {
      throw new AppError(400, 'Enter a workspace name (up to 80 characters).', 'INVALID_WORKSPACE_NAME');
    }
    nextName = name;
  }
  let nextAgencyName = current.agencyName;
  if (patch.agencyName !== undefined) {
    const value = typeof patch.agencyName === 'string' ? patch.agencyName.trim() : '';
    if (value.length > 120) {
      throw new AppError(400, 'Agency name must be 120 characters or fewer.', 'INVALID_AGENCY_NAME');
    }
    nextAgencyName = value || null;
  }
  let nextBudget = current.budgetCap;
  if (patch.budgetCap !== undefined) {
    const cap = Number(patch.budgetCap);
    if (!Number.isFinite(cap) || cap < 0 || cap > 10_000) {
      throw new AppError(400, 'Budget cap must be between $0 and $10,000. Use 0 to disable the cap.', 'BAD_SETTINGS');
    }
    nextBudget = Number(cap.toFixed(2));
  }
  let nextTtl = current.cacheTtlHours;
  if (patch.cacheTtlHours !== undefined) {
    const ttl = Number(patch.cacheTtlHours);
    if (!Number.isFinite(ttl) || ttl < 1 || ttl > 720) {
      throw new AppError(400, 'Cache lifetime must be between 1 and 720 hours.', 'BAD_SETTINGS');
    }
    nextTtl = Math.round(ttl);
  }
  const now = new Date().toISOString();
  withAgencyTransaction(db, () => {
    db.prepare('UPDATE workspaces SET name = ?, updated_at = ? WHERE id = ?').run(nextName, now, workspaceId);
    db.prepare(
      `INSERT INTO workspace_settings (workspace_id, budget_cap_usd, cache_ttl_hours, agency_name, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(workspace_id) DO UPDATE SET
         budget_cap_usd = excluded.budget_cap_usd,
         cache_ttl_hours = excluded.cache_ttl_hours,
         agency_name = excluded.agency_name,
         updated_at = excluded.updated_at`,
    ).run(workspaceId, nextBudget, nextTtl, nextAgencyName, now);
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'workspace.updated',
      entityType: 'workspace',
      entityId: workspaceId,
    });
  });
  return getWorkspaceInfo(db, workspaceId);
}

export function getWorkspaceCredentials(db: AgencyDatabase, workspaceId: string): ContextCredentials | null {
  const row = db
    .prepare('SELECT ciphertext, iv, auth_tag, key_version FROM workspace_credentials WHERE workspace_id = ?')
    .get(workspaceId) as
    | { ciphertext: string; iv: string; auth_tag: string; key_version: number }
    | undefined;
  if (!row) return null;
  const header = decryptSecret({
    ciphertext: row.ciphertext,
    iv: row.iv,
    authTag: row.auth_tag,
    keyVersion: Number(row.key_version || 1),
  });
  const login = loginFromHeader(header);
  return { header, login, source: 'settings' };
}

export function getWorkspaceCredentialsStatus(
  db: AgencyDatabase,
  workspaceId: string,
): { configured: boolean; source: 'settings' | 'none'; loginMasked: string | null } {
  const row = db
    .prepare('SELECT login_masked FROM workspace_credentials WHERE workspace_id = ?')
    .get(workspaceId) as { login_masked: string | null } | undefined;
  if (!row) return { configured: false, source: 'none', loginMasked: null };
  return { configured: true, source: 'settings', loginMasked: row.login_masked ?? null };
}

export function saveWorkspaceCredentials(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  candidate: { header: string; login: string },
): { loginMasked: string } {
  const secret = encryptSecret(candidate.header);
  const loginMasked = maskLogin(candidate.login) || '•••';
  const now = new Date().toISOString();
  withAgencyTransaction(db, () => {
    db.prepare(
      `INSERT INTO workspace_credentials (workspace_id, ciphertext, iv, auth_tag, key_version, login_masked, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(workspace_id) DO UPDATE SET
         ciphertext = excluded.ciphertext,
         iv = excluded.iv,
         auth_tag = excluded.auth_tag,
         key_version = excluded.key_version,
         login_masked = excluded.login_masked,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`,
    ).run(workspaceId, secret.ciphertext, secret.iv, secret.authTag, secret.keyVersion, loginMasked, actorId, now);
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'credentials.updated',
      entityType: 'workspace',
      entityId: workspaceId,
    });
  });
  return { loginMasked };
}

export function clearWorkspaceCredentials(db: AgencyDatabase, workspaceId: string, actorId: string): void {
  withAgencyTransaction(db, () => {
    db.prepare('DELETE FROM workspace_credentials WHERE workspace_id = ?').run(workspaceId);
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'credentials.cleared',
      entityType: 'workspace',
      entityId: workspaceId,
    });
  });
}
