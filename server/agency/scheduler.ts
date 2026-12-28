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
  refresh_schedule_enabled: number | null;
  refresh_schedule_runs_per_day: number | null;
  refresh_schedule_hour_utc: number | null;
  refresh_schedule_include_serp: number | null;
  refresh_schedule_location_code: number | null;
  refresh_schedule_language_code: string | null;
  refresh_schedule_set_at: string | null;
  refresh_schedule_last_run_at: string | null;
  refresh_schedule_last_status: string | null;
  refresh_schedule_last_message: string | null;
  refresh_schedule_last_summary_json: string | null;
}

interface ScheduleRefs {
  setAt: string | null;
  lastRunAt: string | null;
}

export interface ScheduledRefreshOptions {
  force?: boolean;
  now?: Date;
  logger?: (message: string) => void;
}

const runningWorkspaces = new Set<string>();

function defaultLogger(message: string): void {
  console.log(`[queryfern-agency] ${message}`);
}

function readScheduleRow(db: AgencyDatabase, workspaceId: string): ScheduleRow {
  const row = db
    .prepare(
      `SELECT refresh_schedule_enabled, refresh_schedule_runs_per_day, refresh_schedule_hour_utc,
              refresh_schedule_include_serp, refresh_schedule_location_code, refresh_schedule_language_code,
              refresh_schedule_set_at, refresh_schedule_last_run_at, refresh_schedule_last_status,
              refresh_schedule_last_message, refresh_schedule_last_summary_json
       FROM workspace_settings WHERE workspace_id = ?`,
    )
    .get(workspaceId) as ScheduleRow | undefined;
  return (
    row || {
      refresh_schedule_enabled: 0,
      refresh_schedule_runs_per_day: 1,
      refresh_schedule_hour_utc: DEFAULT_START_HOUR_UTC,
      refresh_schedule_include_serp: 1,
      refresh_schedule_location_code: DEFAULT_LOCATION_CODE,
      refresh_schedule_language_code: DEFAULT_LANGUAGE_CODE,
      refresh_schedule_set_at: null,
      refresh_schedule_last_run_at: null,
      refresh_schedule_last_status: null,
      refresh_schedule_last_message: null,
      refresh_schedule_last_summary_json: null,
    }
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

export function getRefreshSchedule(db: AgencyDatabase, workspaceId: string): AgencyRefreshSchedule {
  const row = readScheduleRow(db, workspaceId);
  const enabled = Boolean(row.refresh_schedule_enabled);
  const runsPerDay = clampRunsPerDay(row.refresh_schedule_runs_per_day);
  const startHourUtc = clampHour(row.refresh_schedule_hour_utc);
  const lastStatus =
    row.refresh_schedule_last_status && (SCHEDULE_STATUSES as string[]).includes(row.refresh_schedule_last_status)
      ? (row.refresh_schedule_last_status as AgencyRefreshScheduleStatus)
      : 'idle';
  return {
    enabled,
    runsPerDay,
    startHourUtc,
    includeSerp: row.refresh_schedule_include_serp === null ? true : Boolean(row.refresh_schedule_include_serp),
    locationCode: Number(row.refresh_schedule_location_code) > 0 ? Number(row.refresh_schedule_location_code) : DEFAULT_LOCATION_CODE,
    languageCode: row.refresh_schedule_language_code || DEFAULT_LANGUAGE_CODE,
    lastRunAt: row.refresh_schedule_last_run_at,
    lastStatus,
    lastMessage: row.refresh_schedule_last_message,
    lastSummary: parseSummary(row.refresh_schedule_last_summary_json),
    nextRunAt: nextScheduledRun(new Date(), { enabled, runsPerDay, startHourUtc }),
  };
}

function booleanPatch(value: unknown, fallback: boolean, field: string): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') {
    throw new AppError(400, `Schedule field “${field}” must be true or false.`, 'BAD_SCHEDULE');
  }
  return value;
}

