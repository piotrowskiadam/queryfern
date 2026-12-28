import type {
  KeywordList,
  KeywordRow,
  LanguageOption,
  ReportSectionId,
  ReportSnapshot,
  ReportSnapshotKeyword,
  ReportSnapshotPositions,
} from '../../shared/types';
import { AppError } from '../errors';

export const REPORT_SNAPSHOT_VERSION = 1 as const;
export const REPORT_SECTIONS: ReportSectionId[] = ['summary', 'positions', 'keywords', 'notes'];

const MAX_TITLE_LENGTH = 140;
const MAX_NOTES_LENGTH = 4000;
const MAX_BRANDING_NAME_LENGTH = 120;

export interface PositionResponseLike {
  domain: string;
  items: Array<{ keyword: string; position: number | null }>;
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
export function toSnapshotKeyword(row: KeywordRow): ReportSnapshotKeyword {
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

export function normalizeTitle(raw: unknown): string {
  const title = typeof raw === 'string' ? raw.trim() : '';
  if (!title || title.length > MAX_TITLE_LENGTH) {
    throw new AppError(400, `Enter a report title (up to ${MAX_TITLE_LENGTH} characters).`, 'INVALID_REPORT_TITLE');
  }
  return title;
}

export function normalizeNotes(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw new AppError(400, 'Notes must be text.', 'INVALID_REPORT_NOTES');
  const notes = raw.trim();
  if (notes.length > MAX_NOTES_LENGTH) {
    throw new AppError(400, `Report notes must be ${MAX_NOTES_LENGTH} characters or fewer.`, 'INVALID_REPORT_NOTES');
  }
  return notes || null;
}

export function normalizeSections(raw: unknown, hasTargetDomain: boolean): ReportSectionId[] {
  if (raw === undefined || raw === null) {
    return hasTargetDomain ? [...REPORT_SECTIONS] : REPORT_SECTIONS.filter((section) => section !== 'positions');
  }
  if (!Array.isArray(raw)) throw new AppError(400, 'Report sections must be a list.', 'INVALID_REPORT_SECTIONS');
  const ordered: ReportSectionId[] = [];
  for (const value of raw) {
    if (typeof value !== 'string' || !(REPORT_SECTIONS as string[]).includes(value)) continue;
    const section = value as ReportSectionId;
    if (section === 'positions' && !hasTargetDomain) continue;
    if (!ordered.includes(section)) ordered.push(section);
  }
  if (!ordered.length) throw new AppError(400, 'Choose at least one report section.', 'INVALID_REPORT_SECTIONS');
  return ordered;
}

export function selectKeywords(project: KeywordList, raw: unknown): string[] {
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

export function normalizeBrandingName(raw: unknown, fallback: string): string {
  if (raw && typeof raw === 'object' && typeof (raw as { agencyName?: unknown }).agencyName === 'string') {
    const candidate = (raw as { agencyName: string }).agencyName.trim();
    if (candidate.length > MAX_BRANDING_NAME_LENGTH) {
      throw new AppError(400, 'Agency name must be 120 characters or fewer.', 'INVALID_AGENCY_NAME');
    }
    if (candidate) return candidate;
  }
  return fallback;
}

export function toSnapshotPositions(
  project: KeywordList,
  response: PositionResponseLike | null,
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
  logoDataUrl?: string | null;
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
      ...(input.logoDataUrl ? { logoDataUrl: input.logoDataUrl } : {}),
    },
    keywords: input.rows.map(toSnapshotKeyword),
    positions: input.positions,
    notes: input.notes,
  };
}

export { emptyKeywordRow };
