import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openAgencyDatabase, type AgencyDatabase } from '../agency/db';
import { createAgencyApp } from '../agency/app';
import { createWorkspaceWithOwner, findUserByEmail, getMembershipForUser } from '../agency/users';
import { hashPassword } from '../agency/crypto';
import {
  clearWorkspaceCredentials,
  getWorkspaceCredentials,
  getWorkspaceInfo,
  saveWorkspaceCredentials,
  updateWorkspace,
} from '../agency/workspace';
import { createAgencyUsageStore } from '../agency/stores';
import { getLocations } from '../locations';

const ORIGINAL_SETUP_TOKEN = process.env.QUERYFERN_SETUP_TOKEN;
const ORIGINAL_ENCRYPTION_KEY = process.env.QUERYFERN_ENCRYPTION_KEY;

beforeAll(() => {
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  delete process.env.QUERYFERN_SETUP_TOKEN;
});

afterAll(() => {
  if (ORIGINAL_ENCRYPTION_KEY === undefined) delete process.env.QUERYFERN_ENCRYPTION_KEY;
  else process.env.QUERYFERN_ENCRYPTION_KEY = ORIGINAL_ENCRYPTION_KEY;
  if (ORIGINAL_SETUP_TOKEN === undefined) delete process.env.QUERYFERN_SETUP_TOKEN;
  else process.env.QUERYFERN_SETUP_TOKEN = ORIGINAL_SETUP_TOKEN;
});

interface TestServer {
  db: AgencyDatabase;
  base: string;
  close: () => Promise<void>;
}

async function startTestServer(): Promise<TestServer> {
  const db = openAgencyDatabase(':memory:');
  const app = createAgencyApp({ db });
  const server = await new Promise<http.Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const { port } = server.address() as AddressInfo;
  return {
    db,
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

class TestClient {
  cookie = '';
  csrf = '';

  constructor(private readonly base: string) {}

  captureCookies(res: Response): void {
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : (() => {
            const single = res.headers.get('set-cookie');
            return single ? [single] : [];
          })();
    for (const header of setCookies) {
      const [pair, ...attributes] = header.split(';');
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (!name.endsWith('qf_session')) continue;
      if (attributes.some((part) => part.trim().toLowerCase() === 'max-age=0')) this.cookie = '';
      else this.cookie = `${name}=${value}`;
    }
  }

  async request(
    method: string,
    path: string,
    body?: unknown,
    options: { withCsrf?: boolean } = {},
  ): Promise<{ status: number; body: Record<string, any>; res: Response }> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.cookie) headers.Cookie = this.cookie;
    if (method !== 'GET' && options.withCsrf !== false && this.csrf) headers['X-CSRF-Token'] = this.csrf;
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    this.captureCookies(res);
    let parsed: Record<string, any> = {};
    try {
      parsed = (await res.json()) as Record<string, any>;
    } catch {
      parsed = {};
    }
    return { status: res.status, body: parsed, res };
  }

  async setup(overrides: Record<string, unknown> = {}): Promise<{ status: number; body: Record<string, any> }> {
    const response = await this.request(
      'POST',
      '/api/setup',
      {
        workspaceName: 'Example Agency',
        name: 'Admin One',
        email: 'admin@example.com',
        password: 'correct horse battery staple',
        ...overrides,
      },
      { withCsrf: false },
    );
    if (response.status === 201) this.csrf = String(response.body.csrfToken || '');
    return response;
  }

  async login(email: string, password: string): Promise<{ status: number; body: Record<string, any> }> {
    const response = await this.request('POST', '/api/auth/login', { email, password }, { withCsrf: false });
    if (response.status === 200) this.csrf = String(response.body.csrfToken || '');
    return response;
  }
}

