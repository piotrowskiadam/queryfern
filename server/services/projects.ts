import type {
  KeywordList,
  ProjectsRefreshEstimate,
  ProjectsRefreshResult,
  ProjectsRefreshListResult,
} from '../../shared/types';
import { AppError, errorMessage } from '../errors';
import { requireLanguage, requireLocation } from '../locations';
import { allKeywordLists, touchKeywordLists } from '../store';
import { getBulkOverview } from './explorer';
import { getListPositions } from './positions';

/** Observed DataForSEO Labs pricing (USD) used for the pre-flight estimate. */
export const PROJECT_REFRESH_PRICING = {
  batchSize: 100,
  overviewTaskFee: 0.012,
  overviewItemFee: 0.00012,
  positionsTaskFee: 0.012,
  positionsItemFee: 0.00012,
  assumedPositionItems: 1,
} as const;

function round6(value: number): number {
  return Number(value.toFixed(6));
}

/** Accepts an array (POST body) or comma-separated string (GET query) of selected list ids. */
export function parseListIds(raw: unknown): string[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  const values = Array.isArray(raw) ? raw : String(raw).split(',');
  const ids = values
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean);
  if (!ids.length) return undefined;
  return Array.from(new Set(ids));
}

function selectLists(lists: KeywordList[], listIdsRaw?: unknown): KeywordList[] {
  const ids = parseListIds(listIdsRaw);
  if (!ids) return lists;
  const wanted = new Set(ids);
  const selected = lists.filter((list) => wanted.has(list.id));
  if (!selected.length) {
    throw new AppError(
      400,
      'None of the selected keyword lists were found. Close the dialog and try again.',
      'NO_SELECTED_LISTS',
    );
  }
  return selected;
}

export interface ProjectsRefreshPlan {
  totals: ProjectsRefreshEstimate['totals'];
  estimate: ProjectsRefreshEstimate['estimate'];
  lists: ProjectsRefreshEstimate['lists'];
}

/**
 * Pure cost/scope calculation for "Refresh all projects". Unique keywords across all lists are
 * refreshed together in batches of 100; each list with a tracked domain needs its own SERP
 * Competitors positions request.
 */
export function computeProjectsRefreshPlan(lists: KeywordList[]): ProjectsRefreshPlan {
  const unique = new Set<string>();
  let keywordEntries = 0;
  let activeLists = 0;
  let listsWithDomain = 0;
  let positionChecks = 0;

  const items = lists.map((list) => {
    const keywordCount = list.keywords.length;
    keywordEntries += keywordCount;
    if (keywordCount > 0) activeLists += 1;
    for (const keyword of list.keywords) {
      const normalized = keyword.replace(/\s+/g, ' ').trim().toLowerCase();
      if (normalized) unique.add(normalized);
    }
    const checksPositions = Boolean(list.targetDomain) && keywordCount > 0;
    if (checksPositions) {
      positionChecks += 1;
      listsWithDomain += 1;
    }
    return {
      listId: list.id,
      listName: list.name,
      keywordCount,
      targetDomain: list.targetDomain ?? null,
      checksPositions,
    };
  });

  const uniqueKeywords = unique.size;
  const batches = Math.ceil(uniqueKeywords / PROJECT_REFRESH_PRICING.batchSize);
  const overviewCost = uniqueKeywords
    ? batches * PROJECT_REFRESH_PRICING.overviewTaskFee + uniqueKeywords * PROJECT_REFRESH_PRICING.overviewItemFee
    : 0;
  const positionsPerList =
    PROJECT_REFRESH_PRICING.positionsTaskFee +
    PROJECT_REFRESH_PRICING.positionsItemFee * PROJECT_REFRESH_PRICING.assumedPositionItems;
  const positionsCost = positionChecks * positionsPerList;

  return {
    totals: {
      lists: lists.length,
      activeLists,
      listsWithDomain,
      keywords: keywordEntries,
      uniqueKeywords,
      batches,
      positionChecks,
    },
    estimate: {
      overviewCost: round6(overviewCost),
      positionsCost: round6(positionsCost),
      totalCost: round6(overviewCost + positionsCost),
    },
    lists: items,
  };
}

