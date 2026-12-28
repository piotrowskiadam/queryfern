import crypto from 'node:crypto';
import type { AgencyDatabase } from './db';
import { randomToken, sha256Hex } from './crypto';
import { findUserById, type AgencyUserRow } from './users';

export interface AgencySessionRow {
  id: string;
  user_id: string;
  token_hash: string;
  csrf_token: string;
  created_at: string;
  expires_at: string;
  last_seen_at: string | null;
  ip_hash: string | null;
  user_agent: string | null;
}

export function sessionCookieName(secure: boolean): string {
  return secure ? '__Host-qf_session' : 'qf_session';
}

export function getSessionLifetimeDays(): number {
  const parsed = Number(process.env.QUERYFERN_SESSION_DAYS);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 90 ? parsed : 14;
}

export function createSession(
  db: AgencyDatabase,
  userId: string,
  meta: { ipHash?: string | null; userAgent?: string | null } = {},
): { id: string; token: string; csrfToken: string; expiresAt: string } {
  const id = `ses_${crypto.randomBytes(8).toString('hex')}`;
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getSessionLifetimeDays() * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_token, created_at, expires_at, last_seen_at, ip_hash, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  ).run(id, userId, sha256Hex(token), csrfToken, now.toISOString(), expiresAt, meta.ipHash ?? null, meta.userAgent?.slice(0, 300) ?? null);
  return { id, token, csrfToken, expiresAt };
}

export function getSessionWithUser(db: AgencyDatabase, token: string): { session: AgencySessionRow; user: AgencyUserRow } | null {
  if (!token) return null;
  const session = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha256Hex(token)) as AgencySessionRow | undefined;
  if (!session) return null;
  if (Date.parse(session.expires_at) <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
    return null;
  }
  const user = findUserById(db, session.user_id);
  if (!user || user.disabled_at) return null;
  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), session.id);
  return { session, user };
}

export function deleteSession(db: AgencyDatabase, sessionId: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
}

export function deleteSessionByToken(db: AgencyDatabase, token: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(token));
}

export function deleteUserSessions(db: AgencyDatabase, userId: string): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}
