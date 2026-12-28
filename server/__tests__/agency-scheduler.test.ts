import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LanguageOption, LocationOption } from '../../shared/types';

const US: LocationOption = { code: 2840, name: 'United States', iso: 'US', languages: [{ code: 'en', name: 'English' }] };
const EN: LanguageOption = { code: 'en', name: 'English' };

vi.mock('../locations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../locations')>();
  return {
    ...actual,
    requireLocation: vi.fn(async () => US),
    requireLanguage: vi.fn(() => EN),
  };
});

vi.mock('../services/projects', () => ({
  refreshAllProjects: vi.fn(),
}));

vi.mock('../services/explorer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/explorer')>();
  return {
    ...actual,
    getSerp: vi.fn(),
  };
});

import { refreshAllProjects } from '../services/projects';
import { getSerp } from '../services/explorer';
import { openAgencyDatabase } from '../agency/db';
import { createAgencyApp } from '../agency/app';
import { createWorkspaceWithOwner } from '../agency/users';
import { createAgencyProjectStore } from '../agency/stores';
import { saveWorkspaceCredentials } from '../agency/workspace';
import {
  __test__ as scheduleHelpers,
  getProjectRefreshSchedule,
  processDueSchedules,
  runProjectScheduledRefresh,
  updateProjectRefreshSchedule,
} from '../agency/scheduler';

const ORIGINAL_ENCRYPTION_KEY = process.env.QUERYFERN_ENCRYPTION_KEY;

beforeAll(() => {
  process.env.QUERYFERN_ENCRYPTION_KEY = Buffer.alloc(32, 11).toString('base64');
});

afterAll(() => {
  if (ORIGINAL_ENCRYPTION_KEY === undefined) delete process.env.QUERYFERN_ENCRYPTION_KEY;
  else process.env.QUERYFERN_ENCRYPTION_KEY = ORIGINAL_ENCRYPTION_KEY;
});

beforeEach(() => {
  vi.mocked(refreshAllProjects).mockReset();
  vi.mocked(getSerp).mockReset();
});

interface TestServer {
  db: ReturnType<typeof openAgencyDatabase>;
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
      const [pair] = header.split(';');
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (name.endsWith('qf_session')) this.cookie = `${name}=${value}`;
    }
  }

  async request(method: string, path: string, body?: unknown): Promise<{ status: number; body: Record<string, any> }> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.cookie) headers.Cookie = this.cookie;
    if (method !== 'GET' && this.csrf) headers['X-CSRF-Token'] = this.csrf;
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
    return { status: res.status, body: parsed };
  }

  async setup(): Promise<Record<string, any>> {
    const res = await this.request('POST', '/api/setup', {
      workspaceName: 'Schedule Agency',
      name: 'Admin One',
      email: 'admin@example.com',
      password: 'correct horse battery staple',
    });
    this.csrf = String(res.body.csrfToken || '');
    return res.body;
  }
}

describe('Agency scheduled refresh helpers', () => {
  it('computes UTC schedule slots, due state, and next run for 1x and 2x daily schedules', () => {
    const once = { enabled: true, runsPerDay: 1 as const, startHourUtc: 3 };
    expect(scheduleHelpers.latestScheduledSlot(new Date('2026-01-01T02:59:00.000Z'), once).toISOString()).toBe('2025-12-31T03:00:00.000Z');
    expect(scheduleHelpers.latestScheduledSlot(new Date('2026-01-01T03:00:00.000Z'), once).toISOString()).toBe('2026-01-01T03:00:00.000Z');
    expect(scheduleHelpers.nextScheduledRun(new Date('2026-01-01T02:59:00.000Z'), once)).toBe('2026-01-01T03:00:00.000Z');
    expect(scheduleHelpers.nextScheduledRun(new Date('2026-01-01T03:00:00.000Z'), once)).toBe('2026-01-02T03:00:00.000Z');
    expect(scheduleHelpers.nextScheduledRun(new Date('2026-01-01T03:00:00.000Z'), { ...once, enabled: false })).toBeNull();

    const twice = { enabled: true, runsPerDay: 2 as const, startHourUtc: 3 };
    expect(scheduleHelpers.nextScheduledRun(new Date('2026-01-01T04:00:00.000Z'), twice)).toBe('2026-01-01T15:00:00.000Z');
    expect(scheduleHelpers.latestScheduledSlot(new Date('2026-01-01T14:59:00.000Z'), twice).toISOString()).toBe('2026-01-01T03:00:00.000Z');
    expect(scheduleHelpers.latestScheduledSlot(new Date('2026-01-01T15:00:00.000Z'), twice).toISOString()).toBe('2026-01-01T15:00:00.000Z');

    // A schedule enabled at 02:50 becomes due at 03:00, but not before.
    const refs = { setAt: '2026-01-01T02:50:00.000Z', lastRunAt: null };
    expect(scheduleHelpers.isScheduleDue(once, refs, new Date('2026-01-01T02:59:00.000Z'))).toBe(false);
    expect(scheduleHelpers.isScheduleDue(once, refs, new Date('2026-01-01T03:00:00.000Z'))).toBe(true);
    expect(
      scheduleHelpers.isScheduleDue(
        once,
        { ...refs, lastRunAt: '2026-01-01T03:00:05.000Z' },
        new Date('2026-01-01T03:01:00.000Z'),
      ),
    ).toBe(false);
  });
});

