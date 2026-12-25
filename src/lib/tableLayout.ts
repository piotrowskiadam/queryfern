export type KeywordColumnId =
  | 'keyword'
  | 'extra'
  | 'intent'
  | 'volume'
  | 'kd'
  | 'cpc'
  | 'competition'
  | 'trend'
  | 'serpFeatures'
  | 'actions';

export const DEFAULT_COLUMN_ORDER: KeywordColumnId[] = [
  'keyword',
  'extra',
  'intent',
  'volume',
  'kd',
  'cpc',
  'competition',
  'trend',
  'serpFeatures',
  'actions',
];

export const DEFAULT_COLUMN_WIDTHS: Record<KeywordColumnId, number> = {
  keyword: 320,
  extra: 96,
  intent: 108,
  volume: 74,
  kd: 56,
  cpc: 68,
  competition: 70,
  trend: 148,
  serpFeatures: 220,
  actions: 84,
};

export const COLUMN_MIN_WIDTHS: Record<KeywordColumnId, number> = {
  keyword: 160,
  extra: 76,
  intent: 96,
  volume: 64,
  kd: 52,
  cpc: 64,
  competition: 64,
  trend: 120,
  serpFeatures: 120,
  actions: 76,
};

export const KEYWORD_COLUMN_MAX_WIDTH = 760;
export const KEYWORD_COLUMN_LABELS: Record<KeywordColumnId, string> = {
  keyword: 'Keyword',
  extra: 'Position',
  intent: 'Intent',
  volume: 'Volume',
  kd: 'KD',
  cpc: 'CPC',
  competition: 'Comp.',
  trend: 'Trend',
  serpFeatures: 'SERP features',
  actions: 'Actions',
};

export interface KeywordTableLayout {
  order: KeywordColumnId[];
  widths: Partial<Record<KeywordColumnId, number>>;
}

export const KEYWORD_TABLE_STORAGE_KEY = 'queryfern.keywordTable.v1';

const KNOWN_COLUMNS = new Set<KeywordColumnId>(DEFAULT_COLUMN_ORDER);

export function isKeywordColumnId(value: unknown): value is KeywordColumnId {
  return typeof value === 'string' && KNOWN_COLUMNS.has(value as KeywordColumnId);
}

export function clampColumnWidth(id: KeywordColumnId, width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_COLUMN_WIDTHS[id];
  const min = COLUMN_MIN_WIDTHS[id];
  return Math.round(Math.min(KEYWORD_COLUMN_MAX_WIDTH, Math.max(min, width)));
}

export function normalizeKeywordTableLayout(raw: unknown): KeywordTableLayout {
  const value = (raw && typeof raw === 'object' ? raw : {}) as { order?: unknown; widths?: unknown };
  const storedOrder = Array.isArray(value.order) ? value.order.filter(isKeywordColumnId) : [];
  const order: KeywordColumnId[] = [];
  for (const id of [...storedOrder, ...DEFAULT_COLUMN_ORDER]) {
    if (!order.includes(id)) order.push(id);
  }

  const widths: Partial<Record<KeywordColumnId, number>> = {};
  if (value.widths && typeof value.widths === 'object') {
    for (const [id, width] of Object.entries(value.widths as Record<string, unknown>)) {
      if (isKeywordColumnId(id) && typeof width === 'number' && Number.isFinite(width)) {
        widths[id] = clampColumnWidth(id, width);
      }
    }
  }

  return { order, widths };
}

export function defaultKeywordTableLayout(): KeywordTableLayout {
  return {
    order: [...DEFAULT_COLUMN_ORDER],
    widths: { ...DEFAULT_COLUMN_WIDTHS },
  };
}

export function loadKeywordTableLayout(): KeywordTableLayout {
  try {
    if (typeof localStorage === 'undefined') return defaultKeywordTableLayout();
    const raw = localStorage.getItem(KEYWORD_TABLE_STORAGE_KEY);
    if (!raw) return defaultKeywordTableLayout();
    return normalizeKeywordTableLayout(JSON.parse(raw));
  } catch {
    return defaultKeywordTableLayout();
  }
}

export function saveKeywordTableLayout(layout: KeywordTableLayout): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(KEYWORD_TABLE_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // localStorage may be unavailable in private contexts
  }
}

/**
 * Moves a column up (-1) or down (1) among the currently visible columns while preserving the
 * positions of columns that are not visible in this table variant.
 */
export function moveKeywordColumn(
  order: KeywordColumnId[],
  available: KeywordColumnId[],
  id: KeywordColumnId,
  direction: -1 | 1,
): KeywordColumnId[] {
  const availableSet = new Set(available);
  const visible = order.filter((column) => availableSet.has(column));
  const index = visible.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= visible.length) return order;
  [visible[index], visible[target]] = [visible[target], visible[index]];
  let visibleIndex = 0;
  return order.map((column) => (availableSet.has(column) ? visible[visibleIndex++] : column));
}
