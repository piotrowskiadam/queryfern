import type { KeywordRow, MonthlyPoint } from '../shared/types';

type Loose = Record<string, any>;

export function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function normalizeMonthly(raw: unknown): MonthlyPoint[] {
  if (!Array.isArray(raw)) return [];
  const points: MonthlyPoint[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const year = num((entry as Loose).year);
    const month = num((entry as Loose).month);
    const volume = num((entry as Loose).search_volume);
    if (year === null || month === null || month < 1 || month > 12) continue;
    points.push({ year: Math.trunc(year), month: Math.trunc(month), volume });
  }
  return points
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .slice(-24);
}

/** Normalizes keyword payloads from Keyword Overview, Keyword Suggestions and Keyword Ideas. */
export function normalizeKeywordItem(raw: Loose): KeywordRow {
  const info: Loose = raw?.keyword_info || {};
  const props: Loose = raw?.keyword_properties || {};
  const intentInfo: Loose = raw?.search_intent_info || {};
  const serpInfo: Loose = raw?.serp_info || {};
  const backlinks: Loose = raw?.avg_backlinks_info || {};
  const trend: Loose = info.search_volume_trend || {};

  const foreignRaw = intentInfo.foreign_intent;
  const foreignIntents = Array.isArray(foreignRaw)
    ? Array.from(new Set(foreignRaw.filter((value: unknown): value is string => typeof value === 'string')))
    : [];

  const featuresRaw = serpInfo.serp_item_types;
  const serpFeatures = Array.isArray(featuresRaw)
    ? Array.from(new Set(featuresRaw.filter((value: unknown): value is string => typeof value === 'string')))
    : [];

  const categoriesRaw = info.categories;
  const categories = Array.isArray(categoriesRaw)
    ? categoriesRaw.map((value: unknown) => num(value)).filter((value: number | null): value is number => value !== null)
    : [];

  return {
    keyword: String(raw?.keyword || '').trim().toLowerCase(),
    volume: num(info.search_volume),
    kd: num(props.keyword_difficulty),
    cpc: num(info.cpc),
    competition: num(info.competition),
    competitionLevel: str(info.competition_level),
    intent: str(intentInfo.main_intent),
    foreignIntents,
    trendMonthly: num(trend.monthly),
    trendQuarterly: num(trend.quarterly),
    trendYearly: num(trend.yearly),
    monthly: normalizeMonthly(info.monthly_searches),
    serpFeatures,
    coreKeyword: str(props.core_keyword),
    lastUpdated: str(info.last_updated_time),
    lowTopBid: num(info.low_top_of_page_bid),
    highTopBid: num(info.high_top_of_page_bid),
    avgBacklinks: num(backlinks.backlinks),
    avgReferringDomains: num(backlinks.referring_domains),
    avgMainDomainRank: num(backlinks.main_domain_rank),
    trafficPotential: null,
    tpKeywordsCount: null,
    tpTargetUrl: null,
    categories,
  };
}

export function sortRowsByVolume(rows: KeywordRow[]): KeywordRow[] {
  return [...rows].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || a.keyword.localeCompare(b.keyword));
}

export function dedupeRows(rows: KeywordRow[]): KeywordRow[] {
  const seen = new Set<string>();
  const result: KeywordRow[] = [];
  for (const row of rows) {
    const key = row.keyword.toLowerCase();
    if (!row.keyword || seen.has(key)) continue;
    seen.add(key);
    result.push(row);
  }
  return result;
}

/* ---------------------------- Keyword ideas ---------------------------- */

export function extractIdeaItems(type: 'matching' | 'related' | 'suggestions', result: Loose | undefined): Loose[] {
  const items = Array.isArray(result?.items) ? result!.items : [];
  if (type === 'related') {
    return items
      .map((item: Loose) => item?.keyword_data)
      .filter((item: Loose | undefined): item is Loose => Boolean(item && item.keyword));
  }
  return items.filter((item: Loose) => item && item.keyword);
}

/* ------------------------------- SERP ---------------------------------- */

const QUESTION_PREFIX = /^(what|how|why|when|where|who|which|can|is|are|do|does|did|should|will|would|could)\b/i;

export function isQuestionPhrase(keyword: string): boolean {
  return QUESTION_PREFIX.test(keyword.trim()) || keyword.trim().endsWith('?');
}

export function extractPeopleAlsoAsk(items: Loose[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item?.type !== 'people_also_ask' || !Array.isArray(item.items)) continue;
    for (const entry of item.items) {
      const title = str(entry?.title);
      if (!title) continue;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(title);
    }
  }
  return out.slice(0, 12);
}

export function extractRelatedSearches(items: Loose[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item?.type !== 'related_searches' || !Array.isArray(item.items)) continue;
    for (const entry of item.items) {
      const title = str(entry?.title);
      if (!title) continue;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(title);
    }
  }
  return out.slice(0, 20);
}

export function domainFromUrl(url: string | null | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

export function displayUrlFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.hostname.replace(/^www\./i, '')}${path}`.slice(0, 88);
  } catch {
    return url.slice(0, 88);
  }
}

export function isGoogleGotoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (!/(^|\.)google\.[a-z.]+$/i.test(parsed.hostname)) return false;
    return parsed.pathname.startsWith('/goto') || parsed.pathname.startsWith('/url') || parsed.pathname === '/search';
  } catch {
    return false;
  }
}

/** Fallback keyword parser used by client and tests. */
export function parseKeywordInput(raw: string, bulk = false): string[] {
  const pieces = bulk || /[\n,]/.test(raw) ? raw.split(/[\n,]+/) : [raw];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of pieces) {
    const keyword = piece.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!keyword || keyword.length > 120) continue;
    if (seen.has(keyword)) continue;
    seen.add(keyword);
    out.push(keyword);
  }
  return out;
}
