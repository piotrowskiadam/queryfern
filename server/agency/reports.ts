import crypto from 'node:crypto';
import type {
  CreateReportInput,
  KeywordList,
  KeywordRow,
  LanguageOption,
  LocationOption,
  ReportDetailResponse,
  ReportMetadata,
  ReportSectionId,
  ReportSnapshot,
  ReportSnapshotKeyword,
  ReportSnapshotPositions,
  ReportStatus,
  UpdateReportInput,
} from '../../shared/types';
import { AppError } from '../errors';
import { requireLanguage, requireLocation } from '../locations';
import { getBulkOverview, getCachedOverviewItem } from '../services/explorer';
import { getCachedListPositions, getListPositions } from '../services/positions';
import { writeAudit } from './audit';
import { hashPassword, randomToken, sha256Hex, verifyPassword } from './crypto';
import { withAgencyTransaction, type AgencyDatabase } from './db';
import { createAgencyProjectStore } from './stores';
import { getWorkspaceInfo } from './workspace';

export const REPORT_SNAPSHOT_VERSION = 1 as const;
export const REPORT_SECTIONS: ReportSectionId[] = ['summary', 'keywords', 'positions', 'notes'];

const MAX_TITLE_LENGTH = 140;
const MAX_NOTES_LENGTH = 4000;
const REPORT_PASSWORD_MIN = 4;
const REPORT_PASSWORD_MAX = 200;

interface ReportRow {
  id: string;
  workspace_id: string;
  project_id: string;
  created_by: string | null;
  title: string;
  token_hash: string;
  token_hint: string;
  password_hash: string | null;
  branding_json: string | null;
  snapshot_json: string;
  supersedes_report_id: string | null;
  created_at: string;
  published_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  project_name: string;
  created_by_name: string | null;
  view_count: number;
  last_viewed_at: string | null;
}

const REPORT_SELECT = `
  SELECT r.*, p.name AS project_name, u.name AS created_by_name,
    (SELECT COUNT(*) FROM report_views v WHERE v.report_id = r.id) AS view_count,
    (SELECT MAX(v.viewed_at) FROM report_views v WHERE v.report_id = r.id) AS last_viewed_at
  FROM reports r
  JOIN projects p ON p.id = r.project_id
  LEFT JOIN users u ON u.id = r.created_by
`;

function parseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function emptyKeywordRow(keyword: string): KeywordRow {
  return {
    keyword,
    volume: null,
    kd: null,
    cpc: null,
    competition: null,
    competitionLevel: null,
    intent: null,
    foreignIntents: [],
    trendMonthly: null,
    trendQuarterly: null,
    trendYearly: null,
    monthly: [],
    serpFeatures: [],
    coreKeyword: null,
    lastUpdated: null,
    lowTopBid: null,
    highTopBid: null,
    avgBacklinks: null,
    avgReferringDomains: null,
    avgMainDomainRank: null,
    trafficPotential: null,
    tpKeywordsCount: null,
    tpTargetUrl: null,
    categories: [],
  };
}

/** Explicit whitelist mapping — never spread a KeywordRow into a public report. */
function toSnapshotKeyword(row: KeywordRow): ReportSnapshotKeyword {
  return {
    keyword: row.keyword,
    volume: row.volume ?? null,
    kd: row.kd ?? null,
    cpc: row.cpc ?? null,
    competition: row.competition ?? null,
    competitionLevel: row.competitionLevel ?? null,
    intent: row.intent ?? null,
    foreignIntents: Array.isArray(row.foreignIntents) ? [...row.foreignIntents] : [],
    trendMonthly: row.trendMonthly ?? null,
    trendQuarterly: row.trendQuarterly ?? null,
    trendYearly: row.trendYearly ?? null,
    monthly: Array.isArray(row.monthly)
      ? row.monthly.map((point) => ({ year: point.year, month: point.month, volume: point.volume ?? null }))
      : [],
    serpFeatures: Array.isArray(row.serpFeatures) ? [...row.serpFeatures] : [],
    coreKeyword: row.coreKeyword ?? null,
    lastUpdated: row.lastUpdated ?? null,
    lowTopBid: row.lowTopBid ?? null,
    highTopBid: row.highTopBid ?? null,
    avgBacklinks: row.avgBacklinks ?? null,
    avgReferringDomains: row.avgReferringDomains ?? null,
    avgMainDomainRank: row.avgMainDomainRank ?? null,
    trafficPotential: row.trafficPotential ?? null,
  };
}

