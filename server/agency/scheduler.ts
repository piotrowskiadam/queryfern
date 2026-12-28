import type {
  AgencyRefreshSchedule,
  AgencyRefreshScheduleFailure,
  AgencyRefreshScheduleStatus,
  AgencyRefreshScheduleSummary,
  UpdateAgencyRefreshScheduleInput,
} from '../../shared/types';
import { AppError, errorMessage } from '../errors';
import { requireLanguage, requireLocation } from '../locations';
import { getSerp } from '../services/explorer';
import { refreshAllProjects } from '../services/projects';
import { allKeywordLists, getMonthSpent } from '../store';
import { runWithContext, type RequestContext } from '../context';
import { writeAudit } from './audit';
import type { AgencyDatabase } from './db';
import { createAgencyProjectStore, createAgencyUsageStore } from './stores';
import { getWorkspaceCredentials, getWorkspaceSettingsInfo } from './workspace';

const DEFAULT_START_HOUR_UTC = 3;
const DEFAULT_LOCATION_CODE = 2840;
const DEFAULT_LANGUAGE_CODE = 'en';
const SCHEDULE_STATUSES: AgencyRefreshScheduleStatus[] = ['idle', 'running', 'success', 'partial', 'skipped', 'failed'];

interface ScheduleRow {
  project_id: string;
  workspace_id: string;
  enabled: number | null;
  runs_per_day: number | null;
  hour_utc: number | null;
  include_serp: number | null;
  location_code: number | null;
  language_code: string | null;
  set_at: string | null;
  last_run_at: string | null;
  last_status: string | null;
  last_message: string | null;
  last_summary_json: string | null;
}

interface ScheduleRefs {
  setAt: string | null;
  lastRunAt: string | null;
}

interface ProjectRef {
  id: string;
  name: string;
}

export interface ScheduledRefreshOptions {
  force?: boolean;
  now?: Date;
  logger?: (message: string) => void;
}

const runningProjects = new Set<string>();

function lockKey(workspaceId: string, projectId: string): string {
  return `${workspaceId}:${projectId}`;
}

function defaultLogger(message: string): void {
  console.log(`[queryfern-agency] ${message}`);
}

function requireProject(db: AgencyDatabase, workspaceId: string, projectId: string): ProjectRef {
  const row = db
    .prepare('SELECT id, name FROM projects WHERE id = ? AND workspace_id = ?')
    .get(projectId, workspaceId) as ProjectRef | undefined;
  if (!row) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  return row;
}

function defaultRow(workspaceId: string, projectId: string): ScheduleRow {
  return {
    project_id: projectId,
    workspace_id: workspaceId,
    enabled: 0,
    runs_per_day: 1,
    hour_utc: DEFAULT_START_HOUR_UTC,
    include_serp: 1,
    location_code: DEFAULT_LOCATION_CODE,
    language_code: DEFAULT_LANGUAGE_CODE,
    set_at: null,
    last_run_at: null,
    last_status: null,
    last_message: null,
    last_summary_json: null,
  };
}

function readScheduleRow(db: AgencyDatabase, workspaceId: string, projectId: string): ScheduleRow | null {
  const row = db
    .prepare('SELECT * FROM project_refresh_schedules WHERE project_id = ? AND workspace_id = ?')
    .get(projectId, workspaceId) as ScheduleRow | undefined;
  return row ?? null;
}

