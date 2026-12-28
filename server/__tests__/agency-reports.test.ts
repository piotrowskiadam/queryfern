import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const testDataDir = `/tmp/queryfern-agency-reports-test-${process.pid}`;
vi.hoisted(() => {
  process.env.QUERYFERN_DATA_DIR = `/tmp/queryfern-agency-reports-test-${process.pid}`;
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
  delete process.env.QUERYFERN_PUBLIC_URL;
});

import { openAgencyDatabase, type AgencyDatabase } from '../agency/db';
import { createAgencyApp } from '../agency/app';
import { hashPassword } from '../agency/crypto';
import { buildReportSnapshot, __test__ as reportTestHelpers } from '../agency/reports';
import { cacheSet } from '../cache';
import type { KeywordRow, LocationOption, LanguageOption } from '../../shared/types';

const ORIGINAL_ENCRYPTION_KEY = process.env.QUERYFERN_ENCRYPTION_KEY;

beforeAll(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
  process.env.QUERYFERN_DATA_DIR = testDataDir;
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
  delete process.env.QUERYFERN_PUBLIC_URL;
});

afterAll(() => {
  if (ORIGINAL_ENCRYPTION_KEY === undefined) delete process.env.QUERYFERN_ENCRYPTION_KEY;
  else process.env.QUERYFERN_ENCRYPTION_KEY = ORIGINAL_ENCRYPTION_KEY;
  fs.rmSync(testDataDir, { recursive: true, force: true });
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
        workspaceName: 'Report Agency',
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

const US: LocationOption = { code: 2840, name: 'United States', iso: 'US', languages: [{ code: 'en', name: 'English' }] };
const EN: LanguageOption = { code: 'en', name: 'English' };

function sampleRow(keyword: string, overrides: Partial<KeywordRow> = {}): KeywordRow {
  return {
    keyword,
    volume: 1200,
    kd: 32,
    cpc: 1.5,
    competition: 0.4,
    competitionLevel: 'MEDIUM',
    intent: 'commercial',
    foreignIntents: ['informational'],
    trendMonthly: 5,
    trendQuarterly: 12,
    trendYearly: null,
    monthly: [{ year: 2025, month: 12, volume: 1200 }],
    serpFeatures: ['people_also_ask'],
    coreKeyword: keyword,
    lastUpdated: '2025-12-01T00:00:00.000Z',
    lowTopBid: 1,
    highTopBid: 2,
    avgBacklinks: 10,
    avgReferringDomains: 5,
    avgMainDomainRank: 40,
    trafficPotential: 320,
    tpKeywordsCount: 4,
    tpTargetUrl: 'https://example.com/guide',
    categories: [1, 2],
    ...overrides,
  };
}

async function seedCachedProjectData(projectId: string, keywords: string[], cachedAt: string): Promise<void> {
  for (const keyword of keywords) {
    await cacheSet(
      'overview',
      [keyword, US.code, EN.code],
      { keyword, row: sampleRow(keyword), fetchedAt: cachedAt },
      cachedAt,
    );
  }
  await cacheSet(
    'list-positions',
    [projectId, 'example.com', US.code, EN.code, keywords.map((keyword) => keyword.toLowerCase()).join('\n')],
    {
      items: keywords.map((keyword, index) => ({ keyword, position: index === 0 ? 4 : null })),
      foundCount: 1,
      totalCount: keywords.length,
    },
    cachedAt,
  );
}

describe('Agency report snapshots (pure)', () => {
  it('whitelists public fields and excludes costs, workspace/user data, and unknown fields', () => {
    const dirtyRow = {
      ...sampleRow('seo tools'),
      cost: 12.34,
      workspaceId: 'ws_secret',
      createdBy: 'admin@example.com',
      token: 'raw-token',
    } as KeywordRow;
    const snapshot = buildReportSnapshot({
      title: 'SEO report',
      workspaceName: 'Report Agency',
      agencyName: 'Report Agency Studio',
      project: {
        id: 'lst_secret',
        name: 'Client Project',
        description: 'Q1',
        keywords: ['seo tools'],
        createdAt: '2025-01-01T00:00:00.000Z',
        updatedAt: '2025-01-01T00:00:00.000Z',
        targetDomain: 'example.com',
      },
      location: { code: 2840, name: 'United States', iso: 'US' },
      language: EN,
      sections: ['summary', 'keywords', 'positions', 'notes'],
      rows: [dirtyRow],
      positions: { domain: 'example.com', items: [{ keyword: 'seo tools', position: 4 }], foundCount: 1, totalCount: 1 },
      notes: 'Client note',
      generatedAt: '2025-12-02T00:00:00.000Z',
      dataAsOf: '2025-12-01T00:00:00.000Z',
      refreshed: false,
    });
    expect(snapshot.snapshotVersion).toBe(1);
    expect(snapshot.keywords[0]).toMatchObject({ keyword: 'seo tools', volume: 1200, kd: 32, trafficPotential: 320 });
    const serialized = JSON.stringify(snapshot);
    for (const forbidden of ['cost', 'workspaceId', 'admin@example.com', 'raw-token', 'lst_secret', 'tpTargetUrl', 'categories']) {
      expect(serialized).not.toContain(forbidden);
    }
    expect(reportTestHelpers.reportStatus('2020-01-01T00:00:00.000Z', null)).toBe('expired');
    expect(reportTestHelpers.reportStatus(null, '2025-01-01T00:00:00.000Z')).toBe('revoked');
    expect(reportTestHelpers.reportStatus(null, null)).toBe('active');
    expect(reportTestHelpers.normalizeSections(undefined, false)).toEqual(['summary', 'keywords', 'notes']);
    expect(reportTestHelpers.normalizeSections(undefined, true)).toEqual(['summary', 'positions', 'keywords', 'notes']);
    expect(reportTestHelpers.normalizeSections(['notes', 'keywords', 'summary'], true)).toEqual(['notes', 'keywords', 'summary']);
    expect(reportTestHelpers.normalizeSections(['notes', 'positions', 'bogus'], false)).toEqual(['notes']);
  });
});

describe('Agency reports API', () => {
  it('publishes immutable cached snapshots, protects them with a password, tracks views, and hides sensitive data', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();
      const project = await admin.request('POST', '/api/lists', {
        name: 'Client Project',
        description: 'Q1 content',
        keywords: ['seo tools', 'keyword research'],
        targetDomain: 'https://example.com/path',
      });
      const projectId = project.body.list.id as string;
      const cachedAt = new Date().toISOString();
      await seedCachedProjectData(projectId, ['seo tools', 'keyword research'], cachedAt);

      // Publishing with refresh=true requires workspace credentials and must not create a report on failure.
      const refreshFailure = await admin.request('POST', '/api/reports', {
        projectId,
        title: 'Live report',
        refresh: true,
      });
      expect(refreshFailure.status).toBe(401);
      expect(refreshFailure.body.code).toBe('NO_CREDENTIALS');
      expect((await admin.request('GET', '/api/reports')).body.reports).toEqual([]);

      const created = await admin.request('POST', '/api/reports', {
        projectId,
        title: 'SEO keyword report',
        notes: 'Focus on the quick wins first.',
        password: 'client-pass',
        sections: ['summary', 'keywords', 'positions', 'notes'],
      });
      expect(created.status).toBe(201);
      expect(created.res.headers.get('cache-control')).toBe('no-store');
      expect(created.body.shareUrl).toMatch(/\/r\/[A-Za-z0-9_-]{20,}$/);
      expect(created.body.report).toMatchObject({
        projectId,
        projectName: 'Client Project',
        title: 'SEO keyword report',
        passwordProtected: true,
        status: 'active',
        viewCount: 0,
        snapshotVersion: 1,
      });
      expect(created.body.report.tokenHint).toHaveLength(6);
      const shareUrl = created.body.shareUrl as string;
      const shareToken = shareUrl.split('/r/')[1];
      const reportId = created.body.report.id as string;
      expect(JSON.stringify(created.body.report)).not.toContain(shareToken);
      expect(JSON.stringify(created.body.report)).not.toContain('password_hash');
      expect(JSON.stringify(created.body.report)).not.toContain('token_hash');

      const publicClient = new TestClient(test.base);
      const locked = await publicClient.request('GET', `/api/public/reports/${shareToken}`);
      expect(locked.status).toBe(200);
      expect(locked.res.headers.get('cache-control')).toBe('no-store');
      expect(locked.body).toEqual({ passwordRequired: true });

      const wrong = await publicClient.request('POST', `/api/public/reports/${shareToken}/unlock`, { password: 'wrong' });
      expect(wrong.status).toBe(401);
      expect(wrong.body.code).toBe('REPORT_PASSWORD_INVALID');

      const unlocked = await publicClient.request('POST', `/api/public/reports/${shareToken}/unlock`, { password: 'client-pass' });
      expect(unlocked.status).toBe(200);
      const snapshot = unlocked.body.snapshot as Record<string, any>;
      expect(snapshot).toMatchObject({
        snapshotVersion: 1,
        title: 'SEO keyword report',
        notes: 'Focus on the quick wins first.',
        refreshed: false,
        sections: ['summary', 'keywords', 'positions', 'notes'],
        project: { name: 'Client Project', description: 'Q1 content', targetDomain: 'example.com' },
        branding: { agencyName: 'Report Agency', workspaceName: 'Report Agency' },
        market: { location: { code: 2840, name: 'United States', iso: 'US' }, language: { code: 'en', name: 'English' } },
      });
      expect(snapshot.keywords).toHaveLength(2);
      expect(snapshot.keywords[0]).toMatchObject({ keyword: 'seo tools', volume: 1200, kd: 32, intent: 'commercial' });
      expect(snapshot.positions).toEqual({
        domain: 'example.com',
        items: [
          { keyword: 'seo tools', position: 4 },
          { keyword: 'keyword research', position: null },
        ],
        foundCount: 1,
        totalCount: 2,
      });
      const serialized = JSON.stringify(unlocked.body);
      for (const forbidden of ['cost', 'workspaceId', 'workspace_id', 'password_hash', 'token_hash', 'authorization', 'admin@example.com', 'projectId']) {
        expect(serialized).not.toContain(forbidden);
      }

      const detail = await admin.request('GET', `/api/reports/${reportId}`);
      expect(detail.status).toBe(200);
      expect(detail.body.report.viewCount).toBe(1);
      expect(detail.body.report.lastViewedAt).toBeTruthy();
      expect(detail.body.snapshot.keywords[0].keyword).toBe('seo tools');

      // Clearing the password makes the report readable directly and updates the stored snapshot title.
      const patched = await admin.request('PATCH', `/api/reports/${reportId}`, {
        title: 'Updated report title',
        password: null,
      });
      expect(patched.status).toBe(200);
      expect(patched.body.report).toMatchObject({ title: 'Updated report title', passwordProtected: false });
      const open = await publicClient.request('GET', `/api/public/reports/${shareToken}`);
      expect(open.status).toBe(200);
      expect(open.body.passwordRequired).toBe(false);
      expect(open.body.snapshot.title).toBe('Updated report title');
      expect((await admin.request('GET', `/api/reports/${reportId}`)).body.report.viewCount).toBe(2);

      const missing = await publicClient.request('GET', '/api/public/reports/not-a-real-token');
      expect(missing.status).toBe(404);
      expect(missing.body.code).toBe('REPORT_UNAVAILABLE');

      const revoked = await admin.request('POST', `/api/reports/${reportId}/revoke`);
      expect(revoked.status).toBe(200);
      expect(revoked.body.report.status).toBe('revoked');
      const afterRevoke = await publicClient.request('GET', `/api/public/reports/${shareToken}`);
      expect(afterRevoke.status).toBe(404);
      expect(afterRevoke.body.code).toBe('REPORT_UNAVAILABLE');
    } finally {
      await test.close();
    }
  });

  it('enforces expiry, report permissions, and workspace isolation', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup({ workspaceName: 'Agency A', email: 'admin@example.com' });
      const project = await admin.request('POST', '/api/lists', {
        name: 'A project',
        keywords: ['seo tools'],
        targetDomain: 'example.com',
      });
      const projectId = project.body.list.id as string;
      await seedCachedProjectData(projectId, ['seo tools'], new Date().toISOString());

      const adminReport = await admin.request('POST', '/api/reports', { projectId, title: 'Admin report' });
      expect(adminReport.status).toBe(201);
      const adminReportId = adminReport.body.report.id as string;
      const adminToken = (adminReport.body.shareUrl as string).split('/r/')[1];

      // Create an editor who must change the temporary password first.
      const member = await admin.request('POST', '/api/workspace/members', {
        email: 'editor@example.com',
        name: 'Editor One',
        role: 'editor',
        password: 'temporary password 1',
      });
      expect(member.status).toBe(201);
      const editor = new TestClient(test.base);
      await editor.login('editor@example.com', 'temporary password 1');
      await editor.request('POST', '/api/auth/change-password', {
        currentPassword: 'temporary password 1',
        newPassword: 'editor chosen password 2',
      });

      const editorList = await editor.request('GET', '/api/reports');
      expect(editorList.status).toBe(200);
      expect(editorList.body.reports).toHaveLength(1);

      const editorCreate = await editor.request('POST', '/api/reports', {
        projectId,
        title: 'Editor report',
        sections: ['summary', 'keywords'],
        keywordSelection: ['seo tools'],
      });
      expect(editorCreate.status).toBe(201);
      const editorReportId = editorCreate.body.report.id as string;

      const editorPatchAdmin = await editor.request('PATCH', `/api/reports/${adminReportId}`, { title: 'Hijack' });
      expect(editorPatchAdmin.status).toBe(403);
      expect(editorPatchAdmin.body.code).toBe('REPORT_FORBIDDEN');
      const editorRevokeAdmin = await editor.request('POST', `/api/reports/${adminReportId}/revoke`);
      expect(editorRevokeAdmin.status).toBe(403);
      expect(editorRevokeAdmin.body.code).toBe('REPORT_FORBIDDEN');
      const editorDeleteOwn = await editor.request('DELETE', `/api/reports/${editorReportId}`);
      expect(editorDeleteOwn.status).toBe(403);
      expect(editorDeleteOwn.body.code).toBe('ADMIN_ONLY');
      const editorRevokeOwn = await editor.request('POST', `/api/reports/${editorReportId}/revoke`);
      expect(editorRevokeOwn.status).toBe(200);

      // Expiry: set a future expiry via API, then simulate time passing in the database.
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const extension = await admin.request('PATCH', `/api/reports/${adminReportId}`, { expiresAt });
      expect(extension.status).toBe(200);
      expect(extension.body.report.expiresAt).toBe(expiresAt);
      test.db
        .prepare('UPDATE reports SET expires_at = ? WHERE id = ?')
        .run(new Date(Date.now() - 1000).toISOString(), adminReportId);
      const expired = await new TestClient(test.base).request('GET', `/api/public/reports/${adminToken}`);
      expect(expired.status).toBe(404);
      expect(expired.body.code).toBe('REPORT_UNAVAILABLE');
      const expiredDetail = await admin.request('GET', `/api/reports/${adminReportId}`);
      expect(expiredDetail.body.report.status).toBe('expired');

      // Second workspace cannot see or modify Agency A's reports.
      const now = new Date().toISOString();
      test.db.prepare('INSERT INTO workspaces (id, name, slug, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)').run(
        'ws_other',
        'Agency B',
        now,
        now,
      );
      test.db
        .prepare('INSERT INTO workspace_settings (workspace_id, budget_cap_usd, cache_ttl_hours, agency_name, updated_at) VALUES (?, 0, 168, ?, ?)')
        .run('ws_other', 'Agency B', now);
      test.db
        .prepare(
          `INSERT INTO users (id, email, name, password_hash, must_change_password, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`,
        )
        .run('usr_other', 'other@example.com', 'Other Admin', await hashPassword('other admin password 1'), now, now);
      test.db
        .prepare('INSERT INTO memberships (workspace_id, user_id, role, created_at) VALUES (?, ?, ?, ?)')
        .run('ws_other', 'usr_other', 'admin', now);

      const other = new TestClient(test.base);
      await other.login('other@example.com', 'other admin password 1');
      expect((await other.request('GET', '/api/reports')).body.reports).toEqual([]);
      expect((await other.request('GET', `/api/reports/${adminReportId}`)).status).toBe(404);
      expect((await other.request('PATCH', `/api/reports/${adminReportId}`, { title: 'Nope' })).status).toBe(404);
      expect((await other.request('POST', `/api/reports/${adminReportId}/revoke`)).status).toBe(404);
      expect((await other.request('DELETE', `/api/reports/${adminReportId}`)).status).toBe(404);

      // Admin can delete a report in their workspace; views cascade.
      const deleted = await admin.request('DELETE', `/api/reports/${adminReportId}`);
      expect(deleted.status).toBe(200);
      expect((await admin.request('GET', `/api/reports/${adminReportId}`)).status).toBe(404);
    } finally {
      await test.close();
    }
  });

  it('validates report input and supports keyword selection and optional sections', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();
      const project = await admin.request('POST', '/api/lists', {
        name: 'No domain project',
        keywords: ['seo tools', 'local seo'],
      });
      const projectId = project.body.list.id as string;

      expect((await admin.request('POST', '/api/reports', { projectId, title: '' })).status).toBe(400);
      expect((await admin.request('POST', '/api/reports', { projectId, title: 'Bad expiry', expiresAt: 'not-a-date' })).body.code).toBe(
        'INVALID_REPORT_EXPIRY',
      );
      expect((await admin.request('POST', '/api/reports', { projectId, title: 'Bad password', password: '123' })).body.code).toBe(
        'INVALID_REPORT_PASSWORD',
      );
      expect(
        (await admin.request('POST', '/api/reports', { projectId, title: 'Bad selection', keywordSelection: ['missing'] })).body.code,
      ).toBe('INVALID_KEYWORD_SELECTION');

      const created = await admin.request('POST', '/api/reports', {
        projectId,
        title: 'Partial report',
        keywordSelection: ['local seo'],
        sections: ['summary', 'keywords', 'positions'],
      });
      expect(created.status).toBe(201);
      const detail = await admin.request('GET', `/api/reports/${created.body.report.id}`);
      expect(detail.body.snapshot.sections).toEqual(['summary', 'keywords']);
      expect(detail.body.snapshot.keywords.map((row: { keyword: string }) => row.keyword)).toEqual(['local seo']);
      expect(detail.body.snapshot.positions).toBeNull();
      expect(detail.body.snapshot.dataAsOf).toBeNull();
    } finally {
      await test.close();
    }
  });
});
