import type {
  BulkOverviewResponse,
  BulkOverviewRow,
  CountryVolume,
  GlobalVolumeResponse,
  IdeaType,
  IdeasResponse,
  KeywordRow,
  LocationOption,
  LanguageOption,
  OverviewResponse,
  SerpResponse,
  SerpRow,
  TrafficPotentialResponse,
} from '../../shared/types';
import { AppError } from '../errors';
import { cacheGet, cacheSet, cacheTtlMs, withCache } from '../cache';
import { dfsPostTask } from '../dataforseo';
import { getSettingsInfo } from '../config';
import { countryName, requireLanguage, requireLocation } from '../locations';
import {
  dedupeRows,
  displayUrlFromUrl,
  domainFromUrl,
  extractIdeaItems,
  extractPeopleAlsoAsk,
  extractRelatedSearches,
  isGoogleGotoUrl,
  normalizeKeywordItem,
  normalizeMonthly,
  num,
  sortRowsByVolume,
  str,
} from '../normalize';

type Loose = Record<string, any>;

const DAY_MS = 24 * 60 * 60 * 1000;

function dataTtlMs(): number {
  return cacheTtlMs(getSettingsInfo().cacheTtlHours);
}

function serpTtlMs(): number {
  return Math.min(dataTtlMs(), 12 * 60 * 60 * 1000);
}

