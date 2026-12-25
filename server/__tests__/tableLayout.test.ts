import { describe, expect, it } from 'vitest';
import {
  clampColumnWidth,
  DEFAULT_COLUMN_ORDER,
  DEFAULT_COLUMN_WIDTHS,
  moveKeywordColumn,
  normalizeKeywordTableLayout,
  type KeywordColumnId,
} from '../../src/lib/tableLayout';

describe('keyword table layout helpers', () => {
  it('normalizes partial or invalid stored layouts with defaults', () => {
    const layout = normalizeKeywordTableLayout({
      order: ['volume', 'keyword', 'volume', 'unknown'],
      widths: { keyword: 500, volume: 10, kd: 'wide', unknown: 100 },
    });
    expect(layout.order.slice(0, 2)).toEqual(['volume', 'keyword']);
    expect(layout.order).toHaveLength(DEFAULT_COLUMN_ORDER.length);
    expect(new Set(layout.order)).toEqual(new Set(DEFAULT_COLUMN_ORDER));
    expect(layout.widths.keyword).toBe(500);
    expect(layout.widths.volume).toBe(64);
    expect(layout.widths.kd).toBeUndefined();
    expect(Object.keys(layout.widths)).not.toContain('unknown');
  });

  it('clamps widths to column limits', () => {
    expect(clampColumnWidth('keyword', 10)).toBe(160);
    expect(clampColumnWidth('keyword', 9999)).toBe(760);
    expect(clampColumnWidth('kd', 60.4)).toBe(60);
    expect(clampColumnWidth('volume', Number.NaN)).toBe(DEFAULT_COLUMN_WIDTHS.volume);
  });

  it('reorders visible columns while preserving hidden column positions', () => {
    const available: KeywordColumnId[] = ['keyword', 'volume', 'kd'];
    const moved = moveKeywordColumn(DEFAULT_COLUMN_ORDER, available, 'kd', -1);
    expect(moved.filter((id) => available.includes(id))).toEqual(['keyword', 'kd', 'volume']);

    const order: KeywordColumnId[] = ['keyword', 'extra', 'serpFeatures', 'volume', 'kd'];
    const hiddenPreserved = moveKeywordColumn(order, ['keyword', 'volume', 'kd'], 'volume', -1);
    expect(hiddenPreserved.filter((id) => ['keyword', 'volume', 'kd'].includes(id))).toEqual(['volume', 'keyword', 'kd']);
    expect(hiddenPreserved).toEqual(['volume', 'extra', 'serpFeatures', 'keyword', 'kd']);
  });

  it('ignores moves beyond the available edges', () => {
    const available: KeywordColumnId[] = ['keyword', 'volume'];
    expect(moveKeywordColumn(['keyword', 'volume'], available, 'keyword', -1)).toEqual(['keyword', 'volume']);
    expect(moveKeywordColumn(['keyword', 'volume'], available, 'volume', 1)).toEqual(['keyword', 'volume']);
  });
});
