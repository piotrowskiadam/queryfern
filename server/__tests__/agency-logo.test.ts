import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const testDataDir = `/tmp/queryfern-agency-logo-test-${process.pid}`;
vi.hoisted(() => {
  process.env.QUERYFERN_DATA_DIR = `/tmp/queryfern-agency-logo-test-${process.pid}`;
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString('base64');
  process.env.QUERYFERN_ENV_FILE = `/tmp/queryfern-agency-logo-test-${process.pid}.env`;
  delete process.env.DATAFORSEO_API_KEY;
  delete process.env.DATAFORSEO_LOGIN;
  delete process.env.DATAFORSEO_PASSWORD;
});

import { createAgencyApp } from '../agency/app';
import { openAgencyDatabase, type AgencyDatabase } from '../agency/db';

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=';
const PNG_DATA_URL = `data:image/png;base64,${PNG_BASE64}`;
const originalEnvFile = process.env.QUERYFERN_ENV_FILE;
const originalEncryptionKey = process.env.QUERYFERN_ENCRYPTION_KEY;

beforeAll(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
  process.env.QUERYFERN_DATA_DIR = testDataDir;
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString('base64');
  delete process.env.DATAFORSEO_API_KEY;
  delete process.env.DATAFORSEO_LOGIN;
  delete process.env.DATAFORSEO_PASSWORD;
});

afterAll(() => {
  if (originalEnvFile === undefined) delete process.env.QUERYFERN_ENV_FILE;
  else process.env.QUERYFERN_ENV_FILE = originalEnvFile;
  if (originalEncryptionKey === undefined) delete process.env.QUERYFERN_ENCRYPTION_KEY;
  else process.env.QUERYFERN_ENCRYPTION_KEY = originalEncryptionKey;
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

  async setup(): Promise<void> {
    const response = await this.request(
      'POST',
      '/api/setup',
      {
        workspaceName: 'Logo Agency',
        name: 'Admin One',
        email: 'admin@example.com',
        password: 'correct horse battery staple',
      },
      { withCsrf: false },
    );
    expect(response.status).toBe(201);
    this.csrf = String(response.body.csrfToken || '');
  }

  async login(email: string, password: string): Promise<{ status: number; body: Record<string, any> }> {
    const response = await this.request('POST', '/api/auth/login', { email, password }, { withCsrf: false });
    if (response.status === 200) this.csrf = String(response.body.csrfToken || '');
    return response;
  }
}

describe('Agency workspace logo', () => {
  it('validates uploads, serves the logo, embeds it in new report snapshots, and restricts management to admins', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      await admin.setup();

      const invalidType = await admin.request('PUT', '/api/workspace/logo', {
        dataUrl: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=',
      });
      expect(invalidType.status).toBe(400);
      expect(invalidType.body.code).toBe('INVALID_LOGO_TYPE');

      const invalidBytes = await admin.request('PUT', '/api/workspace/logo', {
        dataUrl: `data:image/png;base64,${Buffer.from('not an image').toString('base64')}`,
      });
      expect(invalidBytes.status).toBe(400);
      expect(invalidBytes.body.code).toBe('INVALID_LOGO');

      const tooLarge = await admin.request('PUT', '/api/workspace/logo', {
        dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from(PNG_BASE64, 'base64'), Buffer.alloc(1024 * 1024)]).toString('base64')}`,
      });
      expect(tooLarge.status).toBe(400);
      expect(tooLarge.body.code).toBe('LOGO_TOO_LARGE');

      const uploaded = await admin.request('PUT', '/api/workspace/logo', { dataUrl: PNG_DATA_URL });
      expect(uploaded.status).toBe(200);
      expect(uploaded.body.workspace).toMatchObject({ hasLogo: true });
      expect(uploaded.body.workspace.logoUrl).toMatch(/^\/api\/workspace\/logo\?v=/);

      const me = await admin.request('GET', '/api/auth/me');
      expect(me.body.workspace).toMatchObject({ hasLogo: true });
      expect(me.body.workspace.logoUrl).toMatch(/^\/api\/workspace\/logo\?v=/);

      const logoRes = await fetch(`${test.base}/api/workspace/logo`, { headers: { Cookie: admin.cookie } });
      expect(logoRes.status).toBe(200);
      expect(logoRes.headers.get('content-type')).toContain('image/png');
      expect(logoRes.headers.get('cache-control')).toContain('private');
      expect(Buffer.from(await logoRes.arrayBuffer()).equals(Buffer.from(PNG_BASE64, 'base64'))).toBe(true);

      const list = await admin.request('POST', '/api/lists', {
        name: 'Logo Client',
        keywords: ['seo tools'],
      });
      const projectId = list.body.list.id as string;

      const report = await admin.request('POST', '/api/reports', {
        projectId,
        title: 'Report with logo',
        sections: ['summary', 'keywords'],
      });
      expect(report.status).toBe(201);
      const reportDetail = await admin.request('GET', `/api/reports/${report.body.report.id}`);
      expect(reportDetail.body.snapshot.branding).toMatchObject({
        agencyName: 'Logo Agency',
        logoDataUrl: PNG_DATA_URL,
      });
      const shareUrl = report.body.shareUrl as string;
      const token = shareUrl.split('/r/')[1];
      const publicReport = await new TestClient(test.base).request('GET', `/api/public/reports/${token}`);
      expect(publicReport.status).toBe(200);
      expect(publicReport.body.snapshot.branding.logoDataUrl).toBe(PNG_DATA_URL);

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
      const editorLogo = await fetch(`${test.base}/api/workspace/logo`, { headers: { Cookie: editor.cookie } });
      expect(editorLogo.status).toBe(200);
      const editorUpload = await editor.request('PUT', '/api/workspace/logo', { dataUrl: PNG_DATA_URL });
      expect(editorUpload.status).toBe(403);
      expect(editorUpload.body.code).toBe('ADMIN_ONLY');
      const editorDelete = await editor.request('DELETE', '/api/workspace/logo');
      expect(editorDelete.status).toBe(403);
      expect(editorDelete.body.code).toBe('ADMIN_ONLY');

      const removed = await admin.request('DELETE', '/api/workspace/logo');
      expect(removed.status).toBe(200);
      expect(removed.body.workspace.hasLogo).toBe(false);
      expect(removed.body.workspace.logoUrl).toBeNull();
      const logoAfterRemove = await fetch(`${test.base}/api/workspace/logo`, { headers: { Cookie: admin.cookie } });
      expect(logoAfterRemove.status).toBe(404);

      const reportWithoutLogo = await admin.request('POST', '/api/reports', {
        projectId,
        title: 'Report without logo',
        sections: ['summary', 'keywords'],
      });
      expect(reportWithoutLogo.status).toBe(201);
      const reportWithoutLogoDetail = await admin.request('GET', `/api/reports/${reportWithoutLogo.body.report.id}`);
      expect(reportWithoutLogoDetail.body.snapshot.branding).not.toHaveProperty('logoDataUrl');

      const actions = (test.db.prepare("SELECT action FROM audit_log WHERE action LIKE 'workspace.logo_%' ORDER BY created_at ASC").all() as Array<{ action: string }>).map(
        (row) => row.action,
      );
      expect(actions).toEqual(expect.arrayContaining(['workspace.logo_updated', 'workspace.logo_cleared']));
    } finally {
      await test.close();
    }
  });
});