describe('Agency scheduled refresh API and runner', () => {
  it('lets admins read/update the schedule, validates fields, and skips runs without credentials', async () => {
    const test = await startTestServer();
    try {
      const admin = new TestClient(test.base);
      const setup = await admin.setup();
      const workspaceId = setup.workspace.id as string;

      const project = await admin.request('POST', '/api/lists', {
        name: 'Scheduled project',
        keywords: ['seo tools', 'keyword research'],
        targetDomain: 'example.com',
      });
      expect(project.status).toBe(201);
      const listId = project.body.list.id as string;
      const schedulePath = `/api/lists/${listId}/schedule`;

      const initial = await admin.request('GET', schedulePath);
      expect(initial.status).toBe(200);
      expect(initial.body.schedule).toMatchObject({
        enabled: false,
        runsPerDay: 1,
        startHourUtc: 3,
        includeSerp: true,
        locationCode: 2840,
        languageCode: 'en',
        lastRunAt: null,
        lastStatus: 'idle',
        lastSummary: null,
        nextRunAt: null,
      });
      expect((await admin.request('GET', '/api/lists/lst_missing/schedule')).status).toBe(404);

      const invalidRuns = await admin.request('PATCH', schedulePath, { runsPerDay: 3 });
      expect(invalidRuns.status).toBe(400);
      expect(invalidRuns.body.code).toBe('BAD_SCHEDULE');
      const invalidHour = await admin.request('PATCH', schedulePath, { startHourUtc: 24 });
      expect(invalidHour.status).toBe(400);
      expect(invalidHour.body.code).toBe('BAD_SCHEDULE');
      expect((await admin.request('PATCH', schedulePath, { enabled: 'yes' })).body.code).toBe('BAD_SCHEDULE');

      const updated = await admin.request('PATCH', schedulePath, {
        enabled: true,
        runsPerDay: 2,
        startHourUtc: 4,
        includeSerp: false,
        locationCode: 2840,
        languageCode: 'en',
      });
      expect(updated.status).toBe(200);
      expect(updated.body.schedule).toMatchObject({
        enabled: true,
        runsPerDay: 2,
        startHourUtc: 4,
        includeSerp: false,
        locationCode: 2840,
        languageCode: 'en',
      });
      expect(updated.body.schedule.nextRunAt).toBeTruthy();

      const audit = test.db
        .prepare('SELECT action, metadata_json FROM audit_log WHERE workspace_id = ? AND action = ?')
        .get(workspaceId, 'project.schedule_updated') as { action: string; metadata_json: string };
      expect(JSON.parse(audit.metadata_json)).toMatchObject({
        projectName: 'Scheduled project',
        enabled: true,
        runsPerDay: 2,
        startHourUtc: 4,
      });

      // Run now without stored DataForSEO credentials must finish as skipped, not call any paid service.
      const run = await admin.request('POST', `${schedulePath}/run`, {});
      expect(run.status).toBe(202);
      expect(run.body).toEqual({ started: true });
      let schedule = getProjectRefreshSchedule(test.db, workspaceId, listId);
      for (let attempt = 0; attempt < 40 && schedule.lastStatus === 'running'; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 25));
        schedule = getProjectRefreshSchedule(test.db, workspaceId, listId);
      }
      expect(schedule.lastStatus).toBe('skipped');
      expect(schedule.lastMessage).toMatch(/credentials/i);
      expect(schedule.lastRunAt).toBeTruthy();
      expect(refreshAllProjects).not.toHaveBeenCalled();
      expect(getSerp).not.toHaveBeenCalled();
    } finally {
      await test.close();
    }
  });

  it('refreshes only the scheduled project (overviews, positions, SERP snapshots) and records a summary', async () => {
    const db = openAgencyDatabase(':memory:');
    const created = await createWorkspaceWithOwner(db, {
      workspaceName: 'Scheduler Agency',
      name: 'Owner',
      email: 'scheduler@example.com',
      password: 'scheduler owner password 1',
    });
    const projectStore = createAgencyProjectStore(db, created.workspaceId, created.userId);
    const projectA = projectStore.createKeywordList({
      name: 'Project A',
      keywords: ['seo tools', 'keyword research'],
      targetDomain: 'example.com',
    });
    const projectB = projectStore.createKeywordList({
      name: 'Project B',
      keywords: ['local seo'],
    });
    saveWorkspaceCredentials(db, created.workspaceId, created.userId, {
      header: Buffer.from('scheduler@example.com:secret-key').toString('base64'),
      login: 'scheduler@example.com',
    });

    await updateProjectRefreshSchedule(db, created.workspaceId, created.userId, projectA.id, {
      enabled: true,
      runsPerDay: 1,
      startHourUtc: 3,
      includeSerp: true,
      locationCode: 2840,
      languageCode: 'en',
    });

    vi.mocked(refreshAllProjects).mockResolvedValue({
      refreshedAt: '2026-01-01T03:00:10.000Z',
      location: US,
      language: EN,
      totals: {
        lists: 1,
        activeLists: 1,
        listsWithDomain: 1,
        uniqueKeywords: 2,
        overviewFetched: 2,
        overviewMissing: [],
        positionChecks: 1,
        positionsChecked: 1,
        positionsFound: 1,
      },
      cost: { overview: 0.01224, positions: 0.01212, total: 0.02436 },
      lists: [],
      failures: [],
    });
    vi.mocked(getSerp).mockResolvedValue({ cost: 0.002 } as never);

    // Force a due state in the past so processDueSchedules picks Project A up.
    db.prepare(
      `UPDATE project_refresh_schedules
       SET set_at = ?, last_run_at = NULL, enabled = 1
       WHERE project_id = ?`,
    ).run('2025-12-31T00:00:00.000Z', projectA.id);

    const summaries = await processDueSchedules(db, {
      now: new Date('2026-01-01T03:00:00.000Z'),
      logger: () => undefined,
    });
    expect(summaries).toHaveLength(1);
    const summary = summaries[0];
    expect(summary).toMatchObject({
      projectId: projectA.id,
      projectName: 'Project A',
      lists: 1,
      activeLists: 1,
      uniqueKeywords: 2,
      overviewFetched: 2,
      overviewMissing: 0,
      positionsChecked: 1,
      positionsFound: 1,
      serpEnabled: true,
      serpFetched: 2,
      serpFailed: 0,
      failures: [],
      warnings: [],
    });
    expect(summary.cost.overview).toBeCloseTo(0.01224, 5);
    expect(summary.cost.positions).toBeCloseTo(0.01212, 5);
    expect(summary.cost.serp).toBeCloseTo(0.004, 5);
    expect(summary.cost.total).toBeCloseTo(0.02836, 5);
    expect(refreshAllProjects).toHaveBeenCalledWith({ location: 2840, language: 'en', listIds: [projectA.id] });
    expect(vi.mocked(getSerp)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(getSerp)).toHaveBeenCalledWith('seo tools', 2840, 'en', true, false);
    expect(vi.mocked(getSerp)).toHaveBeenCalledWith('keyword research', 2840, 'en', true, false);
    expect(vi.mocked(getSerp)).not.toHaveBeenCalledWith('local seo', 2840, 'en', true, false);

    const scheduleA = getProjectRefreshSchedule(db, created.workspaceId, projectA.id);
    expect(scheduleA.lastStatus).toBe('success');
    expect(scheduleA.lastMessage).toContain('Refreshed 2 keyword overviews for Project A');
    expect(scheduleA.lastMessage).toContain('2 SERP snapshots');
    expect(scheduleA.lastSummary?.projectId).toBe(projectA.id);
    expect(scheduleA.lastSummary?.cost.total).toBeCloseTo(0.02836, 5);
    expect(scheduleA.lastRunAt).toBeTruthy();

    const scheduleB = getProjectRefreshSchedule(db, created.workspaceId, projectB.id);
    expect(scheduleB.enabled).toBe(false);
    expect(scheduleB.lastStatus).toBe('idle');
    expect(scheduleB.lastRunAt).toBeNull();

    const audit = db
      .prepare('SELECT entity_id, metadata_json FROM audit_log WHERE workspace_id = ? AND action = ?')
      .get(created.workspaceId, 'project.schedule.refresh_completed') as { entity_id: string; metadata_json: string };
    expect(audit.entity_id).toBe(projectA.id);
    expect(JSON.parse(audit.metadata_json)).toMatchObject({ projectName: 'Project A', status: 'success' });

    // Running again at the same slot should not re-run because last_run_at marks this slot completed.
    vi.mocked(refreshAllProjects).mockClear();
    vi.mocked(getSerp).mockClear();
    const second = await processDueSchedules(db, {
      now: new Date('2026-01-01T03:05:00.000Z'),
      logger: () => undefined,
    });
    expect(second).toEqual([]);
    expect(refreshAllProjects).not.toHaveBeenCalled();

    // Force can still run a specific project manually; this also creates the schedule row on demand.
    const forced = await runProjectScheduledRefresh(db, created.workspaceId, projectB.id, {
      force: true,
      logger: () => undefined,
    });
    expect(forced?.projectId).toBe(projectB.id);
    expect(refreshAllProjects).toHaveBeenCalledWith({ location: 2840, language: 'en', listIds: [projectB.id] });
    expect(vi.mocked(getSerp)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getSerp)).toHaveBeenCalledWith('local seo', 2840, 'en', true, false);
  });
});
