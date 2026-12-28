import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { KeywordList, KeywordListSummary, TrackedDomain, UsageEntry, UsageSummary } from '../shared/types';
import { DATA_DIR, ensureDataDirs } from './paths';
import { AppError } from './errors';
import { normalizeTargetDomain } from './domains';
import { getRequestContext } from './context';

export function readJsonFile<T>(fileName: string, fallback: T): T {
  ensureDataDirs();
  const file = path.join(DATA_DIR, fileName);
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

export function writeJsonFile<T>(fileName: string, value: T): void {
  ensureDataDirs();
  const file = path.join(DATA_DIR, fileName);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/* ------------------------------------------------------------------ */
/* Saved keyword lists                                                 */
/* ------------------------------------------------------------------ */

interface ListsFile {
  lists: KeywordList[];
}

const MAX_LIST_KEYWORDS = 100;

export function sanitizeKeyword(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function sanitizeKeywords(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const keyword = sanitizeKeyword(value);
    if (!keyword || keyword.length > 120) continue;
    const key = keyword.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(keyword);
  }
  return result;
}

function toSummary(list: KeywordList): KeywordListSummary {
  return {
    id: list.id,
    name: list.name,
    description: list.description,
    keywordCount: list.keywords.length,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
    preview: list.keywords.slice(0, 4),
    targetDomain: list.targetDomain ?? null,
  };
}

function readLists(): KeywordList[] {
  return readJsonFile<ListsFile>('lists.json', { lists: [] }).lists.map((list) => ({
    ...list,
    description: typeof list.description === 'string' ? list.description : '',
    keywords: Array.isArray(list.keywords) ? list.keywords : [],
    targetDomain: typeof list.targetDomain === 'string' && list.targetDomain ? list.targetDomain : null,
  }));
}

export function parseTargetDomain(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const normalized = normalizeTargetDomain(raw);
  if (!normalized) {
    throw new AppError(400, 'Enter a valid domain, for example fortis-przeprowadzki.pl or https://fortis-przeprowadzki.pl/.', 'INVALID_TARGET_DOMAIN');
  }
  return normalized;
}

function writeLists(lists: KeywordList[]): void {
  writeJsonFile<ListsFile>('lists.json', { lists });
}

function jsonListSummaries(): KeywordListSummary[] {
  return readLists()
    .map(toSummary)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Full lists (with keywords and target domains), newest activity first. */
function jsonAllKeywordLists(): KeywordList[] {
  return readLists().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Marks lists as refreshed so "Updated … ago" reflects a completed project refresh. */
function jsonTouchKeywordLists(ids: string[], timestamp = new Date().toISOString()): void {
  if (!ids.length) return;
  const wanted = new Set(ids);
  const lists = readLists();
  let changed = false;
  for (const list of lists) {
    if (!wanted.has(list.id)) continue;
    list.updatedAt = timestamp;
    changed = true;
  }
  if (changed) writeLists(lists);
}

function jsonGetKeywordList(id: string): KeywordList {
  const list = readLists().find((entry) => entry.id === id);
  if (!list) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  return list;
}

/** Target domains from lists that contain the given keyword (used to highlight SERP matches). */
function jsonListTrackedDomainsForKeyword(rawKeyword: unknown): TrackedDomain[] {
  const needle = typeof rawKeyword === 'string' ? sanitizeKeyword(rawKeyword).toLowerCase() : '';
  if (!needle) return [];
  const seen = new Set<string>();
  const result: TrackedDomain[] = [];
  for (const list of readLists()) {
    if (!list.targetDomain) continue;
    if (!list.keywords.some((keyword) => keyword.toLowerCase() === needle)) continue;
    if (seen.has(list.targetDomain)) continue;
    seen.add(list.targetDomain);
    result.push({ domain: list.targetDomain, listId: list.id, listName: list.name });
  }
  return result;
}

function jsonCreateKeywordList(input: {
  name: unknown;
  description?: unknown;
  keywords?: unknown;
  targetDomain?: unknown;
}): KeywordList {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) throw new AppError(400, 'Give your list a name.', 'INVALID_LIST_NAME');
  if (name.length > 80) throw new AppError(400, 'List names must be 80 characters or fewer.', 'INVALID_LIST_NAME');
  const description = typeof input.description === 'string' ? input.description.trim().slice(0, 240) : '';
  const keywords = sanitizeKeywords(input.keywords).slice(0, MAX_LIST_KEYWORDS);
  const targetDomain = parseTargetDomain(input.targetDomain);
  const lists = readLists();
  if (lists.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) {
    throw new AppError(409, `A list named “${name}” already exists.`, 'LIST_NAME_EXISTS');
  }
  const now = new Date().toISOString();
  const list: KeywordList = {
    id: `lst_${crypto.randomBytes(5).toString('hex')}`,
    name,
    description,
    keywords,
    createdAt: now,
    updatedAt: now,
    targetDomain,
  };
  lists.push(list);
  writeLists(lists);
  return list;
}

function jsonUpdateKeywordList(
  id: string,
  patch: { name?: unknown; description?: unknown; targetDomain?: unknown },
): KeywordList {
  const lists = readLists();
  const list = lists.find((entry) => entry.id === id);
  if (!list) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');

  if (patch.name !== undefined) {
    const name = typeof patch.name === 'string' ? patch.name.trim() : '';
    if (!name) throw new AppError(400, 'Give your list a name.', 'INVALID_LIST_NAME');
    if (name.length > 80) throw new AppError(400, 'List names must be 80 characters or fewer.', 'INVALID_LIST_NAME');
    if (lists.some((entry) => entry.id !== id && entry.name.toLowerCase() === name.toLowerCase())) {
      throw new AppError(409, `A list named “${name}” already exists.`, 'LIST_NAME_EXISTS');
    }
    list.name = name;
  }
  if (patch.description !== undefined) {
    list.description = typeof patch.description === 'string' ? patch.description.trim().slice(0, 240) : '';
  }
  if (patch.targetDomain !== undefined) {
    list.targetDomain = parseTargetDomain(patch.targetDomain);
  }
  list.updatedAt = new Date().toISOString();
  writeLists(lists);
  return list;
}

function jsonDeleteKeywordList(id: string): void {
  const lists = readLists();
  const next = lists.filter((entry) => entry.id !== id);
  if (next.length === lists.length) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  writeLists(next);
}

function jsonAddKeywordsToList(id: string, rawKeywords: unknown): KeywordList {
  const lists = readLists();
  const list = lists.find((entry) => entry.id === id);
  if (!list) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  const incoming = sanitizeKeywords(rawKeywords);
  if (!incoming.length) throw new AppError(400, 'No valid keywords to add.', 'NO_KEYWORDS');
  const existing = new Set(list.keywords.map((keyword) => keyword.toLowerCase()));
  let added = 0;
  for (const keyword of incoming) {
    if (existing.has(keyword.toLowerCase())) continue;
    if (list.keywords.length >= MAX_LIST_KEYWORDS) {
      throw new AppError(
        400,
        `Lists can hold up to ${MAX_LIST_KEYWORDS} keywords.`,
        'LIST_LIMIT',
      );
    }
    list.keywords.push(keyword);
    existing.add(keyword.toLowerCase());
    added += 1;
  }
  if (added > 0) {
    list.updatedAt = new Date().toISOString();
    writeLists(lists);
  }
  return list;
}

function jsonRemoveKeywordsFromList(id: string, rawKeywords: unknown): KeywordList {
  const lists = readLists();
  const list = lists.find((entry) => entry.id === id);
  if (!list) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  const remove = new Set(sanitizeKeywords(rawKeywords).map((keyword) => keyword.toLowerCase()));
  const next = list.keywords.filter((keyword) => !remove.has(keyword.toLowerCase()));
  if (next.length !== list.keywords.length) {
    list.keywords = next;
    list.updatedAt = new Date().toISOString();
    writeLists(lists);
  }
  return list;
}

function jsonRenameKeywordInList(id: string, rawFrom: unknown, rawTo: unknown): KeywordList {
  const lists = readLists();
  const list = lists.find((entry) => entry.id === id);
  if (!list) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  const from = typeof rawFrom === 'string' ? sanitizeKeyword(rawFrom) : '';
  const to = typeof rawTo === 'string' ? sanitizeKeyword(rawTo) : '';
  if (!from) throw new AppError(400, 'Choose a keyword to edit.', 'NO_KEYWORD');
  if (!to) throw new AppError(400, 'Enter a new keyword.', 'INVALID_KEYWORD');
  if (to.length > 120) throw new AppError(400, 'Keywords must be 120 characters or fewer.', 'INVALID_KEYWORD');
  const index = list.keywords.findIndex((keyword) => keyword.toLowerCase() === from.toLowerCase());
  if (index < 0) throw new AppError(404, 'Keyword not found in this list.', 'KEYWORD_NOT_FOUND');
  if (list.keywords.some((keyword, position) => position !== index && keyword.toLowerCase() === to.toLowerCase())) {
    throw new AppError(409, `“${to}” is already in this list.`, 'KEYWORD_EXISTS');
  }
  if (list.keywords[index] === to) return list;
  list.keywords[index] = to;
  list.updatedAt = new Date().toISOString();
  writeLists(lists);
  return list;
}

/* ------------------------------------------------------------------ */
/* API usage ledger                                                    */
/* ------------------------------------------------------------------ */

interface UsageFile {
  entries: UsageEntry[];
  monthly: Record<string, number>;
  total: number;
}

const MAX_USAGE_ENTRIES = 300;

function readUsage(): UsageFile {
  const data = readJsonFile<UsageFile>('usage.json', { entries: [], monthly: {}, total: 0 });
  return {
    entries: Array.isArray(data.entries) ? data.entries : [],
    monthly: data.monthly && typeof data.monthly === 'object' ? data.monthly : {},
    total: typeof data.total === 'number' ? data.total : 0,
  };
}

function jsonRecordUsage(entry: { endpoint: string; label: string; cost: number }): void {
  if (!entry.cost || entry.cost <= 0) return;
  const usage = readUsage();
  const now = new Date();
  const ts = now.toISOString();
  const month = ts.slice(0, 7);
  usage.entries.unshift({ ts, endpoint: entry.endpoint, label: entry.label, cost: Number(entry.cost.toFixed(6)) });
  usage.entries = usage.entries.slice(0, MAX_USAGE_ENTRIES);
  usage.monthly[month] = Number(((usage.monthly[month] || 0) + entry.cost).toFixed(6));
  usage.total = Number((usage.total + entry.cost).toFixed(6));
  writeJsonFile('usage.json', usage);
}

function jsonGetMonthSpent(month = new Date().toISOString().slice(0, 7)): number {
  return readUsage().monthly[month] || 0;
}

function jsonGetUsageSummary(): UsageSummary {
  const usage = readUsage();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const month = now.toISOString().slice(0, 7);
  const todayEntries = usage.entries.filter((entry) => entry.ts.startsWith(today));
  const monthEntries = usage.entries.filter((entry) => entry.ts.startsWith(month));
  return {
    today: Number(todayEntries.reduce((sum, entry) => sum + entry.cost, 0).toFixed(6)),
    month: Number((usage.monthly[month] || 0).toFixed(6)),
    total: Number(usage.total.toFixed(6)),
    calls: usage.entries.length,
    monthCalls: monthEntries.length,
    recent: usage.entries.slice(0, 30),
  };
}


/* ------------------------------------------------------------------ */
/* Context-aware facades (Freelancer uses JSON; Agency uses SQLite)   */
/* ------------------------------------------------------------------ */

export function listSummaries() {
  const ctx = getRequestContext();
  return ctx?.stores.projects ? ctx.stores.projects.listSummaries() : jsonListSummaries();
}

export function allKeywordLists() {
  const ctx = getRequestContext();
  return ctx?.stores.projects ? ctx.stores.projects.allKeywordLists() : jsonAllKeywordLists();
}

export function touchKeywordLists(ids: string[], timestamp?: string) {
  const ctx = getRequestContext();
  if (ctx?.stores.projects) {
    ctx.stores.projects.touchKeywordLists(ids, timestamp);
    return;
  }
  jsonTouchKeywordLists(ids, timestamp);
}

export function getKeywordList(id: string) {
  const ctx = getRequestContext();
  return ctx?.stores.projects ? ctx.stores.projects.getKeywordList(id) : jsonGetKeywordList(id);
}

export function listTrackedDomainsForKeyword(rawKeyword: unknown) {
  const ctx = getRequestContext();
  return ctx?.stores.projects
    ? ctx.stores.projects.listTrackedDomainsForKeyword(rawKeyword)
    : jsonListTrackedDomainsForKeyword(rawKeyword);
}

export function createKeywordList(input: {
  name: unknown;
  description?: unknown;
  keywords?: unknown;
  targetDomain?: unknown;
}) {
  const ctx = getRequestContext();
  return ctx?.stores.projects ? ctx.stores.projects.createKeywordList(input) : jsonCreateKeywordList(input);
}

export function updateKeywordList(
  id: string,
  patch: { name?: unknown; description?: unknown; targetDomain?: unknown },
) {
  const ctx = getRequestContext();
  return ctx?.stores.projects ? ctx.stores.projects.updateKeywordList(id, patch) : jsonUpdateKeywordList(id, patch);
}

export function deleteKeywordList(id: string) {
  const ctx = getRequestContext();
  if (ctx?.stores.projects) {
    ctx.stores.projects.deleteKeywordList(id);
    return;
  }
  jsonDeleteKeywordList(id);
}

export function addKeywordsToList(id: string, rawKeywords: unknown) {
  const ctx = getRequestContext();
  return ctx?.stores.projects
    ? ctx.stores.projects.addKeywordsToList(id, rawKeywords)
    : jsonAddKeywordsToList(id, rawKeywords);
}

export function removeKeywordsFromList(id: string, rawKeywords: unknown) {
  const ctx = getRequestContext();
  return ctx?.stores.projects
    ? ctx.stores.projects.removeKeywordsFromList(id, rawKeywords)
    : jsonRemoveKeywordsFromList(id, rawKeywords);
}

export function renameKeywordInList(id: string, rawFrom: unknown, rawTo: unknown) {
  const ctx = getRequestContext();
  return ctx?.stores.projects
    ? ctx.stores.projects.renameKeywordInList(id, rawFrom, rawTo)
    : jsonRenameKeywordInList(id, rawFrom, rawTo);
}

export function recordUsage(entry: { endpoint: string; label: string; cost: number }) {
  const ctx = getRequestContext();
  if (ctx?.stores.usage) {
    ctx.stores.usage.recordUsage(entry, ctx.userId);
    return;
  }
  jsonRecordUsage(entry);
}

export function getMonthSpent(month?: string) {
  const ctx = getRequestContext();
  if (ctx?.stores.usage) {
    return ctx.stores.usage.getMonthSpent(month);
  }
  return jsonGetMonthSpent(month);
}

export function getUsageSummary() {
  const ctx = getRequestContext();
  return ctx?.stores.usage ? ctx.stores.usage.getUsageSummary() : jsonGetUsageSummary();
}