function ensureScheduleRow(db: AgencyDatabase, workspaceId: string, projectId: string): void {
  const existing = readScheduleRow(db, workspaceId, projectId);
  if (existing) return;
  const now = new Date().toISOString();
  const defaults = defaultRow(workspaceId, projectId);
  db.prepare(
    `INSERT OR IGNORE INTO project_refresh_schedules
      (project_id, workspace_id, enabled, runs_per_day, hour_utc, include_serp, location_code, language_code, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    projectId,
    workspaceId,
    defaults.enabled,
    defaults.runs_per_day,
    defaults.hour_utc,
    defaults.include_serp,
    defaults.location_code,
    defaults.language_code,
    now,
  );
}

function clampRunsPerDay(value: unknown): 1 | 2 {
  return Number(value) === 2 ? 2 : 1;
}

function clampHour(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(23, Math.max(0, Math.trunc(parsed))) : DEFAULT_START_HOUR_UTC;
}

function scheduleSlots(runsPerDay: 1 | 2, startHourUtc: number): number[] {
  const first = clampHour(startHourUtc);
  return runsPerDay === 2 ? [first, (first + 12) % 24] : [first];
}

/** Most recent scheduled UTC slot at or before `now`. */
export function latestScheduledSlot(
  now: Date,
  schedule: Pick<AgencyRefreshSchedule, 'runsPerDay' | 'startHourUtc'>,
): Date {
  let latest: Date | null = null;
  for (const hour of scheduleSlots(schedule.runsPerDay, schedule.startHourUtc)) {
    let slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, 0, 0, 0));
    if (slot.getTime() > now.getTime()) slot = new Date(slot.getTime() - 24 * 60 * 60 * 1000);
    if (!latest || slot.getTime() > latest.getTime()) latest = slot;
  }
  return latest as Date;
}

/** Next scheduled UTC slot strictly after `now` (or null when disabled). */
export function nextScheduledRun(
  now: Date,
  schedule: Pick<AgencyRefreshSchedule, 'enabled' | 'runsPerDay' | 'startHourUtc'>,
): string | null {
  if (!schedule.enabled) return null;
  let next: Date | null = null;
  for (const hour of scheduleSlots(schedule.runsPerDay, schedule.startHourUtc)) {
    let slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, 0, 0, 0));
    if (slot.getTime() <= now.getTime()) slot = new Date(slot.getTime() + 24 * 60 * 60 * 1000);
    if (!next || slot.getTime() < next.getTime()) next = slot;
  }
  return next ? next.toISOString() : null;
}

export function isScheduleDue(
  schedule: Pick<AgencyRefreshSchedule, 'enabled' | 'runsPerDay' | 'startHourUtc'>,
  refs: ScheduleRefs,
  now: Date = new Date(),
): boolean {
  if (!schedule.enabled) return false;
  const latest = latestScheduledSlot(now, schedule).getTime();
  const lastAttempt = Math.max(
    refs.lastRunAt && Number.isFinite(Date.parse(refs.lastRunAt)) ? Date.parse(refs.lastRunAt) : 0,
    refs.setAt && Number.isFinite(Date.parse(refs.setAt)) ? Date.parse(refs.setAt) : 0,
  );
  return lastAttempt < latest;
}

function parseSummary(raw: string | null): AgencyRefreshScheduleSummary | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AgencyRefreshScheduleSummary;
    return parsed && typeof parsed === 'object' && parsed.market ? parsed : null;
  } catch {
    return null;
  }
}

function mapScheduleRow(row: ScheduleRow): AgencyRefreshSchedule {
  const enabled = Boolean(row.enabled);
  const runsPerDay = clampRunsPerDay(row.runs_per_day);
  const startHourUtc = clampHour(row.hour_utc);
  const lastStatus =
    row.last_status && (SCHEDULE_STATUSES as string[]).includes(row.last_status)
      ? (row.last_status as AgencyRefreshScheduleStatus)
      : 'idle';
  return {
    enabled,
    runsPerDay,
    startHourUtc,
    includeSerp: row.include_serp === null ? true : Boolean(row.include_serp),
    locationCode: Number(row.location_code) > 0 ? Number(row.location_code) : DEFAULT_LOCATION_CODE,
    languageCode: row.language_code || DEFAULT_LANGUAGE_CODE,
    lastRunAt: row.last_run_at,
    lastStatus,
    lastMessage: row.last_message,
    lastSummary: parseSummary(row.last_summary_json),
    nextRunAt: nextScheduledRun(new Date(), { enabled, runsPerDay, startHourUtc }),
  };
}

export function getProjectRefreshSchedule(
  db: AgencyDatabase,
  workspaceId: string,
  projectId: string,
): AgencyRefreshSchedule {
  requireProject(db, workspaceId, projectId);
  return mapScheduleRow(readScheduleRow(db, workspaceId, projectId) || defaultRow(workspaceId, projectId));
}

function booleanPatch(value: unknown, fallback: boolean, field: string): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') {
    throw new AppError(400, `Schedule field “${field}” must be true or false.`, 'BAD_SCHEDULE');
  }
  return value;
}

export async function updateProjectRefreshSchedule(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  projectId: string,
  patch: UpdateAgencyRefreshScheduleInput | Record<string, unknown>,
): Promise<AgencyRefreshSchedule> {
  const project = requireProject(db, workspaceId, projectId);
  const current = getProjectRefreshSchedule(db, workspaceId, projectId);
  const body = patch as Record<string, unknown>;
  const enabled = booleanPatch(body.enabled, current.enabled, 'enabled');
  const includeSerp = booleanPatch(body.includeSerp, current.includeSerp, 'includeSerp');

  let runsPerDay: 1 | 2 = current.runsPerDay;
  if (body.runsPerDay !== undefined) {
    const value = Number(body.runsPerDay);
    if (value !== 1 && value !== 2) {
      throw new AppError(400, 'Scheduled refresh can run 1 or 2 times per day.', 'BAD_SCHEDULE');
    }
    runsPerDay = value;
  }

  let startHourUtc = current.startHourUtc;
  if (body.startHourUtc !== undefined) {
    const value = Number(body.startHourUtc);
    if (!Number.isInteger(value) || value < 0 || value > 23) {
      throw new AppError(400, 'Start hour must be an integer between 0 and 23 (UTC).', 'BAD_SCHEDULE');
    }
    startHourUtc = value;
  }

  let locationCode = current.locationCode;
  let languageCode = current.languageCode;
  if (body.locationCode !== undefined || body.languageCode !== undefined) {
    const location = await requireLocation(body.locationCode !== undefined ? body.locationCode : current.locationCode);
    const language = requireLanguage(location, body.languageCode !== undefined ? body.languageCode : current.languageCode);
    locationCode = location.code;
    languageCode = language.code;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO project_refresh_schedules
      (project_id, workspace_id, enabled, runs_per_day, hour_utc, include_serp, location_code, language_code, set_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(project_id) DO UPDATE SET
       enabled = excluded.enabled,
       runs_per_day = excluded.runs_per_day,
       hour_utc = excluded.hour_utc,
       include_serp = excluded.include_serp,
       location_code = excluded.location_code,
       language_code = excluded.language_code,
       set_at = excluded.set_at,
       updated_at = excluded.updated_at`,
  ).run(projectId, workspaceId, enabled ? 1 : 0, runsPerDay, startHourUtc, includeSerp ? 1 : 0, locationCode, languageCode, now, now);

  writeAudit(db, {
    workspaceId,
    userId: actorId,
    action: 'project.schedule_updated',
    entityType: 'project',
    entityId: projectId,
    metadata: { projectName: project.name, enabled, runsPerDay, startHourUtc, includeSerp, locationCode, languageCode },
  });
  return getProjectRefreshSchedule(db, workspaceId, projectId);
}

