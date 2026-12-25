import { describe, expect, it } from 'vitest';
import type { KeywordRow } from '../../shared/types';
import { buildKeywordClipboardTable } from '../../src/lib/clipboard';

function makeRow(partial: Partial<KeywordRow> & { keyword: string }): KeywordRow {
  return {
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
    ...partial,
  };
}

describe('buildKeywordClipboardTable', () => {
  it('builds two columns (keyword and search volume) without a header row', () => {
    const table = buildKeywordClipboardTable([
      makeRow({ keyword: 'keyword research', volume: 165000, kd: 81, cpc: 17.75, intent: 'informational' }),
      makeRow({ keyword: 'no metrics', volume: null, kd: null, cpc: null, intent: null }),
    ]);

    expect(table.rows).toBe(2);
    expect(table.text.split('\n')).toEqual(['keyword research\t165000', 'no metrics\t']);
    expect(table.html).not.toContain('<th');
    expect(table.html).toContain('<table><tbody><tr><td>keyword research</td><td>165000</td></tr>');
    expect(table.html).toContain('<tr><td>no metrics</td><td></td></tr>');
  });

  it('escapes HTML and strips tabs and newlines from cells', () => {
    const table = buildKeywordClipboardTable([
      makeRow({ keyword: 'a\tb\n<c>&"d"', volume: 10 }),
    ]);

    expect(table.text).toBe('a b <c>&"d"\t10');
    expect(table.html).toContain('a b &lt;c&gt;&amp;&quot;d&quot;');
  });
});