function reportStatus(expiresAt: string | null, revokedAt: string | null): ReportStatus {
  if (revokedAt) return 'revoked';
  if (expiresAt && Date.parse(expiresAt) <= Date.now()) return 'expired';
  return 'active';
}

function toMetadata(row: ReportRow): ReportMetadata {
  const snapshot = parseJson<Partial<ReportSnapshot>>(row.snapshot_json, {});
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    title: row.title,
    createdBy: row.created_by ? { id: row.created_by, name: row.created_by_name || 'Unknown' } : null,
    tokenHint: row.token_hint,
    passwordProtected: Boolean(row.password_hash),
    status: reportStatus(row.expires_at, row.revoked_at),
    createdAt: row.created_at,
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    viewCount: Number(row.view_count || 0),
    lastViewedAt: row.last_viewed_at,
    supersedesReportId: row.supersedes_report_id,
    snapshotVersion: typeof snapshot.snapshotVersion === 'number' ? snapshot.snapshotVersion : REPORT_SNAPSHOT_VERSION,
  };
}

function parseSnapshot(row: { snapshot_json: string }): ReportSnapshot {
  try {
    const parsed = JSON.parse(row.snapshot_json) as ReportSnapshot;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.title !== 'string') throw new Error('bad snapshot');
    return parsed;
  } catch {
    throw new AppError(500, 'This report snapshot is unreadable.', 'REPORT_SNAPSHOT_INVALID');
  }
}

function normalizeTitle(raw: unknown): string {
  const title = typeof raw === 'string' ? raw.trim() : '';
  if (!title || title.length > MAX_TITLE_LENGTH) {
    throw new AppError(400, `Enter a report title (up to ${MAX_TITLE_LENGTH} characters).`, 'INVALID_REPORT_TITLE');
  }
  return title;
}

function normalizeNotes(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw new AppError(400, 'Notes must be text.', 'INVALID_REPORT_NOTES');
  const notes = raw.trim();
  if (notes.length > MAX_NOTES_LENGTH) {
    throw new AppError(400, `Report notes must be ${MAX_NOTES_LENGTH} characters or fewer.`, 'INVALID_REPORT_NOTES');
  }
  return notes || null;
}

function normalizeExpiry(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw !== 'string') throw new AppError(400, 'Enter a valid expiry date.', 'INVALID_REPORT_EXPIRY');
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) throw new AppError(400, 'Enter a valid expiry date.', 'INVALID_REPORT_EXPIRY');
  if (parsed <= Date.now()) throw new AppError(400, 'Report expiry must be in the future.', 'INVALID_REPORT_EXPIRY');
  return new Date(parsed).toISOString();
}

function normalizeReportPassword(raw: unknown, allowEmpty: boolean): string | null {
  if (raw === undefined || raw === null) {
    if (allowEmpty) return null;
    throw new AppError(400, 'Report password must be text.', 'INVALID_REPORT_PASSWORD');
  }
  if (typeof raw !== 'string') throw new AppError(400, 'Report password must be text.', 'INVALID_REPORT_PASSWORD');
  if (raw === '') {
    if (allowEmpty) return null;
    throw new AppError(400, `Use at least ${REPORT_PASSWORD_MIN} characters.`, 'INVALID_REPORT_PASSWORD');
  }
  if (raw.length < REPORT_PASSWORD_MIN || raw.length > REPORT_PASSWORD_MAX) {
    throw new AppError(
      400,
      `Report passwords must be between ${REPORT_PASSWORD_MIN} and ${REPORT_PASSWORD_MAX} characters.`,
      'INVALID_REPORT_PASSWORD',
    );
  }
  return raw;
}

function normalizeSections(raw: unknown, hasTargetDomain: boolean): ReportSectionId[] {
  if (raw === undefined || raw === null) {
    return hasTargetDomain ? [...REPORT_SECTIONS] : REPORT_SECTIONS.filter((section) => section !== 'positions');
  }
  if (!Array.isArray(raw)) throw new AppError(400, 'Report sections must be a list.', 'INVALID_REPORT_SECTIONS');
  const seen = new Set<ReportSectionId>();
  for (const value of raw) {
    if (typeof value === 'string' && (REPORT_SECTIONS as string[]).includes(value)) {
      seen.add(value as ReportSectionId);
    }
  }
  if (!hasTargetDomain) seen.delete('positions');
  const ordered = REPORT_SECTIONS.filter((section) => seen.has(section));
  if (!ordered.length) throw new AppError(400, 'Choose at least one report section.', 'INVALID_REPORT_SECTIONS');
  return ordered;
}

