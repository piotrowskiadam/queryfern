import type { Express, Request, RequestHandler, Response } from 'express';
import { AppError } from '../errors';
import {
  buildStatus,
  createBaseApp,
  registerErrorHandlers,
  registerSharedRoutes,
  registerStatic,
  resolveAppVersion,
} from '../app-core';
import { runWithContext, getRequestContext, type RequestContext } from '../context';
import { clearCache } from '../cache';
import {
  credentialFromLoginPassword,
  maskLogin,
  normalizeCredential,
} from '../config';
import { getAccountInfo, invalidateAccountCache, testCredential } from '../dataforseo';
import { parseFlag } from '../flags';
import type { AgencyDatabase } from './db';
import { assertEncryptionKeyConfigured, safeEqualText, sha256Hex } from './crypto';
import {
  authenticateUser,
  changeOwnPassword,
  countUsers,
  createMember,
  createWorkspaceWithOwner,
  deleteMember,
  findUserById,
  getMembershipForUser,
  getPublicMember,
  listMembers,
  resetMemberPassword,
  updateMember,
} from './users';
import {
  createSession,
  deleteSession,
  deleteUserSessions,
  getSessionWithUser,
  sessionCookieName,
} from './sessions';
import {
  clearWorkspaceCredentials,
  clearWorkspaceLogo,
  getWorkspaceCredentials,
  getWorkspaceCredentialsStatus,
  getWorkspaceInfo,
  getWorkspaceLogo,
  getWorkspaceSettingsInfo,
  saveWorkspaceCredentials,
  setWorkspaceLogo,
  updateWorkspace,
} from './workspace';
import { createAgencyProjectStore, createAgencyUsageStore } from './stores';
import { writeAudit } from './audit';
import {
  createReport,
  deleteReport,
  getPublicReport,
  getReportDetail,
  listReports,
  recordReportView,
  revokeReport,
  unlockPublicReport,
  updateReport,
} from './reports';
import {
  getProjectRefreshSchedule,
  isProjectScheduledRefreshRunning,
  startProjectScheduledRefreshInBackground,
  updateProjectRefreshSchedule,
} from './scheduler';

interface AgencyAppOptions {
  db: AgencyDatabase;
  staticDir?: string | null;
  trustProxy?: boolean;
}

interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Small in-memory fixed-window rate limiter (single-node Agency deployment). */
export function createRateLimiter(windowMs: number, maxRequests: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    consume(key: string, now = Date.now()): RateLimitResult {
      let bucket = buckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + windowMs };
        buckets.set(key, bucket);
      }
      bucket.count += 1;
      if (bucket.count > maxRequests) {
        return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
      }
      if (buckets.size > 5000) {
        for (const [entryKey, entry] of buckets) {
          if (entry.resetAt <= now) buckets.delete(entryKey);
        }
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
    reset(): void {
      buckets.clear();
    },
  };
}

function enforceRateLimit(res: Response, limiter: ReturnType<typeof createRateLimiter>, key: string): void {
  const result = limiter.consume(key);
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSeconds));
    throw new AppError(429, 'Too many requests. Please wait a moment and try again.', 'RATE_LIMITED');
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}

function getSessionToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies['__Host-qf_session'] || cookies['qf_session'] || null;
}

function isSecureCookie(req: Request): boolean {
  const publicUrl = process.env.QUERYFERN_PUBLIC_URL || '';
  if (publicUrl.startsWith('https://')) return true;
  if (process.env.QUERYFERN_COOKIE_SECURE === '1' || process.env.QUERYFERN_COOKIE_SECURE === 'true') return true;
  return Boolean(req.app.get('trust proxy')) && req.secure;
}

function appendSessionCookie(req: Request, res: Response, token: string, expiresAt: string): void {
  const secure = isSecureCookie(req);
  const name = sessionCookieName(secure);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${new Date(expiresAt).toUTCString()}`,
  ];
  if (secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function appendClearSessionCookie(req: Request, res: Response): void {
  for (const secure of [false, true]) {
    const name = sessionCookieName(secure);
    const parts = [`${name}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'];
    if (secure) parts.push('Secure');
    res.append('Set-Cookie', parts.join('; '));
  }
}

function requestIpHash(req: Request): string {
  return sha256Hex(`qf-ip:${req.ip || 'unknown'}`);
}