export async function getProjectsRefreshEstimate(
  locationRaw: unknown,
  languageRaw: unknown,
  listIdsRaw?: unknown,
): Promise<ProjectsRefreshEstimate> {
  const location = await requireLocation(locationRaw);
  const language = requireLanguage(location, languageRaw);
  const plan = computeProjectsRefreshPlan(selectLists(allKeywordLists(), listIdsRaw));
  return { location, language, ...plan };
}

export async function refreshAllProjects(input: {
  location?: unknown;
  language?: unknown;
  listIds?: unknown;
}): Promise<ProjectsRefreshResult> {
  const location = await requireLocation(input.location);
  const language = requireLanguage(location, input.language);
  const lists = selectLists(allKeywordLists(), input.listIds);
  if (!lists.length) {
    throw new AppError(400, 'No keyword lists to refresh yet. Create a list and add keywords first.', 'NO_LISTS');
  }
  const activeLists = lists.filter((list) => list.keywords.length > 0);
  if (!activeLists.length) {
    throw new AppError(400, 'No saved keywords to refresh. Add keywords to at least one list first.', 'NO_KEYWORDS');
  }

  const plan = computeProjectsRefreshPlan(lists);
  const uniqueKeywords = Array.from(
    new Set(
      activeLists.flatMap((list) =>
        list.keywords.map((keyword) => keyword.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean),
      ),
    ),
  );

  let overviewCost = 0;
  let positionsCost = 0;
  let overviewFetched = 0;
  let overviewErrors = 0;
  const overviewMissing: string[] = [];
  const failures: ProjectsRefreshResult['failures'] = [];

  // 1) Keyword overviews: refresh every unique keyword in batches of 100.
  for (let offset = 0; offset < uniqueKeywords.length; offset += PROJECT_REFRESH_PRICING.batchSize) {
    const chunk = uniqueKeywords.slice(offset, offset + PROJECT_REFRESH_PRICING.batchSize);
    try {
      const response = await getBulkOverview({
        keywords: chunk,
        location: location.code,
        language: language.code,
        refresh: true,
      });
      overviewCost += response.cost;
      overviewFetched += response.rows.length;
      overviewMissing.push(...response.missing);
    } catch (error) {
      overviewErrors += 1;
      failures.push({
        scope: `Keyword overviews (batch ${Math.floor(offset / PROJECT_REFRESH_PRICING.batchSize) + 1})`,
        message: errorMessage(error),
      });
    }
  }

  // 2) Domain positions: one SERP Competitors request per list that has a tracked domain.
  const listResults = new Map<string, ProjectsRefreshListResult>();
  for (const list of lists) {
    listResults.set(list.id, {
      listId: list.id,
      listName: list.name,
      keywordCount: list.keywords.length,
      targetDomain: list.targetDomain ?? null,
      foundCount: null,
      totalCount: null,
      positions: null,
      error: null,
    });
  }

  let positionsChecked = 0;
  let positionsFound = 0;
  for (const list of activeLists) {
    if (!list.targetDomain) continue;
    try {
      const response = await getListPositions({
        list,
        location: location.code,
        language: language.code,
        refresh: true,
      });
      positionsCost += response.cost;
      positionsChecked += 1;
      positionsFound += response.foundCount;
      const entry = listResults.get(list.id)!;
      entry.foundCount = response.foundCount;
      entry.totalCount = response.totalCount;
      entry.positions = response.items;
    } catch (error) {
      const message = errorMessage(error);
      const entry = listResults.get(list.id);
      if (entry) entry.error = message;
      failures.push({ scope: `Domain positions · ${list.name}`, message });
    }
  }

  const refreshedAt = new Date().toISOString();
  // Only mark projects as refreshed when the keyword metrics step completed without errors.
  if (overviewErrors === 0) {
    touchKeywordLists(
      activeLists.map((list) => list.id),
      refreshedAt,
    );
  }

  return {
    refreshedAt,
    location,
    language,
    totals: {
      lists: lists.length,
      activeLists: activeLists.length,
      listsWithDomain: plan.totals.listsWithDomain,
      uniqueKeywords: uniqueKeywords.length,
      overviewFetched,
      overviewMissing,
      positionChecks: plan.totals.positionChecks,
      positionsChecked,
      positionsFound,
    },
    cost: {
      overview: round6(overviewCost),
      positions: round6(positionsCost),
      total: round6(overviewCost + positionsCost),
    },
    lists: lists.map((list) => listResults.get(list.id)!),
    failures,
  };
}
