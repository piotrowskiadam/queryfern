import type { KeywordList, KeywordListSummary, TrackedDomain, UsageSummary } from '../../shared/types';

export interface UsageRecordInput {
  endpoint: string;
  label: string;
  cost: number;
}

/** Storage contract for saved keyword lists (the UI calls them lists; Agency calls them projects). */
export interface ProjectStore {
  listSummaries(): KeywordListSummary[];
  allKeywordLists(): KeywordList[];
  touchKeywordLists(ids: string[], timestamp?: string): void;
  getKeywordList(id: string): KeywordList;
  listTrackedDomainsForKeyword(rawKeyword: unknown): TrackedDomain[];
  createKeywordList(input: {
    name: unknown;
    description?: unknown;
    keywords?: unknown;
    targetDomain?: unknown;
  }): KeywordList;
  updateKeywordList(
    id: string,
    patch: { name?: unknown; description?: unknown; targetDomain?: unknown },
  ): KeywordList;
  deleteKeywordList(id: string): void;
  addKeywordsToList(id: string, rawKeywords: unknown): KeywordList;
  removeKeywordsFromList(id: string, rawKeywords: unknown): KeywordList;
  renameKeywordInList(id: string, rawFrom: unknown, rawTo: unknown): KeywordList;
}

export interface UsageStore {
  recordUsage(entry: UsageRecordInput, userId?: string | null): void;
  getMonthSpent(month?: string): number;
  getUsageSummary(): UsageSummary;
}
