import crypto from 'node:crypto';
import type { AgencyDatabase } from './db';
import { withAgencyTransaction } from './db';
import { AppError } from '../errors';
import { hashPassword, verifyPassword, generateStrongTemporaryPassword } from './crypto';
import { writeAudit } from './audit';

export type AgencyRole = 'admin' | 'editor';

export interface AgencyUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  must_change_password: number;
  password_changed_at: string | null;
  failed_login_count: number;
  locked_until: string | null;
  created_at: string;
  updated_at: string;
  disabled_at: string | null;
  last_login_at: string | null;
}

export interface AgencyUserPublic {
  id: string;
  email: string;
  name: string;
  role: AgencyRole;
  mustChangePassword: boolean;
  disabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface WorkspaceMembership {
  workspaceId: string;
  workspaceName: string;
  agencyName: string | null;
  role: AgencyRole;
  budgetCap: number;
  cacheTtlHours: number;
  createdAt: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MINUTES = 15;

export function normalizeEmail(raw: unknown): string {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    throw new AppError(400, 'Enter a valid email address.', 'INVALID_EMAIL');
  }
  return email;
}

export function normalizeUserName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!name || name.length > 80) {
    throw new AppError(400, 'Enter a name (up to 80 characters).', 'INVALID_NAME');
  }
  return name;
}

export function validatePassword(raw: unknown): string {
  const password = typeof raw === 'string' ? raw : '';
  if (password.length < 12 || password.length > 200) {
    throw new AppError(400, 'Passwords must be between 12 and 200 characters.', 'WEAK_PASSWORD');
  }
  return password;
}

export function normalizeRole(raw: unknown, fallback: AgencyRole = 'editor'): AgencyRole {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (raw === 'admin' || raw === 'editor') return raw;
  throw new AppError(400, 'Role must be either admin or editor.', 'INVALID_ROLE');
}

function mapPublicMember(row: AgencyUserRow & { role: AgencyRole }): AgencyUserPublic {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    mustChangePassword: Boolean(row.must_change_password),
    disabled: Boolean(row.disabled_at),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

export function countUsers(db: AgencyDatabase): number {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count?: number } | undefined;
  return Number(row?.count || 0);
}

export function findUserByEmail(db: AgencyDatabase, email: string): AgencyUserRow | null {
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase()) as AgencyUserRow | undefined;
  return row ?? null;
}

export function findUserById(db: AgencyDatabase, id: string): AgencyUserRow | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as AgencyUserRow | undefined;
  return row ?? null;
}

export function getMembershipForUser(db: AgencyDatabase, userId: string): WorkspaceMembership | null {
  const row = db
    .prepare(
      `SELECT m.workspace_id, m.role, m.created_at AS membership_created_at,
              w.name AS workspace_name,
              ws.agency_name, ws.budget_cap_usd, ws.cache_ttl_hours
       FROM memberships m
       JOIN workspaces w ON w.id = m.workspace_id
       LEFT JOIN workspace_settings ws ON ws.workspace_id = m.workspace_id
       WHERE m.user_id = ?
       ORDER BY m.created_at ASC
       LIMIT 1`,
    )
    .get(userId) as
    | {
        workspace_id: string;
        role: AgencyRole;
        membership_created_at: string;
        workspace_name: string;
        agency_name: string | null;
        budget_cap_usd: number | null;
        cache_ttl_hours: number | null;
      }
    | undefined;
  if (!row) return null;
  return {
    workspaceId: row.workspace_id,
    workspaceName: row.workspace_name,
    agencyName: row.agency_name ?? null,
    role: row.role,
    budgetCap: Number(row.budget_cap_usd || 0),
    cacheTtlHours: Number(row.cache_ttl_hours || 168),
    createdAt: row.membership_created_at,
  };
}

export function getPublicMember(db: AgencyDatabase, workspaceId: string, userId: string): AgencyUserPublic | null {
  const row = db
    .prepare(
      `SELECT u.*, m.role
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       WHERE m.workspace_id = ? AND u.id = ?`,
    )
    .get(workspaceId, userId) as (AgencyUserRow & { role: AgencyRole }) | undefined;
  return row ? mapPublicMember(row) : null;
}

