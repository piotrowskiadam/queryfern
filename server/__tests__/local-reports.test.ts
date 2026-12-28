import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const testDataDir = `/tmp/queryfern-local-reports-test-${process.pid}`;
vi.hoisted(() => {
  process.env.QUERYFERN_DATA_DIR = `/tmp/queryfern-local-reports-test-${process.pid}`;
  process.env.QUERYFERN_ENV_FILE = `/tmp/queryfern-local-reports-test-${process.pid}.env`;
  delete process.env.DATAFORSEO_API_KEY;
  delete process.env.DATAFORSEO_LOGIN;
  delete process.env.DATAFORSEO_PASSWORD;
});

import { createBaseApp, registerErrorHandlers, registerSharedRoutes } from '../app-core';
import { registerLocalReportRoutes } from '../local-reports';
import { cacheSet } from '../cache';
import type { KeywordRow, LanguageOption, LocationOption } from '../../shared/types';

beforeAll(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
  process.env.QUERYFERN_DATA_DIR = testDataDir;
  delete process.env.DATAFORSEO_API_KEY;
  delete process.env.DATAFORSEO_LOGIN;
  delete process.env.DATAFORSEO_PASSWORD;
});

afterAll(() => {
  fs.rmSync(testDataDir, { recursive: true, force: true });
});

async function startTestServer(): Promise<{ base: string; close: () => Promise<void> }> {
  const app = createBaseApp();
  registerSharedRoutes(app);
  registerLocalReportRoutes(app);
  registerErrorHandlers(app);
  const server = await new Promise<http.Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const US: LocationOption = { code: 2840, name: 'United States', iso: 'US', languages: [{ code: 'en', name: 'English' }] };
const EN: LanguageOption = { code: 'en', name: 'English' };

function sampleRow(keyword: string): KeywordRow {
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

describe('Freelancer local reports API', () => {
  it('creates, lists, reads, and deletes local snapshots without exposing credentials or costs', async () => {
    const test = await startTestServer();
    try {
      const listRes = await fetch(`${test.base}/api/lists`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Freelance Client',
          description: 'Q1 content',
          keywords: ['seo tools', 'keyword research'],
          targetDomain: 'https://example.com/path',
        }),
      });
      expect(listRes.status).toBe(201);
      const createdList = (await listRes.json()) as { list: { id: string } };
      const projectId = createdList.list.id;
      const cachedAt = new Date().toISOString();
      await seedCachedProjectData(projectId, ['seo tools', 'keyword research'], cachedAt);

      const listEmpty = await fetch(`${test.base}/api/reports`);
      expect(listEmpty.status).toBe(200);
      expect(await listEmpty.json()).toEqual({ reports: [] });

      const refreshFailure = await fetch(`${test.base}/api/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId, title: 'Live report', refresh: true }),
      });
      expect(refreshFailure.status).toBe(401);
      expect(((await refreshFailure.json()) as { code: string }).code).toBe('NO_CREDENTIALS');

      const createRes = await fetch(`${test.base}/api/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          title: 'SEO keyword report',
          notes: 'Focus on the quick wins first.',
          branding: { agencyName: 'Freelance Studio' },
          sections: ['summary', 'keywords', 'positions', 'notes'],
        }),
      });
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()) as { report: Record<string, any>; snapshot: Record<string, any> };
      expect(created.report).toMatchObject({
        projectId,
        projectName: 'Freelance Client',
        title: 'SEO keyword report',
        refreshed: false,
        keywordCount: 2,
        snapshotVersion: 1,
      });
      expect(created.snapshot).toMatchObject({
        snapshotVersion: 1,
        title: 'SEO keyword report',
        notes: 'Focus on the quick wins first.',
        refreshed: false,
        sections: ['summary', 'keywords', 'positions', 'notes'],
        project: { name: 'Freelance Client', description: 'Q1 content', targetDomain: 'example.com' },
        branding: { agencyName: 'Freelance Studio', workspaceName: 'Freelancer' },
      });
      expect(created.snapshot.keywords).toHaveLength(2);
      expect(created.snapshot.keywords[0]).toMatchObject({ keyword: 'seo tools', volume: 1200, kd: 32, intent: 'commercial' });
      expect(created.snapshot.positions).toEqual({
        domain: 'example.com',
        items: [
          { keyword: 'seo tools', position: 4 },
          { keyword: 'keyword research', position: null },
        ],
        foundCount: 1,
        totalCount: 2,
      });
      const serialized = JSON.stringify(created);
      for (const forbidden of ['cost', 'workspaceId', 'password_hash', 'token_hash', 'authorization', 'tpTargetUrl', 'categories']) {
        expect(serialized).not.toContain(forbidden);
      }
      const reportId = created.report.id as string;

      const listRes2 = await fetch(`${test.base}/api/reports`);
      const listed = (await listRes2.json()) as { reports: Array<Record<string, any>> };
      expect(listed.reports).toHaveLength(1);
      expect(listed.reports[0]).toMatchObject({ id: reportId, title: 'SEO keyword report', projectName: 'Freelance Client' });

      const detailRes = await fetch(`${test.base}/api/reports/${reportId}`);
      expect(detailRes.status).toBe(200);
      const detail = (await detailRes.json()) as { report: Record<string, any>; snapshot: Record<string, any> };
      expect(detail.snapshot.keywords[0].keyword).toBe('seo tools');
      const missing = await fetch(`${test.base}/api/reports/rep_missing`);
      expect(missing.status).toBe(404);
      expect(((await missing.json()) as { code: string }).code).toBe('REPORT_NOT_FOUND');

      const deleteRes = await fetch(`${test.base}/api/reports/${reportId}`, { method: 'DELETE' });
      expect(deleteRes.status).toBe(200);
      expect(await deleteRes.json()).toEqual({ ok: true });
      expect(await (await fetch(`${test.base}/api/reports`)).json()).toEqual({ reports: [] });
      expect((await fetch(`${test.base}/api/reports/${reportId}`)).status).toBe(404);
    } finally {
      await test.close();
    }
  });
});