function buildAuthMiddleware(db: AgencyDatabase): RequestHandler {
  return (req, _res, next) => {
    try {
      const token = getSessionToken(req);
      if (!token) throw new AppError(401, 'Sign in to continue.', 'UNAUTHENTICATED');
      const found = getSessionWithUser(db, token);
      if (!found) throw new AppError(401, 'Your session has expired. Sign in again.', 'SESSION_EXPIRED');
      const membership = getMembershipForUser(db, found.user.id);
      if (!membership) throw new AppError(403, 'This account is not assigned to a workspace.', 'NO_WORKSPACE');
      const credentials = getWorkspaceCredentials(db, membership.workspaceId);
      const settings = getWorkspaceSettingsInfo(db, membership.workspaceId);
      const context: RequestContext = {
        edition: 'agency',
        workspaceId: membership.workspaceId,
        userId: found.user.id,
        role: membership.role,
        sessionId: found.session.id,
        csrfToken: found.session.csrf_token,
        mustChangePassword: Boolean(found.user.must_change_password),
        credentials,
        settings,
        stores: {
          projects: createAgencyProjectStore(db, membership.workspaceId, found.user.id),
          usage: createAgencyUsageStore(db, membership.workspaceId),
        },
      };
      runWithContext(context, () => next());
    } catch (error) {
      next(error);
    }
  };
}

function csrfProtection(req: Request, _res: Response, next: (error?: unknown) => void): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const ctx = getRequestContext();
  const header = req.header('x-csrf-token') || '';
  if (!ctx?.csrfToken || !safeEqualText(header, ctx.csrfToken)) {
    next(new AppError(403, 'Invalid or missing CSRF token. Refresh the page and try again.', 'CSRF_FAILED'));
    return;
  }
  next();
}

function passwordChangeGuard(req: Request, _res: Response, next: (error?: unknown) => void): void {
  const ctx = getRequestContext();
  if (!ctx?.mustChangePassword) {
    next();
    return;
  }
  const path = (req.originalUrl || req.url).split('?')[0];
  const allowed = new Set([
    '/api/auth/me',
    '/api/auth/logout',
    '/api/auth/logout-all',
    '/api/auth/change-password',
  ]);
  if (allowed.has(path)) {
    next();
    return;
  }
  next(new AppError(403, 'Change your temporary password before continuing.', 'PASSWORD_CHANGE_REQUIRED'));
}

const requireAdmin: RequestHandler = (_req, _res, next) => {
  const ctx = getRequestContext();
  if (ctx?.role !== 'admin') {
    next(new AppError(403, 'Admin access required.', 'ADMIN_ONLY'));
    return;
  }
  next();
};

function requireAuthContext(): RequestContext {
  const ctx = getRequestContext();
  if (!ctx?.workspaceId || !ctx.userId) {
    throw new AppError(401, 'Sign in to continue.', 'UNAUTHENTICATED');
  }
  return ctx;
}