function updateScheduleState(
  db: AgencyDatabase,
  workspaceId: string,
  projectId: string,
  state: { lastRunAt?: string; lastStatus: AgencyRefreshScheduleStatus; lastMessage: string; summary?: AgencyRefreshScheduleSummary | null },
): void {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE project_refresh_schedules
     SET last_run_at = COALESCE(?, last_run_at),
         last_status = ?,
         last_message = ?,
         last_summary_json = ?,
         updated_at = ?
     WHERE project_id = ? AND workspace_id = ?`,
  ).run(
    state.lastRunAt ?? null,
    state.lastStatus,
    state.lastMessage,
    state.summary ? JSON.stringify(state.summary) : null,
    now,
    projectId,
    workspaceId,
  );
}

function finalizeRun(
  db: AgencyDatabase,
  workspaceId: string,
  project: ProjectRef,
  status: AgencyRefreshScheduleStatus,
  message: string,
  summary: AgencyRefreshScheduleSummary | null,
): void {
  updateScheduleState(db, workspaceId, project.id, { lastStatus: status, lastMessage: message, summary });
  writeAudit(db, {
    workspaceId,
    userId: null,
    action: 'project.schedule.refresh_completed',
    entityType: 'project',
    entityId: project.id,
    metadata: {
      projectName: project.name,
      status,
      message,
      summary: summary
        ? {
            refreshedAt: summary.refreshedAt,
            uniqueKeywords: summary.uniqueKeywords,
            overviewFetched: summary.overviewFetched,
            positionsChecked: summary.positionsChecked,
            serpFetched: summary.serpFetched,
            serpFailed: summary.serpFailed,
            cost: summary.cost,
            failures: summary.failures.length,
          }
        : null,
    },
  });
}

function schedulerContext(db: AgencyDatabase, workspaceId: string): RequestContext {
  return {
    edition: 'agency',
    workspaceId,
    userId: null,
    role: 'admin',
    credentials: getWorkspaceCredentials(db, workspaceId),
    settings: getWorkspaceSettingsInfo(db, workspaceId),
    stores: {
      projects: createAgencyProjectStore(db, workspaceId, null),
      usage: createAgencyUsageStore(db, workspaceId),
    },
  };
}

function round6(value: number): number {
  return Number(value.toFixed(6));
}

export function isProjectScheduledRefreshRunning(workspaceId: string, projectId: string): boolean {
  return runningProjects.has(lockKey(workspaceId, projectId));
}

/**
 * Executes a scheduled refresh for a single project inside the Agency request context: keyword overviews,
 * tracked-domain positions, and (when enabled) fast top-10 SERP preview snapshots for the project's keywords.
 * Respects workspace credentials and monthly budget cap; stores a per-project summary + audit entry.
 */
export async function runProjectScheduledRefresh(
  db: AgencyDatabase,
  workspaceId: string,
  projectId: string,
  options: ScheduledRefreshOptions = {},
): Promise<AgencyRefreshScheduleSummary | null> {
  const key = lockKey(workspaceId, projectId);
  if (runningProjects.has(key)) return null;
  const project = requireProject(db, workspaceId, projectId);
  const schedule = getProjectRefreshSchedule(db, workspaceId, projectId);
  const row = readScheduleRow(db, workspaceId, projectId);
  const now = options.now ?? new Date();
  if (!options.force) {
    if (!schedule.enabled) return null;
    if (!isScheduleDue(schedule, { setAt: row?.set_at ?? null, lastRunAt: row?.last_run_at ?? null }, now)) return null;
  }
  runningProjects.add(key);
  const logger = options.logger ?? defaultLogger;
  const startedMs = Date.now();
  const attemptAt = now.toISOString();
  ensureScheduleRow(db, workspaceId, projectId);
  updateScheduleState(db, workspaceId, projectId, {
    lastRunAt: attemptAt,
    lastStatus: 'running',
    lastMessage: 'Scheduled refresh is running…',
    summary: null,
  });
  logger(`scheduled refresh started for project ${project.name} (${projectId})`);

  try {
    const context = schedulerContext(db, workspaceId);
    return await runWithContext(context, async () => {
      if (!context.credentials) {
        const message = 'DataForSEO credentials are not configured for this workspace.';
        finalizeRun(db, workspaceId, project, 'skipped', message, null);
        logger(`scheduled refresh skipped for ${project.name} (${message})`);
        return null;
      }
      const cap = context.settings.budgetCap;
      if (cap > 0 && getMonthSpent() >= cap) {
        const message = `Monthly DataForSEO budget cap of $${cap.toFixed(2)} reached.`;
        finalizeRun(db, workspaceId, project, 'skipped', message, null);
        logger(`scheduled refresh skipped for ${project.name} (${message})`);
        return null;
      }
      const projectList = allKeywordLists().find((list) => list.id === projectId);
      if (!projectList || projectList.keywords.length === 0) {
        const message = 'No saved keywords in this project to refresh.';
        finalizeRun(db, workspaceId, project, 'skipped', message, null);
        logger(`scheduled refresh skipped for ${project.name} (${message})`);
        return null;
      }

      let location;
      let language;
      try {
        location = await requireLocation(schedule.locationCode);
        language = requireLanguage(location, schedule.languageCode);
      } catch (error) {
        const message = `Scheduled market is unavailable: ${errorMessage(error)}`;
        finalizeRun(db, workspaceId, project, 'failed', message, null);
        logger(`scheduled refresh failed for ${project.name} (${message})`);
        return null;
      }

      let projectResult;
      try {
        projectResult = await refreshAllProjects({ location: location.code, language: language.code, listIds: [projectId] });
      } catch (error) {
        const message = errorMessage(error);
        finalizeRun(db, workspaceId, project, 'failed', message, null);
        logger(`scheduled refresh failed for ${project.name} (${message})`);
        return null;
      }

      const failures: AgencyRefreshScheduleFailure[] = [...projectResult.failures];
      const warnings: string[] = [];
      let serpFetched = 0;
      let serpCost = 0;
      let serpFailed = 0;

      if (schedule.includeSerp) {
        const uniqueMap = new Map<string, string>();
        for (const rawKeyword of projectList.keywords) {
          const keyword = rawKeyword.replace(/\s+/g, ' ').trim();
          if (keyword) uniqueMap.set(keyword.toLowerCase(), keyword);
        }
        for (const keyword of uniqueMap.values()) {
          try {
            const response = await getSerp(keyword, location.code, language.code, true, false);
            serpCost += response.cost;
            serpFetched += 1;
          } catch (error) {
            serpFailed += 1;
            failures.push({ scope: `SERP · ${keyword}`, message: errorMessage(error) });
            if (error instanceof AppError && ['BUDGET_CAP', 'NO_CREDENTIALS', 'DFS_UNAUTHORIZED'].includes(error.code)) {
              warnings.push(`SERP refresh stopped early: ${error.message}`);
              break;
            }
          }
        }
      }

      const cost = {
        overview: projectResult.cost.overview,
        positions: projectResult.cost.positions,
        serp: round6(serpCost),
        total: round6(projectResult.cost.total + serpCost),
      };
      const hadFailures = projectResult.failures.length > 0 || serpFailed > 0;
      const anySuccess =
        projectResult.totals.overviewFetched > 0 || projectResult.totals.positionsChecked > 0 || serpFetched > 0;
      let status: AgencyRefreshScheduleStatus = 'success';
      if (hadFailures || projectResult.totals.overviewMissing.length > 0 || warnings.length > 0) {
        status = anySuccess ? 'partial' : 'failed';
      }
      const summary: AgencyRefreshScheduleSummary = {
        projectId: project.id,
        projectName: project.name,
        refreshedAt: new Date().toISOString(),
        durationMs: Date.now() - startedMs,
        market: {
          locationCode: location.code,
          languageCode: language.code,
          locationName: location.name,
          languageName: language.name,
        },
        lists: 1,
        activeLists: 1,
        uniqueKeywords: projectResult.totals.uniqueKeywords,
        overviewFetched: projectResult.totals.overviewFetched,
        overviewMissing: projectResult.totals.overviewMissing.length,
        positionChecks: projectResult.totals.positionChecks,
        positionsChecked: projectResult.totals.positionsChecked,
        positionsFound: projectResult.totals.positionsFound,
        serpEnabled: schedule.includeSerp,
        serpFetched,
        serpFailed,
        cost,
        failures: failures.slice(0, 50),
        warnings,
      };
      let message: string;
      if (status === 'success') {
        message = `Refreshed ${summary.overviewFetched} keyword overviews for ${project.name}${schedule.includeSerp ? ` and ${summary.serpFetched} SERP snapshots` : ''}.`;
      } else if (status === 'partial') {
        message = `Completed with warnings: ${failures.length} failed step${failures.length === 1 ? '' : 's'}${summary.overviewMissing ? `, ${summary.overviewMissing} keyword${summary.overviewMissing === 1 ? '' : 's'} without data` : ''}.`;
      } else {
        message = `Scheduled refresh failed: ${failures[0]?.message || 'no data could be fetched'}`;
      }
      finalizeRun(db, workspaceId, project, status, message, summary);
      logger(`scheduled refresh ${status} for ${project.name} (${message})`);
      return summary;
    });
  } catch (error) {
    const message = errorMessage(error);
    finalizeRun(db, workspaceId, project, 'failed', message, null);
    logger(`scheduled refresh failed for ${project.name} (${message})`);
    return null;
  } finally {
    runningProjects.delete(key);
  }
}

export function startProjectScheduledRefreshInBackground(db: AgencyDatabase, workspaceId: string, projectId: string): boolean {
  if (runningProjects.has(lockKey(workspaceId, projectId))) return false;
  void runProjectScheduledRefresh(db, workspaceId, projectId, { force: true }).catch((error) => {
    console.error('[queryfern-agency] Project scheduled refresh background error:', error);
  });
  return true;
}

/** Runs every enabled project schedule that is due (called by the scheduler tick and tests). */
export async function processDueSchedules(
  db: AgencyDatabase,
  options: { now?: Date; logger?: (message: string) => void } = {},
): Promise<AgencyRefreshScheduleSummary[]> {
  const now = options.now ?? new Date();
  const rows = db
    .prepare(
      `SELECT s.workspace_id, s.project_id
       FROM project_refresh_schedules s
       JOIN projects p ON p.id = s.project_id AND p.workspace_id = s.workspace_id
       WHERE s.enabled = 1`,
    )
    .all() as Array<{ workspace_id: string; project_id: string }>;
  const summaries: AgencyRefreshScheduleSummary[] = [];
  for (const row of rows) {
    const schedule = getProjectRefreshSchedule(db, row.workspace_id, row.project_id);
    const raw = readScheduleRow(db, row.workspace_id, row.project_id);
    if (
      !isScheduleDue(schedule, { setAt: raw?.set_at ?? null, lastRunAt: raw?.last_run_at ?? null }, now) ||
      isProjectScheduledRefreshRunning(row.workspace_id, row.project_id)
    ) {
      continue;
    }
    const summary = await runProjectScheduledRefresh(db, row.workspace_id, row.project_id, { now, logger: options.logger });
    if (summary) summaries.push(summary);
  }
  return summaries;
}

export function startAgencyScheduler(
  db: AgencyDatabase,
  options: { intervalMs?: number; logger?: (message: string) => void } = {},
): { stop: () => void } {
  const intervalMs = Math.max(5_000, options.intervalMs ?? 60_000);
  const logger = options.logger ?? defaultLogger;
  // A run interrupted by shutdown/crash must not stay stuck as "running" in the UI.
  db.prepare(
    `UPDATE project_refresh_schedules
     SET last_status = 'failed',
         last_message = 'Scheduled refresh was interrupted by a server restart.',
         updated_at = ?
     WHERE last_status = 'running'`,
  ).run(new Date().toISOString());
  let stopped = false;
  let ticking = false;
  const tick = async () => {
    if (stopped || ticking) return;
    ticking = true;
    try {
      await processDueSchedules(db, { logger });
    } catch (error) {
      console.error('[queryfern-agency] Scheduler tick error:', error);
    } finally {
      ticking = false;
    }
  };
  void tick();
  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref?.();
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
  };
}

export const __test__ = { scheduleSlots, latestScheduledSlot, nextScheduledRun, isScheduleDue };
