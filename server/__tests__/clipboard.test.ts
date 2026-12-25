import { describe, expect, it } from 'vitest';
import type { KeywordRow } from '../../shared/types';
import { buildKeywordClipboardTable, CLIPBOARD_TABLE_HEADERS } from '../../src/lib/clipboard';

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
  it('builds a TSV and HTML table with search volume and metrics', () => {
    const table = buildKeywordClipboardTable([
      makeRow({ keyword: 'keyword research', volume: 165000, kd: 81, cpc: 17.75, intent: 'informational' }),
      makeRow({ keyword: 'no metrics', volume: null, kd: null, cpc: null, intent: null }),
    ]);

    expect(table.rows).toBe(2);
    expect(table.text.split('\n')).toEqual([
      CLIPBOARD_TABLE_HEADERS.join('\t'),
      'keyword research\t165000\t81\t17.75\tInformational',
      'no metrics\t\t\t\t',
    ]);
    expect(table.html).toContain('<table><thead><tr><th>Keyword</th><th>Search volume</th>');
    expect(table.html).toContain('<td>165000</td>');
    expect(table.html).toContain('<td>Informational</td>');
  });

  it('escapes HTML and strips tabs and newlines from cells', () => {
    const table = buildKeywordClipboardTable([
      makeRow({ keyword: 'a\tb\n<c>&"d"', volume: 10, kd: 5, cpc: 0.5, intent: 'commercial' }),
    ]);

    expect(table.text.split('\n')[1]).toBe('a b <c>&"d"\t10\t5\t0.5\tCommercial');
    expect(table.html).toContain('a b &lt;c&gt;&amp;&quot;d&quot;');
  });
});