export function listMembers(db: AgencyDatabase, workspaceId: string): AgencyUserPublic[] {
  const rows = db
    .prepare(
      `SELECT u.*, m.role
       FROM users u
       JOIN memberships m ON m.user_id = u.id
       WHERE m.workspace_id = ?
       ORDER BY m.created_at ASC`,
    )
    .all(workspaceId) as unknown as Array<AgencyUserRow & { role: AgencyRole }>;
  return rows.map(mapPublicMember);
}

function activeAdminCount(db: AgencyDatabase, workspaceId: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.workspace_id = ? AND m.role = 'admin' AND u.disabled_at IS NULL`,
    )
    .get(workspaceId) as { count?: number } | undefined;
  return Number(row?.count || 0);
}

export async function createWorkspaceWithOwner(
  db: AgencyDatabase,
  input: { workspaceName: unknown; name: unknown; email: unknown; password: unknown },
): Promise<{ workspaceId: string; userId: string; email: string; name: string }> {
  const workspaceName = typeof input.workspaceName === 'string' ? input.workspaceName.trim() : '';
  if (!workspaceName || workspaceName.length > 80) {
    throw new AppError(400, 'Enter a workspace name (up to 80 characters).', 'INVALID_WORKSPACE_NAME');
  }
  const name = normalizeUserName(input.name);
  const email = normalizeEmail(input.email);
  const password = validatePassword(input.password);
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();
  const workspaceId = `ws_${crypto.randomBytes(6).toString('hex')}`;
  const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;

  return withAgencyTransaction(db, () => {
    if (countUsers(db) > 0) {
      throw new AppError(409, 'Queryfern Agency is already set up. Sign in instead.', 'ALREADY_SETUP');
    }
    db.prepare('INSERT INTO workspaces (id, name, slug, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
      workspaceId,
      workspaceName,
      null,
      now,
      now,
    );
    db.prepare(
      'INSERT INTO workspace_settings (workspace_id, budget_cap_usd, cache_ttl_hours, agency_name, updated_at) VALUES (?, 0, 168, ?, ?)',
    ).run(workspaceId, workspaceName, now);
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, must_change_password, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
    ).run(userId, email, name, passwordHash, now, now);
    db.prepare('INSERT INTO memberships (workspace_id, user_id, role, created_at) VALUES (?, ?, ?, ?)').run(
      workspaceId,
      userId,
      'admin',
      now,
    );
    writeAudit(db, { workspaceId, userId, action: 'workspace.setup', entityType: 'workspace', entityId: workspaceId });
    return { workspaceId, userId, email, name };
  });
}

let dummyPasswordHash: Promise<string> | null = null;

async function getDummyHash(): Promise<string> {
  if (!dummyPasswordHash) dummyPasswordHash = hashPassword('queryfern-dummy-password-not-used');
  return dummyPasswordHash;
}

function recordFailedLogin(db: AgencyDatabase, userId: string): void {
  const user = findUserById(db, userId);
  if (!user) return;
  const nextCount = Number(user.failed_login_count || 0) + 1;
  const lockUntil =
    nextCount >= LOCKOUT_THRESHOLD ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000).toISOString() : null;
  db.prepare(
    'UPDATE users SET failed_login_count = ?, locked_until = COALESCE(?, locked_until), updated_at = ? WHERE id = ?',
  ).run(nextCount, lockUntil, new Date().toISOString(), userId);
}

function clearFailedLogin(db: AgencyDatabase, userId: string): void {
  db.prepare(
    'UPDATE users SET failed_login_count = 0, locked_until = NULL, updated_at = ? WHERE id = ?',
  ).run(new Date().toISOString(), userId);
}

export async function authenticateUser(
  db: AgencyDatabase,
  input: { email: unknown; password: unknown },
): Promise<{ user: AgencyUserRow; membership: WorkspaceMembership }> {
  const emailRaw = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const user = emailRaw ? findUserByEmail(db, emailRaw) : null;
  if (!user) {
    await verifyPassword(password || 'missing-password', await getDummyHash());
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }
  if (user.disabled_at) {
    await verifyPassword(password || 'missing-password', await getDummyHash());
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }
  if (user.locked_until) {
    const lockedUntilMs = Date.parse(user.locked_until);
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now()) {
      throw new AppError(
        429,
        `Too many failed sign-in attempts. Try again in about ${Math.max(1, Math.ceil((lockedUntilMs - Date.now()) / 60_000))} minute(s).`,
        'ACCOUNT_LOCKED',
      );
    }
    clearFailedLogin(db, user.id);
  }
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    recordFailedLogin(db, user.id);
    const membership = getMembershipForUser(db, user.id);
    if (membership) {
      writeAudit(db, {
        workspaceId: membership.workspaceId,
        userId: user.id,
        action: 'auth.login.failed',
        entityType: 'user',
        entityId: user.id,
      });
    }
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }
  const membership = getMembershipForUser(db, user.id);
  if (!membership) {
    throw new AppError(403, 'This account is not assigned to a workspace.', 'NO_WORKSPACE');
  }
  clearFailedLogin(db, user.id);
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, user.id);
  writeAudit(db, {
    workspaceId: membership.workspaceId,
    userId: user.id,
    action: 'auth.login.success',
    entityType: 'user',
    entityId: user.id,
  });
  return { user, membership };
}

export async function createMember(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  input: { email: unknown; name: unknown; role?: unknown; password?: unknown },
): Promise<{ user: AgencyUserPublic; temporaryPassword: string | null }> {
  const email = normalizeEmail(input.email);
  const name = normalizeUserName(input.name);
  const role = normalizeRole(input.role);
  const generated = input.password === undefined || input.password === null || input.password === '';
  const temporaryPassword = generated ? generateStrongTemporaryPassword() : validatePassword(input.password);
  const passwordHash = await hashPassword(temporaryPassword);
  const now = new Date().toISOString();
  const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;

  return withAgencyTransaction(db, () => {
    if (findUserByEmail(db, email)) {
      throw new AppError(409, 'A user with that email already exists.', 'EMAIL_EXISTS');
    }
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, must_change_password, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
    ).run(userId, email, name, passwordHash, now, now);
    db.prepare('INSERT INTO memberships (workspace_id, user_id, role, created_at) VALUES (?, ?, ?, ?)').run(
      workspaceId,
      userId,
      role,
      now,
    );
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'user.created',
      entityType: 'user',
      entityId: userId,
      metadata: { email, role },
    });
    const member = getPublicMember(db, workspaceId, userId);
    if (!member) throw new AppError(500, 'Could not create the user.', 'USER_CREATE_FAILED');
    return { user: member, temporaryPassword: generated ? temporaryPassword : null };
  });
}

export async function resetMemberPassword(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  targetUserId: string,
  passwordRaw?: unknown,
): Promise<{ user: AgencyUserPublic; temporaryPassword: string | null }> {
  const target = getPublicMember(db, workspaceId, targetUserId);
  if (!target) throw new AppError(404, 'User not found in this workspace.', 'USER_NOT_FOUND');
  const generated = passwordRaw === undefined || passwordRaw === null || passwordRaw === '';
  const temporaryPassword = generated ? generateStrongTemporaryPassword() : validatePassword(passwordRaw);
  const passwordHash = await hashPassword(temporaryPassword);
  const now = new Date().toISOString();

  return withAgencyTransaction(db, () => {
    db.prepare(
      `UPDATE users
       SET password_hash = ?, must_change_password = 1, failed_login_count = 0, locked_until = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(passwordHash, now, targetUserId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetUserId);
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'user.password_reset',
      entityType: 'user',
      entityId: targetUserId,
    });
    const member = getPublicMember(db, workspaceId, targetUserId);
    if (!member) throw new AppError(404, 'User not found in this workspace.', 'USER_NOT_FOUND');
    return { user: member, temporaryPassword: generated ? temporaryPassword : null };
  });
}