export async function updateRefreshSchedule(
  db: AgencyDatabase,
  workspaceId: string,
  actorId: string,
  patch: UpdateAgencyRefreshScheduleInput | Record<string, unknown>,
): Promise<AgencyRefreshSchedule> {
  const current = getRefreshSchedule(db, workspaceId);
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
    `INSERT INTO workspace_settings (
       workspace_id, refresh_schedule_enabled, refresh_schedule_runs_per_day, refresh_schedule_hour_utc,
       refresh_schedule_include_serp, refresh_schedule_location_code, refresh_schedule_language_code,
       refresh_schedule_set_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(workspace_id) DO UPDATE SET
       refresh_schedule_enabled = excluded.refresh_schedule_enabled,
       refresh_schedule_runs_per_day = excluded.refresh_schedule_runs_per_day,
       refresh_schedule_hour_utc = excluded.refresh_schedule_hour_utc,
       refresh_schedule_include_serp = excluded.refresh_schedule_include_serp,
       refresh_schedule_location_code = excluded.refresh_schedule_location_code,
       refresh_schedule_language_code = excluded.refresh_schedule_language_code,
       refresh_schedule_set_at = excluded.refresh_schedule_set_at,
       updated_at = excluded.updated_at`,
  ).run(workspaceId, enabled ? 1 : 0, runsPerDay, startHourUtc, includeSerp ? 1 : 0, locationCode, languageCode, now, now);

  writeAudit(db, {
    workspaceId,
    userId: actorId,
    action: 'workspace.schedule_updated',
    entityType: 'workspace',
    entityId: workspaceId,
    metadata: { enabled, runsPerDay, startHourUtc, includeSerp, locationCode, languageCode },
  });
  return getRefreshSchedule(db, workspaceId);
}