describe('Agency auth and user management', () => {
  it('runs first-time setup once, protects it with the setup token, and exposes /auth/me', async () => {
    const test = await startTestServer();
    try {
      process.env.QUERYFERN_SETUP_TOKEN = 'setup-secret';
      const admin = new TestClient(test.base);

      const statusBefore = await admin.request('GET', '/api/auth/setup-status');
      expect(statusBefore.status).toBe(200);
      expect(statusBefore.body).toMatchObject({ needsSetup: true, setupTokenRequired: true });

      const denied = await admin.setup();
      expect(denied.status).toBe(403);
      expect(denied.body.code).toBe('INVALID_SETUP_TOKEN');

      const created = await admin.setup({ setupToken: 'setup-secret' });
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ role: 'admin', mustChangePassword: false });
      expect(created.body.user.email).toBe('admin@example.com');
      expect(created.body.workspace.name).toBe('Example Agency');
      expect(admin.cookie).toContain('qf_session=');

      const me = await admin.request('GET', '/api/auth/me');
      expect(me.status).toBe(200);
      expect(me.body).toMatchObject({
        user: { email: 'admin@example.com', name: 'Admin One' },
        workspace: { name: 'Example Agency' },
        role: 'admin',
        mustChangePassword: false,
      });
      expect(me.body.csrfToken).toBeTruthy();

      const second = await new TestClient(test.base).setup({ setupToken: 'setup-secret' });
      expect(second.status).toBe(409);
      expect(second.body.code).toBe('ALREADY_SETUP');

      const statusAfter = await admin.request('GET', '/api/auth/setup-status');
      expect(statusAfter.body.needsSetup).toBe(false);

      const health = await admin.request('GET', '/api/health');
      expect(health.status).toBe(200);
      expect(health.body).toEqual({ ok: true });
    } finally {
      delete process.env.QUERYFERN_SETUP_TOKEN;
      await test.close();
    }
  });

  it('forces a temporary password change on first login and rejects CSRF-less mutations', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();

      const created = await admin.request('POST', '/api/workspace/members', {
        email: 'editor@example.com',
        name: 'Editor One',
        role: 'editor',
      });
      expect(created.status).toBe(201);
      expect(created.body.user).toMatchObject({ email: 'editor@example.com', role: 'editor', mustChangePassword: true });
      expect(created.body.temporaryPassword).toBeTypeOf('string');
      expect(created.body.temporaryPassword.length).toBeGreaterThanOrEqual(12);
      expect(JSON.stringify(created.body)).not.toContain('password_hash');
      expect(created.res.headers.get('cache-control')).toBe('no-store');

      const editor = new TestClient(test.base);
      const login = await editor.login('editor@example.com', created.body.temporaryPassword);
      expect(login.status).toBe(200);
      expect(login.body.mustChangePassword).toBe(true);

      const blockedLists = await editor.request('GET', '/api/lists');
      expect(blockedLists.status).toBe(403);
      expect(blockedLists.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

      const noCsrf = await editor.request(
        'POST',
        '/api/auth/change-password',
        { currentPassword: created.body.temporaryPassword, newPassword: 'new editor password 123' },
        { withCsrf: false },
      );
      expect(noCsrf.status).toBe(403);
      expect(noCsrf.body.code).toBe('CSRF_FAILED');

      const changed = await editor.request('POST', '/api/auth/change-password', {
        currentPassword: created.body.temporaryPassword,
        newPassword: 'new editor password 123',
      });
      expect(changed.status).toBe(200);
      expect(changed.body).toMatchObject({ ok: true, mustChangePassword: false });

      const lists = await editor.request('GET', '/api/lists');
      expect(lists.status).toBe(200);
      expect(lists.body).toEqual({ lists: [] });

      const editorAdminAttempt = await editor.request('GET', '/api/workspace/members');
      expect(editorAdminAttempt.status).toBe(403);
      expect(editorAdminAttempt.body.code).toBe('ADMIN_ONLY');

      const oldPassword = await new TestClient(test.base).login('editor@example.com', created.body.temporaryPassword);
      expect(oldPassword.status).toBe(401);
      const newPassword = await new TestClient(test.base).login('editor@example.com', 'new editor password 123');
      expect(newPassword.status).toBe(200);
      expect(newPassword.body.mustChangePassword).toBe(false);
    } finally {
      await test.close();
    }
  });

  it('lets an admin reset passwords, revokes sessions, and protects the last admin', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();

      const created = await admin.request('POST', '/api/workspace/members', {
        email: 'editor@example.com',
        name: 'Editor One',
        role: 'editor',
        password: 'temporary password 1',
      });
      expect(created.status).toBe(201);
      expect(created.body.temporaryPassword).toBeNull();

      const editor = new TestClient(test.base);
      expect((await editor.login('editor@example.com', 'temporary password 1')).status).toBe(200);
      await editor.request('POST', '/api/auth/change-password', {
        currentPassword: 'temporary password 1',
        newPassword: 'editor chosen password 2',
      });
      expect((await editor.request('GET', '/api/auth/me')).status).toBe(200);

      const editorId = created.body.user.id as string;
      const reset = await admin.request('POST', `/api/workspace/members/${editorId}/reset-password`, {});
      expect(reset.status).toBe(200);
      expect(reset.body.user.mustChangePassword).toBe(true);
      expect(reset.body.temporaryPassword).toBeTypeOf('string');

      const oldSession = await editor.request('GET', '/api/auth/me');
      expect(oldSession.status).toBe(401);
      expect(oldSession.body.code).toBe('SESSION_EXPIRED');

      expect((await new TestClient(test.base).login('editor@example.com', 'editor chosen password 2')).status).toBe(401);
      const tempLogin = await new TestClient(test.base).login('editor@example.com', reset.body.temporaryPassword);
      expect(tempLogin.status).toBe(200);
      expect(tempLogin.body.mustChangePassword).toBe(true);

      const me = await admin.request('GET', '/api/auth/me');
      const adminId = me.body.user.id as string;
      const demoteSelf = await admin.request('PATCH', `/api/workspace/members/${adminId}`, { role: 'editor' });
      expect(demoteSelf.status).toBe(400);
      expect(demoteSelf.body.code).toBe('LAST_ADMIN');
      const deleteSelf = await admin.request('DELETE', `/api/workspace/members/${adminId}`);
      expect(deleteSelf.status).toBe(400);
      expect(deleteSelf.body.code).toBe('CANNOT_DELETE_SELF');

      const members = await admin.request('GET', '/api/workspace/members');
      expect(members.status).toBe(200);
      expect(members.body.members).toHaveLength(2);
      expect(JSON.stringify(members.body)).not.toContain('password_hash');

      const disableEditor = await admin.request('PATCH', `/api/workspace/members/${editorId}`, { disabled: true });
      expect(disableEditor.status).toBe(200);
      expect(disableEditor.body.user.disabled).toBe(true);
    } finally {
      await test.close();
    }
  });

  it('locks an account temporarily after repeated failed logins and refuses disabled users', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const failed = await new TestClient(test.base).login('admin@example.com', 'wrong password 000');
        expect(failed.status).toBe(401);
      }
      const locked = await new TestClient(test.base).login('admin@example.com', 'correct horse battery staple');
      expect(locked.status).toBe(429);
      expect(locked.body.code).toBe('ACCOUNT_LOCKED');

      const created = await admin.request('POST', '/api/workspace/members', {
        email: 'disabled@example.com',
        name: 'Disabled User',
        role: 'editor',
        password: 'temporary password 1',
      });
      expect(created.status).toBe(201);
      await admin.request('PATCH', `/api/workspace/members/${created.body.user.id}`, { disabled: true });
      const disabledLogin = await new TestClient(test.base).login('disabled@example.com', 'temporary password 1');
      expect(disabledLogin.status).toBe(401);
      expect(disabledLogin.body.code).toBe('INVALID_CREDENTIALS');
    } finally {
      await test.close();
    }
  });
});