function selectKeywords(project: KeywordList, raw: unknown): string[] {
  if (raw === undefined || raw === null) return [...project.keywords];
  if (!Array.isArray(raw)) throw new AppError(400, 'Keyword selection must be a list.', 'INVALID_KEYWORD_SELECTION');
  const wanted = new Set(
    raw.filter((value): value is string => typeof value === 'string').map((value) => value.trim().toLowerCase()),
  );
  const selected = project.keywords.filter((keyword) => wanted.has(keyword.trim().toLowerCase()));
  if (!selected.length) {
    throw new AppError(400, 'Select at least one keyword from this project for the report.', 'INVALID_KEYWORD_SELECTION');
  }
  return selected;
}

function normalizeBrandingAgencyName(raw: unknown, fallback: string): string {
  if (raw && typeof raw === 'object' && typeof (raw as { agencyName?: unknown }).agencyName === 'string') {
    const candidate = (raw as { agencyName: string }).agencyName.trim();
    if (candidate.length > 120) {
      throw new AppError(400, 'Agency name must be 120 characters or fewer.', 'INVALID_AGENCY_NAME');
    }
    if (candidate) return candidate;
  }
  return fallback;
}

function toSnapshotPositions(
  project: KeywordList,
  response: Awaited<ReturnType<typeof getCachedListPositions>> | Awaited<ReturnType<typeof getListPositions>>,
  selected: string[],
): ReportSnapshotPositions | null {
  if (!project.targetDomain || !response) return null;
  const selectedOrder = new Map(selected.map((keyword, index) => [keyword.toLowerCase(), index]));
  const items = response.items
    .filter((item) => selectedOrder.has(item.keyword.toLowerCase()))
    .sort((a, b) => (selectedOrder.get(a.keyword.toLowerCase()) ?? 0) - (selectedOrder.get(b.keyword.toLowerCase()) ?? 0))
    .map((item) => ({ keyword: item.keyword, position: item.position }));
  return {
    domain: response.domain,
    items,
    foundCount: items.filter((item) => item.position !== null).length,
    totalCount: items.length,
  };
}

export interface BuiltReportSnapshotInput {
  title: string;
  workspaceName: string;
  agencyName: string;
  project: KeywordList;
  location: { code: number; name: string; iso: string };
  language: LanguageOption;
  sections: ReportSectionId[];
  rows: KeywordRow[];
  positions: ReportSnapshotPositions | null;
  notes: string | null;
  generatedAt: string;
  dataAsOf: string | null;
  refreshed: boolean;
}

/** Pure snapshot builder: explicit whitelist of fields that are safe to show on a public report link. */
export function buildReportSnapshot(input: BuiltReportSnapshotInput): ReportSnapshot {
  return {
    snapshotVersion: REPORT_SNAPSHOT_VERSION,
    title: input.title,
    generatedAt: input.generatedAt,
    dataAsOf: input.dataAsOf,
    refreshed: input.refreshed,
    market: {
      location: { code: input.location.code, name: input.location.name, iso: input.location.iso },
      language: { code: input.language.code, name: input.language.name },
    },
    sections: input.sections,
    project: {
      name: input.project.name,
      description: input.project.description || '',
      targetDomain: input.project.targetDomain ?? null,
    },
    branding: {
      agencyName: input.agencyName,
      workspaceName: input.workspaceName,
    },
    keywords: input.rows.map(toSnapshotKeyword),
    positions: input.positions,
    notes: input.notes,
  };
}

export function listReports(
  db: AgencyDatabase,
  workspaceId: string,
  projectId?: string | null,
): ReportMetadata[] {
  const rows = projectId
    ? (db
        .prepare(`${REPORT_SELECT} WHERE r.workspace_id = ? AND r.project_id = ? ORDER BY r.created_at DESC`)
        .all(workspaceId, projectId) as unknown as ReportRow[])
    : (db
        .prepare(`${REPORT_SELECT} WHERE r.workspace_id = ? ORDER BY r.created_at DESC`)
        .all(workspaceId) as unknown as ReportRow[]);
  return rows.map(toMetadata);
}