function updateScheduleState(
  db: AgencyDatabase,
  workspaceId: string,
  state: { lastRunAt?: string; lastStatus: AgencyRefreshScheduleStatus; lastMessage: string; summary?: AgencyRefreshScheduleSummary | null },
): void {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE workspace_settings
     SET refresh_schedule_last_run_at = COALESCE(?, refresh_schedule_last_run_at),
         refresh_schedule_last_status = ?,
         refresh_schedule_last_message = ?,
         refresh_schedule_last_summary_json = ?,
         updated_at = ?
     WHERE workspace_id = ?`,
  ).run(
    state.lastRunAt ?? null,
    state.lastStatus,
    state.lastMessage,
    state.summary ? JSON.stringify(state.summary) : null,
    now,
    workspaceId,
  );
}

function finalizeRun(
  db: AgencyDatabase,
  workspaceId: string,
  status: AgencyRefreshScheduleStatus,
  message: string,
  summary: AgencyRefreshScheduleSummary | null,
): void {
  updateScheduleState(db, workspaceId, { lastStatus: status, lastMessage: message, summary });
  writeAudit(db, {
    workspaceId,
    userId: null,
    action: 'schedule.refresh_completed',
    entityType: 'workspace',
    entityId: workspaceId,
    metadata: {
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

export function isScheduledRefreshRunning(workspaceId: string): boolean {
  return runningWorkspaces.has(workspaceId);
}

/**
 * Executes a scheduled refresh for one workspace inside the Agency request context: all keyword overviews,
 * tracked-domain positions, and (when enabled) fast top-10 SERP preview snapshots for every unique keyword.
 * Respects workspace credentials and the monthly DataForSEO budget cap; stores a summary + audit entry.
 */
export async function runScheduledRefresh(
  db: AgencyDatabase,
  workspaceId: string,
  options: ScheduledRefreshOptions = {},
): Promise<AgencyRefreshScheduleSummary | null> {
  if (runningWorkspaces.has(workspaceId)) return null;
  const schedule = getRefreshSchedule(db, workspaceId);
  const row = readScheduleRow(db, workspaceId);
  const now = options.now ?? new Date();
  if (!options.force) {
    if (!schedule.enabled) return null;
    if (!isScheduleDue(schedule, { setAt: row.refresh_schedule_set_at, lastRunAt: row.refresh_schedule_last_run_at }, now)) {
      return null;
    }
  }
  runningWorkspaces.add(workspaceId);
  const logger = options.logger ?? defaultLogger;
  const startedMs = Date.now();
  const attemptAt = now.toISOString();
  updateScheduleState(db, workspaceId, {
    lastRunAt: attemptAt,
    lastStatus: 'running',
    lastMessage: 'Scheduled refresh is running…',
    summary: null,
  });
  logger(`scheduled refresh started for workspace ${workspaceId}`);

  try {
    const context = schedulerContext(db, workspaceId);
    return await runWithContext(context, async () => {
      if (!context.credentials) {
        const message = 'DataForSEO credentials are not configured for this workspace.';
        finalizeRun(db, workspaceId, 'skipped', message, null);
        logger(`scheduled refresh skipped (${message})`);
        return null;
      }
      const cap = context.settings.budgetCap;
      if (cap > 0 && getMonthSpent() >= cap) {
        const message = `Monthly DataForSEO budget cap of $${cap.toFixed(2)} reached.`;
        finalizeRun(db, workspaceId, 'skipped', message, null);
        logger(`scheduled refresh skipped (${message})`);
        return null;
      }
      const lists = allKeywordLists();
      const activeLists = lists.filter((list) => list.keywords.length > 0);
      if (!activeLists.length) {
        const message = 'No saved keywords to refresh.';
        finalizeRun(db, workspaceId, 'skipped', message, null);
        logger(`scheduled refresh skipped (${message})`);
        return null;
      }

      let location;
      let language;
      try {
        location = await requireLocation(schedule.locationCode);
        language = requireLanguage(location, schedule.languageCode);
      } catch (error) {
        const message = `Scheduled market is unavailable: ${errorMessage(error)}`;
        finalizeRun(db, workspaceId, 'failed', message, null);
        logger(`scheduled refresh failed (${message})`);
        return null;
      }

      let projectResult;
      try {
        projectResult = await refreshAllProjects({ location: location.code, language: language.code });
      } catch (error) {
        const message = errorMessage(error);
        finalizeRun(db, workspaceId, 'failed', message, null);
        logger(`scheduled refresh failed (${message})`);
        return null;
      }

      const failures: AgencyRefreshScheduleFailure[] = [...projectResult.failures];
      const warnings: string[] = [];
      let serpFetched = 0;
      let serpCost = 0;
      let serpFailed = 0;

      if (schedule.includeSerp) {
        const uniqueMap = new Map<string, string>();
        for (const list of activeLists) {
          for (const rawKeyword of list.keywords) {
            const keyword = rawKeyword.replace(/\s+/g, ' ').trim();
            if (keyword) uniqueMap.set(keyword.toLowerCase(), keyword);
          }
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
        refreshedAt: new Date().toISOString(),
        durationMs: Date.now() - startedMs,
        market: {
          locationCode: location.code,
          languageCode: language.code,
          locationName: location.name,
          languageName: language.name,
        },
        lists: projectResult.totals.lists,
        activeLists: projectResult.totals.activeLists,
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
        message = `Refreshed ${summary.overviewFetched} keyword overviews across ${summary.activeLists} projects${schedule.includeSerp ? ` and ${summary.serpFetched} SERP snapshots` : ''}.`;
      } else if (status === 'partial') {
        message = `Completed with warnings: ${failures.length} failed step${failures.length === 1 ? '' : 's'}${summary.overviewMissing ? `, ${summary.overviewMissing} keyword${summary.overviewMissing === 1 ? '' : 's'} without data` : ''}.`;
      } else {
        message = `Scheduled refresh failed: ${failures[0]?.message || 'no data could be fetched'}`;
      }
      finalizeRun(db, workspaceId, status, message, summary);
      logger(`scheduled refresh ${status} (${message})`);
      return summary;
    });
  } catch (error) {
    const message = errorMessage(error);
    finalizeRun(db, workspaceId, 'failed', message, null);
    logger(`scheduled refresh failed (${message})`);
    return null;
  } finally {
    runningWorkspaces.delete(workspaceId);
  }
}

export function startScheduledRefreshInBackground(db: AgencyDatabase, workspaceId: string): boolean {
  if (runningWorkspaces.has(workspaceId)) return false;
  void runScheduledRefresh(db, workspaceId, { force: true }).catch((error) => {
    console.error('[queryfern-agency] Scheduled refresh background error:', error);
  });
  return true;
}

/** Runs every enabled workspace schedule that is due (called by the scheduler tick and tests). */
export async function processDueSchedules(
  db: AgencyDatabase,
  options: { now?: Date; logger?: (message: string) => void } = {},
): Promise<AgencyRefreshScheduleSummary[]> {
  const now = options.now ?? new Date();
  const rows = db
    .prepare('SELECT workspace_id FROM workspace_settings WHERE refresh_schedule_enabled = 1')
    .all() as Array<{ workspace_id: string }>;
  const summaries: AgencyRefreshScheduleSummary[] = [];
  for (const row of rows) {
    const schedule = getRefreshSchedule(db, row.workspace_id);
    const raw = readScheduleRow(db, row.workspace_id);
    if (!isScheduleDue(schedule, { setAt: raw.refresh_schedule_set_at, lastRunAt: raw.refresh_schedule_last_run_at }, now)) continue;
    if (isScheduledRefreshRunning(row.workspace_id)) continue;
    const summary = await runScheduledRefresh(db, row.workspace_id, { now, logger: options.logger });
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
    `UPDATE workspace_settings
     SET refresh_schedule_last_status = 'failed',
         refresh_schedule_last_message = 'Scheduled refresh was interrupted by a server restart.',
         updated_at = ?
     WHERE refresh_schedule_last_status = 'running'`,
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