describe('Agency projects, credentials, usage, and isolation', () => {
  it('manages workspace-scoped lists/projects through the shared list API', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();

      const created = await admin.request('POST', '/api/lists', {
        name: 'Client Project',
        description: 'Q1 content',
        keywords: ['seo tools', 'keyword research', 'seo tools'],
        targetDomain: 'https://example.com/path',
      });
      expect(created.status).toBe(201);
      expect(created.body.list).toMatchObject({
        name: 'Client Project',
        description: 'Q1 content',
        keywords: ['seo tools', 'keyword research'],
        targetDomain: 'example.com',
      });
      const listId = created.body.list.id as string;

      const duplicate = await admin.request('POST', '/api/lists', { name: 'client project' });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe('LIST_NAME_EXISTS');

      expect(
        (
          await admin.request('POST', `/api/lists/${listId}/keywords`, {
            keywords: ['technical seo', 'seo tools'],
          })
        ).body.list.keywords,
      ).toEqual(['seo tools', 'keyword research', 'technical seo']);

      const renamed = await admin.request('PATCH', `/api/lists/${listId}/keywords`, {
        from: 'technical seo',
        to: 'local seo',
      });
      expect(renamed.body.list.keywords).toEqual(['seo tools', 'keyword research', 'local seo']);

      const removed = await admin.request('POST', `/api/lists/${listId}/keywords/remove`, {
        keywords: ['keyword research'],
      });
      expect(removed.body.list.keywords).toEqual(['seo tools', 'local seo']);

      const summaries = await admin.request('GET', '/api/lists');
      expect(summaries.body.lists).toHaveLength(1);
      expect(summaries.body.lists[0]).toMatchObject({ id: listId, keywordCount: 2 });

      const tracked = await admin.request('GET', '/api/tracking/domains?keyword=seo%20tools');
      expect(tracked.body.domains).toEqual([{ domain: 'example.com', listId, listName: 'Client Project' }]);

      const status = await admin.request('GET', '/api/status');
      expect(status.status).toBe(200);
      expect(status.body.listsCount).toBe(1);
    } finally {
      await test.close();
    }
  });

  it('isolates projects between workspaces', async () => {
    const test = await startTestServer();
    try {
      const ownerA = new TestClient(test.base);
      await ownerA.setup({ workspaceName: 'Agency A', email: 'a@example.com' });
      const created = await ownerA.request('POST', '/api/lists', { name: 'A only', keywords: ['seo'] });
      const listIdA = created.body.list.id as string;

      // Seed a second workspace directly to verify repository scoping.
      const now = new Date().toISOString();
      const workspaceB = 'ws_workspace_b';
      const userB = 'usr_user_b';
      test.db.prepare('INSERT INTO workspaces (id, name, slug, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)').run(
        workspaceB,
        'Agency B',
        now,
        now,
      );
      test.db
        .prepare('INSERT INTO workspace_settings (workspace_id, budget_cap_usd, cache_ttl_hours, agency_name, updated_at) VALUES (?, 0, 168, ?, ?)')
        .run(workspaceB, 'Agency B', now);
      test.db
        .prepare(
          `INSERT INTO users (id, email, name, password_hash, must_change_password, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`,
        )
        .run(userB, 'b@example.com', 'Admin B', await hashPassword('agency b password 123'), now, now);
      test.db.prepare('INSERT INTO memberships (workspace_id, user_id, role, created_at) VALUES (?, ?, ?, ?)').run(
        workspaceB,
        userB,
        'admin',
        now,
      );

      const ownerB = new TestClient(test.base);
      expect((await ownerB.login('b@example.com', 'agency b password 123')).status).toBe(200);
      expect((await ownerB.request('GET', '/api/lists')).body.lists).toEqual([]);
      expect((await ownerB.request('GET', `/api/lists/${listIdA}`)).status).toBe(404);
      expect((await ownerB.request('PATCH', `/api/lists/${listIdA}`, { name: 'Hijacked' })).status).toBe(404);
      expect((await ownerB.request('DELETE', `/api/lists/${listIdA}`)).status).toBe(404);

      // Owner A still sees their project untouched.
      expect((await ownerA.request('GET', `/api/lists/${listIdA}`)).body.list.name).toBe('A only');
    } finally {
      await test.close();
    }
  });

  it('stores workspace settings/credentials encrypted and tracks usage per workspace', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();
      const adminUser = findUserByEmail(test.db, 'admin@example.com') as { id: string };
      const membership = getMembershipForUser(test.db, adminUser.id);
      expect(membership).toBeTruthy();
      const workspaceId = membership!.workspaceId;

      const updated = await admin.request('PATCH', '/api/workspace', {
        agencyName: 'Example SEO Studio',
        budgetCap: 25.5,
        cacheTtlHours: 48,
      });
      expect(updated.status).toBe(200);
      expect(updated.body.workspace).toMatchObject({ agencyName: 'Example SEO Studio', budgetCap: 25.5, cacheTtlHours: 48 });

      // Credential encryption/decryption helper path without hitting DataForSEO.
      const saved = saveWorkspaceCredentials(test.db, workspaceId, adminUser.id, {
        header: Buffer.from('login@example.com:super-secret-password').toString('base64'),
        login: 'login@example.com',
      });
      expect(saved.loginMasked).toBeTruthy();
      const row = test.db
        .prepare('SELECT ciphertext, login_masked FROM workspace_credentials WHERE workspace_id = ?')
        .get(workspaceId) as { ciphertext: string; login_masked: string };
      expect(row.ciphertext).not.toContain('super-secret-password');
      expect(row.login_masked).not.toContain('login@');
      const credentials = getWorkspaceCredentials(test.db, workspaceId);
      expect(credentials?.login).toBe('login@example.com');
      expect(Buffer.from(credentials!.header, 'base64').toString()).toBe('login@example.com:super-secret-password');

      const usage = createAgencyUsageStore(test.db, workspaceId);
      usage.recordUsage({ endpoint: '/v3/test', label: 'Keyword overview', cost: 0.01212 }, adminUser.id);
      usage.recordUsage({ endpoint: '/v3/test', label: 'Domain positions', cost: 0.01212 }, adminUser.id);
      const summary = usage.getUsageSummary();
      expect(summary.calls).toBe(2);
      expect(summary.total).toBeCloseTo(0.02424, 5);
      expect(summary.month).toBeCloseTo(0.02424, 5);
      expect(usage.getMonthSpent()).toBeCloseTo(0.02424, 5);

      const workspaceInfo = getWorkspaceInfo(test.db, workspaceId);
      expect(workspaceInfo.name).toBe('Example Agency');
      const patched = updateWorkspace(test.db, workspaceId, adminUser.id, { budgetCap: 0 });
      expect(patched.budgetCap).toBe(0);

      clearWorkspaceCredentials(test.db, workspaceId, adminUser.id);
      expect(getWorkspaceCredentials(test.db, workspaceId)).toBeNull();

      // Shared locations endpoint works in Agency context (fallback list when no credentials are configured).
      const locations = await admin.request('GET', '/api/locations');
      expect(locations.status).toBe(200);
      expect(locations.body.locations.length).toBeGreaterThan(10);

      const status = await admin.request('GET', '/api/status');
      expect(status.status).toBe(200);
      expect(status.body.auth.configured).toBe(false);
      expect(status.body.settings).toMatchObject({ budgetCap: 0, cacheTtlHours: 48 });
      expect(status.body.version).not.toBe('0.0.0');
    } finally {
      await test.close();
    }
  });

  it('supports direct owner creation for CLI/import tests and resolves locations without credentials', async () => {
    const test = await startTestServer();
    try {
      const created = await createWorkspaceWithOwner(test.db, {
        workspaceName: 'Direct Agency',
        name: 'Owner',
        email: 'owner@example.com',
        password: 'direct owner password 1',
      });
      expect(created.workspaceId).toMatch(/^ws_/);
      const fallbackLocations = await getLocations();
      expect(fallbackLocations.some((location) => location.code === 2840)).toBe(true);
    } finally {
      await test.close();
    }
  });
});
