import type {
  KeywordList,
  LanguageOption,
  ListPositionItem,
  ListPositionsResponse,
  LocationOption,
} from '../../shared/types';
import { cacheGet, cacheTtlMs, withCache } from '../cache';
import { getSettingsInfo } from '../config';
import { dfsPostTask } from '../dataforseo';
import { hostMatchesDomain } from '../domains';
import { AppError } from '../errors';
import { requireLanguage, requireLocation } from '../locations';

type Loose = Record<string, any>;

function truthy(raw: unknown): boolean {
  return raw === true || raw === 'true' || raw === '1' || raw === 1;
}

/**
 * Extracts organic positions for the tracked domain (and its subdomains) from SERP Competitors
 * items. `keywords_positions` maps keyword → array of positions; the best (lowest) position wins.
 */
export function extractDomainPositions(items: Loose[], targetDomain: string, keywords: string[]): ListPositionItem[] {
  const best = new Map<string, number>();
  for (const item of items) {
    const domain = typeof item?.domain === 'string' ? item.domain : '';
    if (!hostMatchesDomain(domain, targetDomain)) continue;
    const positions = item?.keywords_positions;
    if (!positions || typeof positions !== 'object') continue;
    for (const [rawKeyword, rawPositions] of Object.entries(positions as Record<string, unknown>)) {
      const key = rawKeyword.replace(/\s+/g, ' ').trim().toLowerCase();
      if (!key) continue;
      const values = Array.isArray(rawPositions) ? rawPositions : [rawPositions];
      for (const value of values) {
        const position = Number(value);
        if (!Number.isFinite(position) || position <= 0) continue;
        const rounded = Math.trunc(position);
        const previous = best.get(key);
        if (previous === undefined || rounded < previous) best.set(key, rounded);
      }
    }
  }
  return keywords.map((keyword) => ({
    keyword,
    position: best.get(keyword.replace(/\s+/g, ' ').trim().toLowerCase()) ?? null,
  }));
}

/** Reads cached list positions without ever triggering a paid DataForSEO request. */
export async function getCachedListPositions(
  list: KeywordList,
  location: LocationOption,
  language: LanguageOption,
): Promise<ListPositionsResponse | null> {
  if (!list.targetDomain || !list.keywords.length) return null;
  const domain = list.targetDomain;
  const keywords = list.keywords.slice(0, 200);
  const ttlMs = cacheTtlMs(getSettingsInfo().cacheTtlHours);
  const hit = await cacheGet<{ items: ListPositionItem[]; foundCount: number; totalCount: number }>(
    'list-positions',
    [list.id, domain, location.code, language.code, keywords.map((keyword) => keyword.toLowerCase()).join('\n')],
    ttlMs,
  );
  if (!hit) return null;
  return {
    listId: list.id,
    domain,
    items: hit.value.items,
    foundCount: hit.value.foundCount,
    totalCount: hit.value.totalCount,
    location,
    language,
    cached: true,
    cachedAt: hit.cachedAt,
    cost: 0,
    source: 'DataForSEO Labs · SERP Competitors (organic)',
  };
}

export async function getListPositions(input: {
  list: KeywordList;
  location?: unknown;
  language?: unknown;
  refresh?: unknown;
}): Promise<ListPositionsResponse> {
  const { list } = input;
  if (!list.targetDomain) {
    throw new AppError(400, 'Set a tracked domain for this list before checking positions.', 'NO_TARGET_DOMAIN');
  }
  if (!list.keywords.length) {
    throw new AppError(400, 'Add keywords to this list before checking positions.', 'NO_KEYWORDS');
  }

  const location = await requireLocation(input.location);
  const language = requireLanguage(location, input.language);
  const refresh = truthy(input.refresh);
  const domain = list.targetDomain;
  const keywords = list.keywords.slice(0, 200);
  const ttlMs = cacheTtlMs(getSettingsInfo().cacheTtlHours);

  const wrapped = await withCache<{ items: ListPositionItem[]; foundCount: number; totalCount: number }>(
    'list-positions',
    [list.id, domain, location.code, language.code, keywords.map((keyword) => keyword.toLowerCase()).join('\n')],
    ttlMs,
    refresh,
    async () => {
      const { result, cost } = await dfsPostTask<Loose>(
        '/v3/dataforseo_labs/google/serp_competitors/live',
        {
          keywords,
          location_code: location.code,
          language_code: language.code,
          include_subdomains: true,
          item_types: ['organic'],
          limit: 100,
          // ilike also catches www./subdomain variants; exact host matching is enforced below.
          filters: [['domain', 'ilike', `%${domain}%`]],
        },
        `Domain positions · ${domain} · ${keywords.length} keyword${keywords.length === 1 ? '' : 's'}`,
      );
      const items = Array.isArray(result[0]?.items) ? (result[0].items as Loose[]) : [];
      const rows = extractDomainPositions(items, domain, keywords);
      return {
        value: {
          items: rows,
          foundCount: rows.filter((row) => row.position !== null).length,
          totalCount: rows.length,
        },
        cost,
      };
    },
  );

  return {
    listId: list.id,
    domain,
    items: wrapped.value.items,
    foundCount: wrapped.value.foundCount,
    totalCount: wrapped.value.totalCount,
    location,
    language,
    cached: wrapped.cached,
    cachedAt: wrapped.cachedAt,
    cost: wrapped.cost,
    source: 'DataForSEO Labs · SERP Competitors (organic)',
  };
}