function publicBaseUrl(req: Request): string {
  const configured = (process.env.QUERYFERN_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const host = req.get('host') || 'localhost';
  return `${req.protocol}://${host}`;
}

export function createAgencyApp(options: AgencyAppOptions): Express {
  const { db } = options;
  assertEncryptionKeyConfigured();

  const app = createBaseApp();
  if (options.trustProxy || process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1);
  }

  const loginLimiter = createRateLimiter(15 * 60_000, 40);
  const setupLimiter = createRateLimiter(15 * 60_000, 10);
  const publicViewLimiter = createRateLimiter(5 * 60_000, 180);
  const publicUnlockLimiter = createRateLimiter(15 * 60_000, 20);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    );
    const publicUrl = process.env.QUERYFERN_PUBLIC_URL || '';
    const https = publicUrl.startsWith('https://') || (Boolean(req.app.get('trust proxy')) && req.secure);
    if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/setup-status', (_req, res) => {
    res.json({
      needsSetup: countUsers(db) === 0,
      setupTokenRequired: Boolean(process.env.QUERYFERN_SETUP_TOKEN),
    });
  });

  app.post('/api/setup', async (req, res) => {
    enforceRateLimit(res, setupLimiter, req.ip || 'unknown');
    if (countUsers(db) > 0) {
      throw new AppError(409, 'Queryfern Agency is already set up. Sign in instead.', 'ALREADY_SETUP');
    }
    const expectedToken = process.env.QUERYFERN_SETUP_TOKEN || '';
    if (expectedToken) {
      const provided = String(req.header('x-setup-token') || req.body?.setupToken || '');
      if (!provided || !safeEqualText(provided, expectedToken)) {
        throw new AppError(403, 'Enter the setup token from your server configuration.', 'INVALID_SETUP_TOKEN');
      }
    }
    const body = req.body || {};
    const created = await createWorkspaceWithOwner(db, {
      workspaceName: body.workspaceName,
      name: body.name,
      email: body.email,
      password: body.password,
    });
    const session = createSession(db, created.userId, {
      ipHash: requestIpHash(req),
      userAgent: req.header('user-agent') || null,
    });
    appendSessionCookie(req, res, session.token, session.expiresAt);
    const setupWorkspace = getWorkspaceInfo(db, created.workspaceId);
    res.status(201).json({
      user: { id: created.userId, email: created.email, name: created.name },
      workspace: {
        id: setupWorkspace.id,
        name: setupWorkspace.name,
        agencyName: setupWorkspace.agencyName,
        hasLogo: setupWorkspace.hasLogo,
        logoUrl: setupWorkspace.logoUrl,
      },
      role: 'admin',
      csrfToken: session.csrfToken,
      mustChangePassword: false,
      version: resolveAppVersion(),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    enforceRateLimit(res, loginLimiter, req.ip || 'unknown');
    const body = req.body || {};
    const { user, membership } = await authenticateUser(db, { email: body.email, password: body.password });
    const session = createSession(db, user.id, {
      ipHash: requestIpHash(req),
      userAgent: req.header('user-agent') || null,
    });
    appendSessionCookie(req, res, session.token, session.expiresAt);
    const loginWorkspace = getWorkspaceInfo(db, membership.workspaceId);
    res.json({
      user: { id: user.id, email: user.email, name: user.name },
      workspace: {
        id: loginWorkspace.id,
        name: loginWorkspace.name,
        agencyName: loginWorkspace.agencyName,
        hasLogo: loginWorkspace.hasLogo,
        logoUrl: loginWorkspace.logoUrl,
      },
      role: membership.role,
      csrfToken: session.csrfToken,
      mustChangePassword: Boolean(user.must_change_password),
      version: resolveAppVersion(),
    });
  });

  /* ------------------------- Public report links ------------------------- */

  app.get('/api/public/reports/:token', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    enforceRateLimit(res, publicViewLimiter, req.ip || 'unknown');
    const result = await getPublicReport(db, String(req.params.token));
    if (result.passwordProtected) {
      res.json({ passwordRequired: true });
      return;
    }
    recordReportView(db, {
      reportId: result.reportId,
      ip: req.ip,
      userAgent: req.header('user-agent') || null,
    });
    res.json({ passwordRequired: false, snapshot: result.snapshot });
  });

  app.post('/api/public/reports/:token/unlock', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    enforceRateLimit(res, publicUnlockLimiter, req.ip || 'unknown');
    const result = await unlockPublicReport(db, String(req.params.token), req.body?.password);
    recordReportView(db, {
      reportId: result.reportId,
      ip: req.ip,
      userAgent: req.header('user-agent') || null,
    });
    res.json({ passwordRequired: false, snapshot: result.snapshot });
  });

  // Everything below requires a valid session.
  app.use('/api', buildAuthMiddleware(db));
  app.use('/api', csrfProtection);
  app.use('/api', passwordChangeGuard);

  app.get('/api/auth/me', (req, res) => {
    const ctx = requireAuthContext();
    const user = findUserById(db, ctx.userId!);
    if (!user) throw new AppError(401, 'Your session has expired. Sign in again.', 'SESSION_EXPIRED');
    const workspace = getWorkspaceInfo(db, ctx.workspaceId!);
    res.json({
      user: { id: user.id, email: user.email, name: user.name },
      workspace: {
        id: workspace.id,
        name: workspace.name,
        agencyName: workspace.agencyName,
        hasLogo: workspace.hasLogo,
        logoUrl: workspace.logoUrl,
      },
      role: ctx.role,
      csrfToken: ctx.csrfToken,
      mustChangePassword: Boolean(ctx.mustChangePassword),
      version: resolveAppVersion(),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const ctx = requireAuthContext();
    deleteSession(db, ctx.sessionId!);
    writeAudit(db, {
      workspaceId: ctx.workspaceId!,
      userId: ctx.userId!,
      action: 'auth.logout',
      entityType: 'user',
      entityId: ctx.userId!,
    });
    appendClearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', (req, res) => {
    const ctx = requireAuthContext();
    deleteUserSessions(db, ctx.userId!);
    writeAudit(db, {
      workspaceId: ctx.workspaceId!,
      userId: ctx.userId!,
      action: 'auth.logout_all',
      entityType: 'user',
      entityId: ctx.userId!,
    });
    appendClearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', async (req, res) => {
    const ctx = requireAuthContext();
    const body = req.body || {};
    await changeOwnPassword(db, ctx.userId!, ctx.sessionId!, body.currentPassword, body.newPassword);
    res.json({ ok: true, mustChangePassword: false });
  });

  /* ----------------------------- Admin: workspace ---------------------------- */

  app.get('/api/workspace', requireAdmin, (_req, res) => {
    const ctx = requireAuthContext();
    const workspace = getWorkspaceInfo(db, ctx.workspaceId!);
    res.json({
      workspace,
      auth: getWorkspaceCredentialsStatus(db, ctx.workspaceId!),
      memberCount: listMembers(db, ctx.workspaceId!).length,
    });
  });

  app.patch('/api/workspace', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    const body = req.body || {};
    const workspace = updateWorkspace(db, ctx.workspaceId!, ctx.userId!, {
      name: body.name,
      agencyName: body.agencyName,
      budgetCap: body.budgetCap,
      cacheTtlHours: body.cacheTtlHours,
    });
    res.json({ workspace });
  });

  app.get('/api/workspace/logo', (req, res) => {
    const ctx = requireAuthContext();
    const logo = getWorkspaceLogo(db, ctx.workspaceId!);
    if (!logo) throw new AppError(404, 'Logo not found.', 'LOGO_NOT_FOUND');
    res.setHeader('Content-Type', logo.mime);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(Buffer.from(logo.dataBase64, 'base64'));
  });

  app.put('/api/workspace/logo', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    const workspace = setWorkspaceLogo(db, ctx.workspaceId!, ctx.userId!, req.body?.dataUrl);
    res.json({ workspace });
  });

  app.delete('/api/workspace/logo', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    const workspace = clearWorkspaceLogo(db, ctx.workspaceId!, ctx.userId!);
    res.json({ workspace });
  });

  app.get('/api/workspace/usage', requireAdmin, (_req, res) => {
    res.json({ usage: buildStatus().usage });
  });

  /* -------------------- Scheduled refresh per project (admin) -------------- */

  app.get('/api/lists/:id/schedule', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    res.json({ schedule: getProjectRefreshSchedule(db, ctx.workspaceId!, String(req.params.id)) });
  });

  app.patch('/api/lists/:id/schedule', requireAdmin, async (req, res) => {
    const ctx = requireAuthContext();
    const schedule = await updateProjectRefreshSchedule(
      db,
      ctx.workspaceId!,
      ctx.userId!,
      String(req.params.id),
      req.body || {},
    );
    res.json({ schedule });
  });

  app.post('/api/lists/:id/schedule/run', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    const projectId = String(req.params.id);
    if (isProjectScheduledRefreshRunning(ctx.workspaceId!, projectId)) {
      throw new AppError(409, 'A scheduled refresh is already running for this project.', 'SCHEDULE_RUNNING');
    }
    const started = startProjectScheduledRefreshInBackground(db, ctx.workspaceId!, projectId);
    if (!started) {
      throw new AppError(409, 'A scheduled refresh is already running for this project.', 'SCHEDULE_RUNNING');
    }
    res.status(202).json({ started: true });
  });

  app.get('/api/account', requireAdmin, async (req, res) => {
    const account = await getAccountInfo(parseFlag(req.query.refresh));
    res.json({ account });
  });

  app.put('/api/workspace/credentials', requireAdmin, async (req, res) => {
    const ctx = requireAuthContext();
    const body = req.body || {};
    let candidate: { header: string; login: string };
    if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      candidate = normalizeCredential(body.apiKey);
    } else if (typeof body.login === 'string' && typeof body.password === 'string') {
      candidate = credentialFromLoginPassword(body.login, body.password);
    } else {
      throw new AppError(400, 'Paste a DataForSEO API key or enter your API login and password.', 'INVALID_CREDENTIALS');
    }
    await testCredential(candidate.header, candidate.login);
    const result = saveWorkspaceCredentials(db, ctx.workspaceId!, ctx.userId!, candidate);
    invalidateAccountCache();
    res.json({ ok: true, loginMasked: maskLogin(candidate.login) || result.loginMasked });
  });

  app.delete('/api/workspace/credentials', requireAdmin, (_req, res) => {
    const ctx = requireAuthContext();
    clearWorkspaceCredentials(db, ctx.workspaceId!, ctx.userId!);
    invalidateAccountCache();
    res.json({ ok: true });
  });

  app.post('/api/cache/clear', requireAdmin, (_req, res) => {
    const removed = clearCache();
    res.json({ removed, status: buildStatus() });
  });

  /* ------------------------------ Admin: members ----------------------------- */

  app.get('/api/workspace/members', requireAdmin, (_req, res) => {
    const ctx = requireAuthContext();
    res.json({ members: listMembers(db, ctx.workspaceId!) });
  });

  app.post('/api/workspace/members', requireAdmin, async (req, res) => {
    const ctx = requireAuthContext();
    const body = req.body || {};
    const result = await createMember(db, ctx.workspaceId!, ctx.userId!, {
      email: body.email,
      name: body.name,
      role: body.role,
      password: body.password,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json(result);
  });

  app.post('/api/workspace/members/:id/reset-password', requireAdmin, async (req, res) => {
    const ctx = requireAuthContext();
    const result = await resetMemberPassword(
      db,
      ctx.workspaceId!,
      ctx.userId!,
      String(req.params.id),
      req.body?.password,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  });

  app.patch('/api/workspace/members/:id', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    const body = req.body || {};
    const user = updateMember(db, ctx.workspaceId!, ctx.userId!, String(req.params.id), {
      role: body.role,
      disabled: body.disabled,
    });
    res.json({ user });
  });

  app.delete('/api/workspace/members/:id', requireAdmin, (req, res) => {
    const ctx = requireAuthContext();
    deleteMember(db, ctx.workspaceId!, ctx.userId!, String(req.params.id));
    res.json({ ok: true });
  });

  /* ------------------------------ Reports ---------------------------------- */

  app.get('/api/reports', (req, res) => {
    const ctx = requireAuthContext();
    const projectId = typeof req.query.projectId === 'string' && req.query.projectId.trim() ? req.query.projectId.trim() : null;
    res.json({ reports: listReports(db, ctx.workspaceId!, projectId) });
  });

  app.post('/api/reports', async (req, res) => {
    const ctx = requireAuthContext();
    const result = await createReport(db, {
      workspaceId: ctx.workspaceId!,
      actorId: ctx.userId!,
      body: req.body || {},
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      report: result.report,
      shareUrl: `${publicBaseUrl(req)}/r/${result.token}`,
    });
  });

  app.get('/api/reports/:id', (req, res) => {
    const ctx = requireAuthContext();
    res.json(getReportDetail(db, ctx.workspaceId!, String(req.params.id)));
  });

  app.patch('/api/reports/:id', async (req, res) => {
    const ctx = requireAuthContext();
    const report = await updateReport(db, {
      workspaceId: ctx.workspaceId!,
      actorId: ctx.userId!,
      role: ctx.role,
      reportId: String(req.params.id),
      patch: req.body || {},
    });
    res.json({ report });
  });

  app.post('/api/reports/:id/revoke', (req, res) => {
    const ctx = requireAuthContext();
    const report = revokeReport(db, {
      workspaceId: ctx.workspaceId!,
      actorId: ctx.userId!,
      role: ctx.role,
      reportId: String(req.params.id),
    });
    res.json({ report });
  });

  app.delete('/api/reports/:id', (req, res) => {
    const ctx = requireAuthContext();
    deleteReport(db, {
      workspaceId: ctx.workspaceId!,
      actorId: ctx.userId!,
      role: ctx.role,
      reportId: String(req.params.id),
    });
    res.json({ ok: true });
  });

  /* --------------------------- Shared research routes ------------------------ */

  registerSharedRoutes(app, {
    localAdminRoutes: false,
    accountRoute: false,
    cacheClearRoute: false,
  });

  if (options.staticDir) registerStatic(app, options.staticDir);
  registerErrorHandlers(app);
  return app;
}