export async function changeOwnPassword(
  db: AgencyDatabase,
  userId: string,
  sessionId: string,
  currentPassword: unknown,
  newPasswordRaw: unknown,
): Promise<void> {
  const user = findUserById(db, userId);
  if (!user) throw new AppError(401, 'Sign in to continue.', 'UNAUTHENTICATED');
  const current = typeof currentPassword === 'string' ? currentPassword : '';
  const valid = await verifyPassword(current, user.password_hash);
  if (!valid) throw new AppError(400, 'Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  const nextPassword = validatePassword(newPasswordRaw);
  if (nextPassword === current) {
    throw new AppError(400, 'Choose a password that is different from the current one.', 'PASSWORD_UNCHANGED');
  }
  const passwordHash = await hashPassword(nextPassword);
  const now = new Date().toISOString();
  const membership = getMembershipForUser(db, userId);

  withAgencyTransaction(db, () => {
    db.prepare(
      `UPDATE users
       SET password_hash = ?, must_change_password = 0, password_changed_at = ?, failed_login_count = 0, locked_until = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(passwordHash, now, now, userId);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').run(userId, sessionId);
    if (membership) {
      writeAudit(db, {
        workspaceId: membership.workspaceId,
        userId,
        action: 'auth.password.changed',
        entityType: 'user',
        entityId: userId,
      });
    }
  });
}

export function updateMember(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  targetUserId: string,
  patch: { role?: unknown; disabled?: unknown },
): AgencyUserPublic {
  const target = getPublicMember(db, workspaceId, targetUserId);
  if (!target) throw new AppError(404, 'User not found in this workspace.', 'USER_NOT_FOUND');
  const nextRole = patch.role !== undefined ? normalizeRole(patch.role) : target.role;
  const nextDisabled = patch.disabled !== undefined ? Boolean(patch.disabled) : target.disabled;

  if (target.role === 'admin' && !target.disabled && (nextRole !== 'admin' || nextDisabled)) {
    if (activeAdminCount(db, workspaceId) <= 1) {
      throw new AppError(400, 'At least one active admin must remain.', 'LAST_ADMIN');
    }
  }
  const now = new Date().toISOString();
  withAgencyTransaction(db, () => {
    if (nextRole !== target.role) {
      db.prepare('UPDATE memberships SET role = ? WHERE workspace_id = ? AND user_id = ?').run(nextRole, workspaceId, targetUserId);
    }
    if (nextDisabled !== target.disabled) {
      db.prepare('UPDATE users SET disabled_at = ?, updated_at = ? WHERE id = ?').run(
        nextDisabled ? now : null,
        now,
        targetUserId,
      );
    }
    if (nextDisabled || nextRole !== target.role) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetUserId);
    }
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'user.updated',
      entityType: 'user',
      entityId: targetUserId,
      metadata: { role: nextRole, disabled: nextDisabled },
    });
  });
  const updated = getPublicMember(db, workspaceId, targetUserId);
  if (!updated) throw new AppError(404, 'User not found in this workspace.', 'USER_NOT_FOUND');
  return updated;
}

export function deleteMember(db: AgencyDatabase, workspaceId: string, actorId: string, targetUserId: string): void {
  if (actorId === targetUserId) {
    throw new AppError(400, 'You cannot delete your own account while signed in.', 'CANNOT_DELETE_SELF');
  }
  const target = getPublicMember(db, workspaceId, targetUserId);
  if (!target) throw new AppError(404, 'User not found in this workspace.', 'USER_NOT_FOUND');
  if (target.role === 'admin' && !target.disabled && activeAdminCount(db, workspaceId) <= 1) {
    throw new AppError(400, 'At least one active admin must remain.', 'LAST_ADMIN');
  }
  withAgencyTransaction(db, () => {
    db.prepare('DELETE FROM users WHERE id = ?').run(targetUserId);
    writeAudit(db, {
      workspaceId,
      userId: actorId,
      action: 'user.deleted',
      entityType: 'user',
      entityId: targetUserId,
      metadata: { email: target.email },
    });
  });
}