export function cleanKeyword(raw: unknown): string {
  const keyword = String(raw ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!keyword) throw new AppError(400, 'Enter a keyword to explore.', 'EMPTY_KEYWORD');
  if (keyword.length > 80) throw new AppError(400, 'Keywords must be 80 characters or fewer.', 'KEYWORD_TOO_LONG');
  return keyword;
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function truthy(raw: unknown): boolean {
  return raw === true || raw === 'true' || raw === '1' || raw === 1;
}

async function resolveContext(locationRaw: unknown, languageRaw: unknown): Promise<{
  location: LocationOption;
  language: LanguageOption;
}> {
  const location = await requireLocation(locationRaw);
  const language = requireLanguage(location, languageRaw);
  return { location, language };
}

interface CachedOverview {
  keyword: string;
  row: KeywordRow;
  fetchedAt: string;
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

export async function getOverview(
  rawKeyword: unknown,
  locationRaw: unknown,
  languageRaw: unknown,
  refresh = false,
): Promise<OverviewResponse> {
  const keyword = cleanKeyword(rawKeyword);
  const { location, language } = await resolveContext(locationRaw, languageRaw);
  const wrapped = await withCache<CachedOverview>(
    'overview',
    [keyword, location.code, language.code],
    dataTtlMs(),
    refresh,
    async () => {
      const { result, cost } = await dfsPostTask<Loose>(
        '/v3/dataforseo_labs/google/keyword_overview/live',
        {
          keywords: [keyword],
          location_code: location.code,
          language_code: language.code,
          include_serp_info: true,
        },
        `Keyword overview · ${keyword}`,
      );
      const items = Array.isArray(result[0]?.items) ? (result[0].items as Loose[]) : [];
      const item = items.find((entry) => String(entry?.keyword || '').toLowerCase() === keyword) || items[0];
      if (!item) {
        throw new AppError(
          404,
          `No keyword data found for “${keyword}” in ${location.name}. Check the spelling or try another market.`,
          'KEYWORD_NOT_FOUND',
        );
      }
      return {
        value: {
          keyword: String(item.keyword || keyword).toLowerCase(),
          row: normalizeKeywordItem(item),
          fetchedAt: new Date().toISOString(),
        },
        cost,
      };
    },
  );
  return {
    keyword: wrapped.value.keyword,
    row: wrapped.value.row,
    location,
    language,
    cached: wrapped.cached,
    cachedAt: wrapped.cachedAt,
    cost: wrapped.cost,
  };
}

/** Reads a cached overview row without ever triggering a paid DataForSEO request. */
export async function getCachedOverviewItem(
  rawKeyword: unknown,
  locationCode: number,
  languageCode: string,
): Promise<{ keyword: string; row: KeywordRow; fetchedAt: string; cachedAt: string } | null> {
  let keyword: string;
  try {
    keyword = cleanKeyword(rawKeyword);
  } catch {
    return null;
  }
  const hit = await cacheGet<CachedOverview>(
    'overview',
    [keyword, locationCode, languageCode],
    dataTtlMs(),
  );
  if (!hit) return null;
  return { ...hit.value, cachedAt: hit.cachedAt };
}

export async function getBulkOverview(input: {
  keywords: unknown;
  location?: unknown;
  language?: unknown;
  refresh?: boolean;
}): Promise<BulkOverviewResponse> {
  if (!Array.isArray(input.keywords)) throw new AppError(400, 'Provide a list of keywords.', 'BAD_KEYWORDS');
  const seen = new Set<string>();
  const requested: string[] = [];
  for (const raw of input.keywords) {
    if (typeof raw !== 'string') continue;
    let keyword: string;
    try {
      keyword = cleanKeyword(raw);
    } catch {
      continue;
    }
    if (seen.has(keyword)) continue;
    seen.add(keyword);
    requested.push(keyword);
  }
  if (!requested.length) throw new AppError(400, 'Add at least one valid keyword.', 'EMPTY_KEYWORD');
  if (requested.length > 100) throw new AppError(400, 'Bulk overview supports up to 100 keywords at a time.', 'TOO_MANY_KEYWORDS');

  const { location, language } = await resolveContext(input.location, input.language);
  const refresh = truthy(input.refresh);
  const ttl = dataTtlMs();

  const cached = new Map<string, CachedOverview & { cachedAt: string }>();
  const liveNeeded: string[] = [];
  if (!refresh) {
    for (const keyword of requested) {
      const hit = await cacheGet<CachedOverview>('overview', [keyword, location.code, language.code], ttl);
      if (hit) cached.set(keyword, { ...hit.value, cachedAt: hit.cachedAt });
      else liveNeeded.push(keyword);
    }
  } else {
    liveNeeded.push(...requested);
  }

  let liveCost = 0;
  const liveRows = new Map<string, KeywordRow>();
  const missing: string[] = [];
  const fetchedAt = new Date().toISOString();

  if (liveNeeded.length) {
    const { result, cost } = await dfsPostTask<Loose>(
      '/v3/dataforseo_labs/google/keyword_overview/live',
      {
        keywords: liveNeeded,
        location_code: location.code,
        language_code: language.code,
        include_serp_info: true,
      },
      `Bulk keyword overview · ${liveNeeded.length} keyword${liveNeeded.length === 1 ? '' : 's'}`,
    );
    liveCost = cost;
    const items = Array.isArray(result[0]?.items) ? (result[0].items as Loose[]) : [];
    const byKeyword = new Map<string, Loose>();
    for (const item of items) {
      const key = String(item?.keyword || '').toLowerCase();
      if (key) byKeyword.set(key, item);
    }
    for (const keyword of liveNeeded) {
      const item = byKeyword.get(keyword);
      if (!item) {
        missing.push(keyword);
        continue;
      }
      const row = normalizeKeywordItem(item);
      const canonical = String(item.keyword || keyword).toLowerCase();
      liveRows.set(keyword, row);
      await cacheSet(
        'overview',
        [keyword, location.code, language.code],
        { keyword: canonical, row, fetchedAt } satisfies CachedOverview,
        fetchedAt,
      );
    }
  }

  const rows: BulkOverviewRow[] = [];
  let cachedCount = 0;
  let liveCount = 0;
  const missingSet = new Set(missing);
  for (const keyword of requested) {
    const hit = cached.get(keyword);
    if (hit) {
      rows.push({ ...hit.row, cached: true });
      cachedCount += 1;
      continue;
    }
    const live = liveRows.get(keyword);
    if (live) {
      rows.push({ ...live, cached: false });
      liveCount += 1;
    } else if (!missingSet.has(keyword)) {
      missingSet.add(keyword);
    }
  }

  return {
    rows,
    missing: Array.from(missingSet),
    cost: liveCost,
    cachedCount,
    liveCount,
    fetchedAt,
    location,
    language,
  };
}

/* ------------------------------------------------------------------ */
/* Keyword ideas (Matching terms / Related terms / Suggestions)        */
/* ------------------------------------------------------------------ */

const IDEA_CONFIG: Record<
  IdeaType,
  { path: string; label: string; defaultLimit: number; maxLimit: number }
> = {
  matching: {
    path: '/v3/dataforseo_labs/google/keyword_suggestions/live',
    label: 'DataForSEO Labs · Keyword Suggestions',
    defaultLimit: 300,
    maxLimit: 500,
  },
  related: {
    path: '/v3/dataforseo_labs/google/related_keywords/live',
    label: 'DataForSEO Labs · Related Keywords',
    defaultLimit: 150,
    maxLimit: 300,
  },
  suggestions: {
    path: '/v3/keywords_data/google_ads/keywords_for_keywords/live',
    label: 'Google Ads keyword suggestions + DataForSEO KD & Intent',
    defaultLimit: 100,
    maxLimit: 200,
  },
};

function computeTrends(monthly: KeywordRow['monthly']): { monthly: number | null; quarterly: number | null; yearly: number | null } {
  const values = monthly.map((point) => point.volume);
  const last = values[values.length - 1];
  if (last === null || last === undefined) return { monthly: null, quarterly: null, yearly: null };
  const pct = (previous: number | null | undefined): number | null => {
    if (previous === null || previous === undefined || previous <= 0) return null;
    return Math.round(((last - previous) / previous) * 100);
  };
  return {
    monthly: pct(values[values.length - 2]),
    quarterly: pct(values[values.length - 4]),
    yearly: pct(values[values.length - 13]),
  };
}

function buildSuggestionRows(
  selected: Loose[],
  kdMap: Map<string, number>,
  intentMap: Map<string, { intent: string | null; foreign: string[] }>,
): KeywordRow[] {
  return selected.map((item) => {
    const keyword = String(item.keyword || '').trim().toLowerCase();
    const monthly = normalizeMonthly(item.monthly_searches);
    const trends = computeTrends(monthly);
    const competitionIndex = num(item.competition_index);
    const intent = intentMap.get(keyword);
    return {
      keyword,
      volume: num(item.search_volume),
      kd: kdMap.get(keyword) ?? null,
      cpc: num(item.cpc),
      competition: competitionIndex === null ? null : competitionIndex / 100,
      competitionLevel: str(item.competition),
      intent: intent?.intent ?? null,
      foreignIntents: intent?.foreign ?? [],
      trendMonthly: trends.monthly,
      trendQuarterly: trends.quarterly,
      trendYearly: trends.yearly,
      monthly,
      // Google Ads suggestions do not carry SERP feature data; Queryfern hides that column for this report.
      serpFeatures: [],
      coreKeyword: null,
      lastUpdated: null,
      lowTopBid: num(item.low_top_of_page_bid),
      highTopBid: num(item.high_top_of_page_bid),
      avgBacklinks: null,
      avgReferringDomains: null,
      avgMainDomainRank: null,
      trafficPotential: null,
      tpKeywordsCount: null,
      tpTargetUrl: null,
      categories: [],
    } satisfies KeywordRow;
  });
}

export async function getIdeas(input: {
  type: unknown;
  keyword: unknown;
  location?: unknown;
  language?: unknown;
  match?: unknown;
  depth?: unknown;
  limit?: unknown;
  refresh?: unknown;
}): Promise<IdeasResponse> {
  const type = String(input.type || 'matching') as IdeaType;
  if (!(type in IDEA_CONFIG)) throw new AppError(400, 'Unknown keyword ideas report.', 'BAD_IDEA_TYPE');
  const config = IDEA_CONFIG[type];
  const keyword = cleanKeyword(input.keyword);
  const { location, language } = await resolveContext(input.location, input.language);
  const refresh = truthy(input.refresh);
  const limit = clampInt(input.limit, config.defaultLimit, 20, config.maxLimit);
  const match = type === 'matching' && input.match === 'phrase' ? 'phrase' : 'terms';
  const depth = type === 'related' ? clampInt(input.depth, 2, 1, 3) : 0;

  const parts: Array<string | number | boolean> = [keyword, location.code, language.code, limit];
  if (type === 'matching') parts.push(match);
  if (type === 'related') parts.push(depth);

  const wrapped = await withCache<{
    items: KeywordRow[];
    totalAvailable: number;
    itemsCount: number;
  }>('ideas-' + type, parts, dataTtlMs(), refresh, async () => {
    /* Search suggestions: Google Ads "keywords for keywords", enriched with Labs KD + intent. */
    if (type === 'suggestions') {
      const suggestionsRes = await dfsPostTask<Loose>(
        config.path,
        {
          keywords: [keyword],
          location_code: location.code,
          language_code: language.code,
          sort_by: 'search_volume',
          include_adult_keywords: false,
        },
        `Search suggestions · ${keyword}`,
      );
      let totalCost = suggestionsRes.cost;
      const rawItems = Array.isArray(suggestionsRes.result) ? (suggestionsRes.result as Loose[]) : [];
      const seen = new Set<string>();
      const selected: Loose[] = [];
      for (const item of rawItems) {
        const kw = String(item?.keyword || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!kw || kw.length > 80 || seen.has(kw)) continue;
        seen.add(kw);
        selected.push(item);
        if (selected.length >= limit) break;
      }

      const kdMap = new Map<string, number>();
      const intentMap = new Map<string, { intent: string | null; foreign: string[] }>();
      if (selected.length) {
        const keywords = selected.map((item) => String(item.keyword).trim().toLowerCase());
        const [kdRes, intentRes] = await Promise.allSettled([
          dfsPostTask<Loose>(
            '/v3/dataforseo_labs/google/bulk_keyword_difficulty/live',
            { keywords, location_code: location.code, language_code: language.code },
            `Difficulty for suggestions · ${keyword}`,
          ),
          dfsPostTask<Loose>(
            '/v3/dataforseo_labs/google/search_intent/live',
            { keywords },
            `Intent for suggestions · ${keyword}`,
          ),
        ]);
        if (kdRes.status === 'fulfilled') {
          totalCost += kdRes.value.cost;
          const items = Array.isArray(kdRes.value.result[0]?.items) ? (kdRes.value.result[0].items as Loose[]) : [];
          for (const item of items) {
            const kw = String(item?.keyword || '').toLowerCase();
            const difficulty = num(item?.keyword_difficulty);
            if (kw && difficulty !== null) kdMap.set(kw, difficulty);
          }
        }
        if (intentRes.status === 'fulfilled') {
          totalCost += intentRes.value.cost;
          const items = Array.isArray(intentRes.value.result[0]?.items) ? (intentRes.value.result[0].items as Loose[]) : [];
          for (const item of items) {
            const kw = String(item?.keyword || '').toLowerCase();
            const main = str(item?.keyword_intent?.label);
            const secondary = Array.isArray(item?.secondary_keyword_intents)
              ? (item.secondary_keyword_intents as Loose[]).map((entry) => str(entry?.label)).filter((entry): entry is string => Boolean(entry))
              : [];
            if (kw) intentMap.set(kw, { intent: main, foreign: Array.from(new Set(secondary)) });
          }
        }
      }

      const rows = sortRowsByVolume(dedupeRows(buildSuggestionRows(selected, kdMap, intentMap)));
      return {
        value: {
          items: rows,
          totalAvailable: rawItems.length,
          itemsCount: rows.length,
        },
        cost: totalCost,
      };
    }

    let task: Record<string, unknown>;
    if (type === 'matching') {
      task = {
        keyword,
        location_code: location.code,
        language_code: language.code,
        include_seed_keyword: true,
        include_serp_info: true,
        ignore_synonyms: true,
        exact_match: match === 'phrase',
        limit,
        order_by: ['keyword_info.search_volume,desc'],
      };
    } else {
      task = {
        keyword,
        location_code: location.code,
        language_code: language.code,
        depth,
        include_seed_keyword: true,
        include_serp_info: true,
        ignore_synonyms: true,
        limit,
        order_by: ['keyword_data.keyword_info.search_volume,desc'],
      };
    }

    const { result, cost } = await dfsPostTask<Loose>(
      config.path,
      task,
      `${type === 'matching' ? 'Matching terms' : 'Related terms'} · ${keyword}`,
    );
    const resultItem = result[0];
    const rawItems = extractIdeaItems(type, resultItem);
    const normalized = sortRowsByVolume(dedupeRows(rawItems.map((item) => normalizeKeywordItem(item))));
    const totalAvailable = num(resultItem?.total_count) ?? normalized.length;
    return {
      value: {
        items: normalized,
        totalAvailable,
        itemsCount: normalized.length,
      },
      cost,
    };
  });

  const params: Record<string, string | number | boolean> = { limit };
  if (type === 'matching') params.match = match;
  if (type === 'related') params.depth = depth;

  return {
    type,
    seedKeyword: keyword,
    items: wrapped.value.items,
    totalAvailable: wrapped.value.totalAvailable,
    itemsCount: wrapped.value.itemsCount,
    sourceLabel: config.label,
    params,
    cached: wrapped.cached,
    cachedAt: wrapped.cachedAt,
    cost: wrapped.cost,
  };
}

/* ------------------------------------------------------------------ */
/* Global search volume (clickstream, worldwide)                       */
/* ------------------------------------------------------------------ */

const GLOBAL_VOLUME_TTL_MS = 30 * DAY_MS;

/** Returns already-cached worldwide volume without ever triggering a paid request. */
export async function peekGlobalVolume(rawKeyword: unknown): Promise<GlobalVolumeResponse | null> {
  let keyword: string;
  try {
    keyword = cleanKeyword(rawKeyword);
  } catch {
    return null;
  }
  const hit = await cacheGet<{ searchVolume: number | null; countries: CountryVolume[] }>(
    'global-volume',
    [keyword],
    GLOBAL_VOLUME_TTL_MS,
  );
  if (!hit) return null;
  return {
    keyword,
    searchVolume: hit.value.searchVolume,
    countries: hit.value.countries,
    cached: true,
    cachedAt: hit.cachedAt,
    cost: 0,
  };
}

export async function getGlobalVolume(rawKeyword: unknown, refreshRaw: unknown): Promise<GlobalVolumeResponse> {
  const keyword = cleanKeyword(rawKeyword);
  const refresh = truthy(refreshRaw);
  const wrapped = await withCache<{ searchVolume: number | null; countries: CountryVolume[] }>(
    'global-volume',
    [keyword],
    GLOBAL_VOLUME_TTL_MS,
    refresh,
    async () => {
      const { result, cost } = await dfsPostTask<Loose>(
        '/v3/keywords_data/clickstream_data/global_search_volume/live',
        { keywords: [keyword] },
        `Global volume · ${keyword}`,
      );
      const items = Array.isArray(result[0]?.items) ? (result[0].items as Loose[]) : [];
      const item = items.find((entry) => String(entry?.keyword || '').toLowerCase() === keyword) || items[0];
      const distribution = Array.isArray(item?.country_distribution) ? (item.country_distribution as Loose[]) : [];
      const countries: CountryVolume[] = distribution
        .map((entry) => {
          const code = String(entry?.country_iso_code || '').toUpperCase();
          return {
            code,
            name: countryName(code),
            volume: num(entry?.search_volume) ?? 0,
            percentage: num(entry?.percentage) ?? 0,
          };
        })
        .filter((entry) => entry.code && entry.volume > 0)
        .sort((a, b) => b.volume - a.volume)
        .slice(0, 24);
      return {
        value: { searchVolume: num(item?.search_volume), countries },
        cost,
      };
    },
  );
  return {
    keyword,
    searchVolume: wrapped.value.searchVolume,
    countries: wrapped.value.countries,
    cached: wrapped.cached,
    cachedAt: wrapped.cachedAt,
    cost: wrapped.cost,
  };
}

/* ------------------------------------------------------------------ */
/* Traffic Potential (ETV of #1 page for top-10 ranking keywords)      */
/* ------------------------------------------------------------------ */

export async function getTrafficPotential(input: {
  targetUrl: unknown;
  location?: unknown;
  language?: unknown;
  refresh?: unknown;
}): Promise<TrafficPotentialResponse> {
  const rawUrl = String(input.targetUrl || '').trim();
  let targetUrl: string;
  try {
    const parsed = new URL(rawUrl);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error('bad protocol');
    targetUrl = parsed.toString();
  } catch {
    throw new AppError(400, 'A valid http(s) page URL is required to estimate traffic potential.', 'BAD_TARGET_URL');
  }
  const { location, language } = await resolveContext(input.location, input.language);
  const refresh = truthy(input.refresh);

  const wrapped = await withCache<{ etv: number | null; keywordCount: number | null }>(
    'traffic-potential',
    [targetUrl, location.code, language.code],
    dataTtlMs(),
    refresh,
    async () => {
      const { result, cost } = await dfsPostTask<Loose>(
        '/v3/dataforseo_labs/google/ranked_keywords/live',
        {
          target: targetUrl,
          location_code: location.code,
          language_code: language.code,
          limit: 1,
          item_types: ['organic'],
          filters: [['ranked_serp_element.serp_item.rank_group', '<=', 10]],
          order_by: ['ranked_serp_element.serp_item.rank_group,asc'],
        },
        'Traffic potential',
      );
      const metrics = result[0]?.metrics?.organic;
      return {
        value: {
          etv: num(metrics?.etv),
          keywordCount: num(metrics?.count),
        },
        cost,
      };
    },
  );

  return {
    targetUrl,
    etv: wrapped.value.etv,
    keywordCount: wrapped.value.keywordCount,
    cached: wrapped.cached,
    cachedAt: wrapped.cachedAt,
    cost: wrapped.cost,
  };
}

/* ------------------------------------------------------------------ */
/* SERP overview (live Google SERP + resolved URLs + link metrics)     */
/* ------------------------------------------------------------------ */

const RESOLVER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Best-effort resolver for Google's /goto redirect links on the fast overview path.
 * Many tokens resolve with a quick HTTP redirect (and are cached for 30 days); some lead to a
 * Google interstitial and stay unresolved. Only the first few results attempt network resolution,
 * with a short timeout, so the fast snapshot never becomes slow. The full SERP report asks
 * DataForSEO to resolve everything authoritatively.
 */
async function resolveSerpUrl(
  rawUrl: string | null | undefined,
  allowNetwork = true,
): Promise<{ finalUrl: string | null; resolved: boolean }> {
  if (!rawUrl) return { finalUrl: null, resolved: false };
  if (!isGoogleGotoUrl(rawUrl)) return { finalUrl: rawUrl, resolved: true };
  try {
    const url = new URL(rawUrl);
    // /search links are real Google pages, not redirects.
    if (url.pathname === '/search') return { finalUrl: rawUrl, resolved: true };
  } catch {
    return { finalUrl: null, resolved: false };
  }
  if (!allowNetwork) return { finalUrl: null, resolved: false };

  const cached = await cacheGet<string>('goto', [rawUrl], 30 * DAY_MS);
  if (cached?.value) return { finalUrl: cached.value, resolved: true };

  try {
    const response = await fetch(rawUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': RESOLVER_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(2500),
    });
    const finalUrl = response.url;
    try {
      await response.body?.cancel();
    } catch {
      // ignore body cancellation issues
    }
    if (finalUrl && !isGoogleGotoUrl(finalUrl) && /^https?:\/\//i.test(finalUrl)) {
      await cacheSet('goto', [rawUrl], finalUrl, new Date().toISOString());
      return { finalUrl, resolved: true };
    }
  } catch {
    // unresolved — caller keeps the raw redirect and labels the link as hidden
  }
  return { finalUrl: null, resolved: false };
}

export async function getSerp(
  rawKeyword: unknown,
  locationRaw: unknown,
  languageRaw: unknown,
  refreshRaw: unknown,
  fullRaw: unknown = false,
): Promise<SerpResponse> {
  const keyword = cleanKeyword(rawKeyword);
  const { location, language } = await resolveContext(locationRaw, languageRaw);
  const refresh = truthy(refreshRaw);
  const full = truthy(fullRaw);
  const parts = [keyword, location.code, language.code];

  // When a fully resolved SERP is cached, the lightweight overview can reuse it for free.
  if (!full) {
    const fullHit = await cacheGet<Omit<SerpResponse, 'cached' | 'cachedAt' | 'cost'>>('serp-full', parts, serpTtlMs());
    if (fullHit) return { ...fullHit.value, cached: true, cachedAt: fullHit.cachedAt, cost: 0 };
  }

  const namespace = full ? 'serp-full' : 'serp-fast';
  const ttl = full ? serpTtlMs() : Math.min(serpTtlMs(), 2 * 60 * 60 * 1000);

  const wrapped = await withCache<Omit<SerpResponse, 'cached' | 'cachedAt' | 'cost'>>(
    namespace,
    parts,
    ttl,
    refresh,
    async () => {
      const task: Record<string, unknown> = {
        keyword,
        location_code: location.code,
        language_code: language.code,
        depth: 10,
        device: 'desktop',
        os: 'windows',
        // Restored results keep real publisher destinations in their redirect payload.
        resolve_poisoned_results: true,
      };
      // Having DataForSEO resolve publisher redirects is thorough but slow (often 1–2 minutes).
      // It is only requested for the dedicated SERP overview; the overview tab uses the fast variant.
      if (full) task.resolve_goto_urls = true;

      const { result, cost } = await dfsPostTask<Loose>(
        '/v3/serp/google/organic/live/advanced',
        task,
        full ? `SERP overview (resolved links) · ${keyword}` : `SERP snapshot · ${keyword}`,
      );
      const serp = result[0] || {};
      const rawItems: Loose[] = Array.isArray(serp.items) ? serp.items : [];
      const organic = rawItems.filter((item) => item?.type === 'organic').slice(0, 10);

      const resolved = await Promise.all(
        organic.map(async (item, index) => {
          const rawUrl = str(item.url);
          if (full) {
            const finalUrl = rawUrl || '';
            const isRedirect = /^https?:\/\/(www\.)?google\.[^/]+\/(goto|url)\?/i.test(finalUrl);
            const isReal = Boolean(finalUrl) && /^https?:\/\//i.test(finalUrl) && !isRedirect;
            return {
              rawUrl: rawUrl || '',
              finalUrl,
              resolved: isReal,
              domain: (isReal ? domainFromUrl(finalUrl) : '') || domainFromUrl(finalUrl) || str(item.domain) || 'unknown',
              raw: item,
            };
          }
          // Only the first three results are shown in the overview preview; avoid extra
          // network work for the rest of the fast snapshot.
          const link = await resolveSerpUrl(rawUrl, index < 3);
          const finalUrl = link.finalUrl || rawUrl || '';
          const realDomain = link.resolved ? domainFromUrl(finalUrl) : '';
          return {
            rawUrl: rawUrl || finalUrl,
            finalUrl,
            resolved: link.resolved && Boolean(finalUrl),
            domain: realDomain || str(item.domain) || domainFromUrl(finalUrl) || 'unknown',
            raw: item,
          };
        }),
      );

      let enrichmentCost = 0;
      const rankMap = new Map<string, number>();
      const backlinksMap = new Map<string, number>();

      // Link metrics are only fetched for the dedicated SERP overview; they make the fast
      // overview snapshot more expensive without adding value to the preview cards.
      if (full) {
        const domains = Array.from(
          new Set(
            resolved
              .filter((entry) => entry.resolved && entry.domain && entry.domain !== 'google.com')
              .map((entry) => entry.domain),
          ),
        );
        const pageUrls = Array.from(
          new Set(
            resolved
              .filter((entry) => entry.resolved && /^https?:\/\//i.test(entry.finalUrl))
              .map((entry) => entry.finalUrl),
          ),
        );
        const rankTargets = Array.from(new Set([...domains, ...pageUrls]));
        if (rankTargets.length) {
          try {
            const ranks = await dfsPostTask<Loose>(
              '/v3/backlinks/bulk_ranks/live',
              { targets: rankTargets, rank_scale: 'one_hundred' },
              'Rank metrics for SERP results',
            );
            enrichmentCost += ranks.cost;
            const items = Array.isArray(ranks.result[0]?.items) ? (ranks.result[0].items as Loose[]) : [];
            for (const entry of items) {
              const target = String(entry?.target || '');
              const rank = num(entry?.rank);
              if (target && rank !== null) rankMap.set(target, rank);
            }
          } catch {
            // The SERP remains usable without link metrics.
          }
        }
        if (pageUrls.length) {
          try {
            const links = await dfsPostTask<Loose>(
              '/v3/backlinks/bulk_backlinks/live',
              { targets: pageUrls },
              'Backlink counts for SERP results',
            );
            enrichmentCost += links.cost;
            const items = Array.isArray(links.result[0]?.items) ? (links.result[0].items as Loose[]) : [];
            for (const entry of items) {
              const target = String(entry?.target || '');
              const count = num(entry?.backlinks);
              if (target && count !== null) backlinksMap.set(target, count);
            }
          } catch {
            // ignore enrichment failures
          }
        }
      }

      const rows: SerpRow[] = resolved.map((entry, index) => {
        const item = entry.raw;
        const domainRank = full && entry.resolved ? (rankMap.get(entry.domain) ?? null) : null;
        const pageRank = full && entry.resolved ? (rankMap.get(entry.finalUrl) ?? null) : null;
        const backlinks = full && entry.resolved ? (backlinksMap.get(entry.finalUrl) ?? null) : null;
        return {
          position: num(item.rank_group) ?? index + 1,
          title: str(item.title) || entry.finalUrl || 'Untitled result',
          url: entry.finalUrl || entry.rawUrl || '',
          displayUrl: entry.resolved ? displayUrlFromUrl(entry.finalUrl) : 'google.com › redirect',
          domain: entry.domain,
          description: str(item.description),
          domainRank,
          pageRank,
          backlinks,
          estTraffic: null,
          trafficValue: null,
          isVideo: Boolean(item.is_video) || (Array.isArray(item.checks) && item.checks.includes('is_video')),
          isFeaturedSnippet: Boolean(item.is_featured_snippet),
          breadcrumb: str(item.breadcrumb),
        };
      });

      const top = resolved[0];
      const topUrl = top && top.resolved && /^https?:\/\//i.test(top.finalUrl) ? top.finalUrl : null;
      const itemTypes: string[] = Array.isArray(serp.item_types)
        ? serp.item_types.filter((value: unknown): value is string => typeof value === 'string')
        : Array.from(new Set(rawItems.map((item) => item.type).filter(Boolean)));

      return {
        value: {
          keyword,
          items: rows,
          itemTypes,
          seResultsCount: num(serp.se_results_count),
          peopleAlsoAsk: extractPeopleAlsoAsk(rawItems),
          relatedSearches: extractRelatedSearches(rawItems),
          topUrl,
          fetchedAt: new Date().toISOString(),
          datetime: str(serp.datetime),
          checkUrl: str(serp.check_url),
          location,
          language,
        },
        cost: cost + enrichmentCost,
      };
    },
  );

  return {
    ...wrapped.value,
    cached: wrapped.cached,
    cachedAt: wrapped.cachedAt,
    cost: wrapped.cost,
  };
}

// Re-exported for convenient unit testing.
export const __test__ = { resolveSerpUrl, clampInt };