function findReportRow(db: AgencyDatabase, workspaceId: string, reportId: string): ReportRow | null {
  const row = db
    .prepare(`${REPORT_SELECT} WHERE r.workspace_id = ? AND r.id = ?`)
    .get(workspaceId, reportId) as unknown as ReportRow | undefined;
  return row ?? null;
}

function requireReportRow(db: AgencyDatabase, workspaceId: string, reportId: string): ReportRow {
  const row = findReportRow(db, workspaceId, reportId);
  if (!row) throw new AppError(404, 'Report not found.', 'REPORT_NOT_FOUND');
  return row;
}

function assertCanManage(row: ReportRow, actorId: string, role: 'admin' | 'editor' | undefined): void {
  if (role === 'admin') return;
  if (row.created_by && row.created_by === actorId) return;
  throw new AppError(403, 'You can only change reports you published.', 'REPORT_FORBIDDEN');
}

export function getReportDetail(db: AgencyDatabase, workspaceId: string, reportId: string): ReportDetailResponse {
  const row = requireReportRow(db, workspaceId, reportId);
  return { report: toMetadata(row), snapshot: parseSnapshot(row) };
}

export async function createReport(
  db: AgencyDatabase,
  input: {
    workspaceId: string;
    actorId: string;
    body: CreateReportInput | Record<string, unknown>;
  },
): Promise<{ report: ReportMetadata; token: string }> {
  const body = (input.body || {}) as Record<string, unknown>;
  const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
  if (!projectId) throw new AppError(400, 'Choose a project to publish.', 'INVALID_PROJECT');
  const projectStore = createAgencyProjectStore(db, input.workspaceId, input.actorId);
  const project = projectStore.getKeywordList(projectId);
  if (!project.keywords.length) {
    throw new AppError(400, 'Add keywords to this project before publishing a report.', 'NO_KEYWORDS');
  }

  const title = normalizeTitle(body.title);
  const notes = normalizeNotes(body.notes);
  const expiresAt = normalizeExpiry(body.expiresAt);
  const rawPassword = normalizeReportPassword(body.password, true);
  const passwordHash = rawPassword ? await hashPassword(rawPassword) : null;
  const sections = normalizeSections(body.sections, Boolean(project.targetDomain));
  const selectedKeywords = selectKeywords(project, body.keywordSelection);
  const refresh = body.refresh === true;

  const location = await requireLocation(body.location);
  const language = requireLanguage(location, body.language);
  const workspace = getWorkspaceInfo(db, input.workspaceId);
  const agencyName = normalizeBrandingAgencyName(body.branding, workspace.agencyName || workspace.name);

  let supersedesReportId: string | null = null;
  if (typeof body.supersedesReportId === 'string' && body.supersedesReportId.trim()) {
    const previous = requireReportRow(db, input.workspaceId, body.supersedesReportId.trim());
    if (previous.project_id !== project.id) {
      throw new AppError(400, 'A new report version must reference a report from the same project.', 'INVALID_SUPERSEDES_REPORT');
    }
    supersedesReportId = previous.id;
  }

  const rowsByKeyword = new Map<string, KeywordRow>();
  let dataAsOf: string | null = null;

  if (refresh) {
    const bulk = await getBulkOverview({
      keywords: selectedKeywords,
      location: location.code,
      language: language.code,
      refresh: true,
    });
    for (const row of bulk.rows) rowsByKeyword.set(row.keyword.toLowerCase(), row);
    dataAsOf = bulk.fetchedAt;
  } else {
    for (const keyword of selectedKeywords) {
      const cached = await getCachedOverviewItem(keyword, location.code, language.code);
      if (!cached) continue;
      rowsByKeyword.set(cached.keyword.toLowerCase(), cached.row);
      if (!dataAsOf || cached.cachedAt > dataAsOf) dataAsOf = cached.cachedAt;
    }
  }

  const rows: KeywordRow[] = selectedKeywords.map(
    (keyword) => rowsByKeyword.get(keyword.toLowerCase()) ?? emptyKeywordRow(keyword),
  );

  let positionsResponse: Awaited<ReturnType<typeof getCachedListPositions>> = null;
  const positionList: KeywordList = { ...project, keywords: selectedKeywords };
  if (project.targetDomain) {
    if (refresh) {
      positionsResponse = await getListPositions({ list: positionList, location: location.code, language: language.code, refresh: true });
    } else {
      positionsResponse = await getCachedListPositions(positionList, location, language);
    }
    if (positionsResponse && (!dataAsOf || positionsResponse.cachedAt > dataAsOf)) {
      dataAsOf = positionsResponse.cachedAt;
    }
  }

  const generatedAt = new Date().toISOString();
  const snapshot = buildReportSnapshot({
    title,
    workspaceName: workspace.name,
    agencyName,
    project,
    location,
    language,
    sections,
    rows,
    positions: sections.includes('positions') ? toSnapshotPositions(project, positionsResponse, selectedKeywords) : null,
    notes,
    generatedAt,
    dataAsOf,
    refreshed: refresh,
  });

  const id = `rep_${crypto.randomBytes(8).toString('hex')}`;
  const token = randomToken(32);
  const tokenHash = sha256Hex(token);
  const tokenHint = token.slice(-6);
  const now = generatedAt;

  withAgencyTransaction(db, () => {
    db.prepare(
      `INSERT INTO reports
        (id, workspace_id, project_id, created_by, title, token_hash, token_hint, password_hash, branding_json,
         snapshot_json, supersedes_report_id, created_at, published_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    ).run(
      id,
      input.workspaceId,
      project.id,
      input.actorId,
      title,
      tokenHash,
      tokenHint,
      passwordHash,
      JSON.stringify(snapshot.branding),
      JSON.stringify(snapshot),
      supersedesReportId,
      now,
      now,
      expiresAt,
    );
    writeAudit(db, {
      workspaceId: input.workspaceId,
      userId: input.actorId,
      action: 'report.published',
      entityType: 'report',
      entityId: id,
      metadata: { projectId: project.id, title, passwordProtected: Boolean(passwordHash), expiresAt, refreshed: refresh },
    });
  });

  return { report: toMetadata(requireReportRow(db, input.workspaceId, id)), token };
}

export async function updateReport(
  db: AgencyDatabase,
  input: {
    workspaceId: string;
    actorId: string;
    role?: 'admin' | 'editor';
    reportId: string;
    patch: UpdateReportInput | Record<string, unknown>;
  },
): Promise<ReportMetadata> {
  const patch = (input.patch || {}) as Record<string, unknown>;
  const row = requireReportRow(db, input.workspaceId, input.reportId);
  assertCanManage(row, input.actorId, input.role);

  let nextTitle = row.title;
  if (patch.title !== undefined) nextTitle = normalizeTitle(patch.title);

  let nextExpiry = row.expires_at;
  if (patch.expiresAt !== undefined) nextExpiry = normalizeExpiry(patch.expiresAt);

  let nextPasswordHash = row.password_hash;
  if (patch.password !== undefined) {
    const plain = normalizeReportPassword(patch.password, true);
    nextPasswordHash = plain ? await hashPassword(plain) : null;
  }

  let nextSnapshotJson = row.snapshot_json;
  if (nextTitle !== row.title) {
    const snapshot = parseSnapshot(row);
    snapshot.title = nextTitle;
    nextSnapshotJson = JSON.stringify(snapshot);
  }

  const changed: string[] = [];
  if (nextTitle !== row.title) changed.push('title');
  if (nextExpiry !== row.expires_at) changed.push('expiresAt');
  if (nextPasswordHash !== row.password_hash) changed.push('password');

  withAgencyTransaction(db, () => {
    db.prepare(
      `UPDATE reports SET title = ?, expires_at = ?, password_hash = ?, snapshot_json = ? WHERE id = ? AND workspace_id = ?`,
    ).run(nextTitle, nextExpiry, nextPasswordHash, nextSnapshotJson, row.id, input.workspaceId);
    if (changed.length) {
      writeAudit(db, {
        workspaceId: input.workspaceId,
        userId: input.actorId,
        action: 'report.updated',
        entityType: 'report',
        entityId: row.id,
        metadata: { fields: changed },
      });
    }
  });
  return toMetadata(requireReportRow(db, input.workspaceId, row.id));
}

export function revokeReport(
  db: AgencyDatabase,
  input: { workspaceId: string; actorId: string; role?: 'admin' | 'editor'; reportId: string },
): ReportMetadata {
  const row = requireReportRow(db, input.workspaceId, input.reportId);
  assertCanManage(row, input.actorId, input.role);
  if (!row.revoked_at) {
    const now = new Date().toISOString();
    withAgencyTransaction(db, () => {
      db.prepare('UPDATE reports SET revoked_at = ? WHERE id = ? AND workspace_id = ? AND revoked_at IS NULL').run(
        now,
        row.id,
        input.workspaceId,
      );
      writeAudit(db, {
        workspaceId: input.workspaceId,
        userId: input.actorId,
        action: 'report.revoked',
        entityType: 'report',
        entityId: row.id,
      });
    });
  }
  return toMetadata(requireReportRow(db, input.workspaceId, row.id));
}

export function deleteReport(
  db: AgencyDatabase,
  input: { workspaceId: string; actorId: string; role?: 'admin' | 'editor'; reportId: string },
): void {
  if (input.role !== 'admin') {
    throw new AppError(403, 'Admin access required to delete reports.', 'ADMIN_ONLY');
  }
  const row = requireReportRow(db, input.workspaceId, input.reportId);
  withAgencyTransaction(db, () => {
    db.prepare('DELETE FROM reports WHERE id = ? AND workspace_id = ?').run(row.id, input.workspaceId);
    writeAudit(db, {
      workspaceId: input.workspaceId,
      userId: input.actorId,
      action: 'report.deleted',
      entityType: 'report',
      entityId: row.id,
      metadata: { projectId: row.project_id, title: row.title },
    });
  });
}

/* ------------------------------------------------------------------ */
/* Public report access                                                */
/* ------------------------------------------------------------------ */

function findPublicReport(db: AgencyDatabase, token: string): ReportRow {
  const normalized = token.trim();
  if (!normalized) throw new AppError(404, 'This report link is unavailable.', 'REPORT_UNAVAILABLE');
  const row = db
    .prepare(`${REPORT_SELECT} WHERE r.token_hash = ? LIMIT 1`)
    .get(sha256Hex(normalized)) as unknown as ReportRow | undefined;
  if (!row) throw new AppError(404, 'This report link is unavailable.', 'REPORT_UNAVAILABLE');
  if (reportStatus(row.expires_at, row.revoked_at) !== 'active') {
    throw new AppError(404, 'This report link is unavailable.', 'REPORT_UNAVAILABLE');
  }
  return row;
}

/** Returns either a password prompt or the sanitized snapshot. Does not record a view. */
export async function getPublicReport(
  db: AgencyDatabase,
  token: string,
): Promise<{ passwordProtected: true; reportId: string } | { passwordProtected: false; reportId: string; snapshot: ReportSnapshot }> {
  const row = findPublicReport(db, token);
  if (row.password_hash) {
    return { passwordProtected: true, reportId: row.id };
  }
  return { passwordProtected: false, reportId: row.id, snapshot: parseSnapshot(row) };
}

export async function unlockPublicReport(
  db: AgencyDatabase,
  token: string,
  passwordRaw: unknown,
): Promise<{ reportId: string; snapshot: ReportSnapshot }> {
  const row = findPublicReport(db, token);
  if (row.password_hash) {
    const password = typeof passwordRaw === 'string' ? passwordRaw : '';
    const valid = await verifyPassword(password, row.password_hash);
    if (!valid) {
      throw new AppError(401, 'Incorrect report password.', 'REPORT_PASSWORD_INVALID');
    }
  }
  return { reportId: row.id, snapshot: parseSnapshot(row) };
}

export function recordReportView(
  db: AgencyDatabase,
  input: { reportId: string; ip?: string | null; userAgent?: string | null; now?: Date },
): void {
  const now = input.now ?? new Date();
  const day = now.toISOString().slice(0, 10);
  const viewerKey = sha256Hex(
    `qf-view:${input.reportId}:${day}:${input.ip || 'unknown'}:${input.userAgent || 'unknown'}`,
  );
  try {
    db.prepare('INSERT INTO report_views (id, report_id, viewed_at, viewer_key) VALUES (?, ?, ?, ?)').run(
      `rv_${crypto.randomBytes(8).toString('hex')}`,
      input.reportId,
      now.toISOString(),
      viewerKey,
    );
  } catch (error) {
    console.error('[queryfern-agency] Could not record report view:', error);
  }
}

// Re-export for tests and small helpers.
export const __test__ = {
  toSnapshotKeyword,
  reportStatus,
  normalizeSections,
  normalizeExpiry,
  normalizeReportPassword,
};
