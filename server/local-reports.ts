import crypto from 'node:crypto';
import type { Express } from 'express';
import type {
  KeywordList,
  KeywordRow,
  LocalReportCreateResponse,
  LocalReportDetailResponse,
  LocalReportListResponse,
  LocalReportMetadata,
  ReportSnapshot,
} from '../shared/types';
import { AppError } from './errors';
import { requireLanguage, requireLocation } from './locations';
import { getBulkOverview, getCachedOverviewItem } from './services/explorer';
import { getCachedListPositions, getListPositions } from './services/positions';
import {
  buildReportSnapshot,
  emptyKeywordRow,
  normalizeBrandingName,
  normalizeNotes,
  normalizeSections,
  normalizeTitle,
  REPORT_SNAPSHOT_VERSION,
  selectKeywords,
  toSnapshotPositions,
} from './services/report-snapshot';
import { getKeywordList, readJsonFile, writeJsonFile } from './store';

interface LocalReportRecord {
  id: string;
  projectId: string;
  createdAt: string;
  snapshot: ReportSnapshot;
}

interface LocalReportsFile {
  reports: LocalReportRecord[];
}

const MAX_LOCAL_REPORTS = 200;

function readRecords(): LocalReportRecord[] {
  const data = readJsonFile<LocalReportsFile>('reports.json', { reports: [] });
  if (!Array.isArray(data.reports)) return [];
  return data.reports.filter(
    (record): record is LocalReportRecord =>
      Boolean(record) &&
      typeof record.id === 'string' &&
      typeof record.projectId === 'string' &&
      typeof record.createdAt === 'string' &&
      Boolean(record.snapshot) &&
      typeof record.snapshot === 'object' &&
      typeof record.snapshot.title === 'string' &&
      Array.isArray(record.snapshot.keywords),
  );
}

function writeRecords(records: LocalReportRecord[]): void {
  writeJsonFile<LocalReportsFile>('reports.json', { reports: records });
}

function toMetadata(record: LocalReportRecord): LocalReportMetadata {
  const snapshot = record.snapshot;
  return {
    id: record.id,
    projectId: record.projectId,
    projectName: snapshot.project?.name || '',
    title: snapshot.title,
    createdAt: record.createdAt,
    dataAsOf: snapshot.dataAsOf ?? null,
    refreshed: Boolean(snapshot.refreshed),
    sections: Array.isArray(snapshot.sections) ? [...snapshot.sections] : [],
    keywordCount: Array.isArray(snapshot.keywords) ? snapshot.keywords.length : 0,
    snapshotVersion:
      typeof snapshot.snapshotVersion === 'number' ? snapshot.snapshotVersion : REPORT_SNAPSHOT_VERSION,
  };
}

export function listLocalReports(): LocalReportListResponse {
  const reports = readRecords()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toMetadata);
  return { reports };
}

export function getLocalReport(id: string): LocalReportDetailResponse {
  const record = readRecords().find((entry) => entry.id === id);
  if (!record) throw new AppError(404, 'Report not found.', 'REPORT_NOT_FOUND');
  return { report: toMetadata(record), snapshot: record.snapshot };
}

export function deleteLocalReport(id: string): void {
  const records = readRecords();
  const next = records.filter((entry) => entry.id !== id);
  if (next.length === records.length) throw new AppError(404, 'Report not found.', 'REPORT_NOT_FOUND');
  writeRecords(next);
}

export async function createLocalReport(rawBody: unknown): Promise<LocalReportCreateResponse> {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
  if (!projectId) throw new AppError(400, 'Choose a project to publish.', 'INVALID_PROJECT');

  const project = getKeywordList(projectId);
  if (!project.keywords.length) {
    throw new AppError(400, 'Add keywords to this list before publishing a report.', 'NO_KEYWORDS');
  }

  const title = normalizeTitle(body.title);
  const notes = normalizeNotes(body.notes);
  const sections = normalizeSections(body.sections, Boolean(project.targetDomain));
  const selectedKeywords = selectKeywords(project, body.keywordSelection);
  const refresh = body.refresh === true;

  const location = await requireLocation(body.location);
  const language = requireLanguage(location, body.language);
  const agencyName = normalizeBrandingName(body.branding, 'Queryfern');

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
      positionsResponse = await getListPositions({
        list: positionList,
        location: location.code,
        language: language.code,
        refresh: true,
      });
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
    workspaceName: 'Freelancer',
    agencyName,
    project,
    location,
    language,
    sections,
    rows,
    positions: sections.includes('positions')
      ? toSnapshotPositions(project, positionsResponse, selectedKeywords)
      : null,
    notes,
    generatedAt,
    dataAsOf,
    refreshed: refresh,
  });

  const record: LocalReportRecord = {
    id: `rep_${crypto.randomBytes(8).toString('hex')}`,
    projectId,
    createdAt: generatedAt,
    snapshot,
  };
  const records = readRecords();
  records.unshift(record);
  writeRecords(records.slice(0, MAX_LOCAL_REPORTS));
  return { report: toMetadata(record), snapshot };
}

export function registerLocalReportRoutes(app: Express): void {
  app.get('/api/reports', (_req, res) => {
    res.json(listLocalReports());
  });

  app.post('/api/reports', async (req, res) => {
    const data = await createLocalReport(req.body || {});
    res.status(201).json(data);
  });

  app.get('/api/reports/:id', (req, res) => {
    res.json(getLocalReport(String(req.params.id)));
  });

  app.delete('/api/reports/:id', (req, res) => {
    deleteLocalReport(String(req.params.id));
    res.json({ ok: true });
  });
}
