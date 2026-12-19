import { describe, expect, it } from 'vitest';
import type { KeywordRow } from '../../shared/types';
import {
  collectFeatureOptions,
  countActiveFilters,
  DEFAULT_KEYWORD_FILTERS,
  filterKeywordRows,
  isQuestionKeyword,
} from '../../src/components/KeywordFilters';
import { parseBulkInput } from '../../src/lib/keywords';
import { summarizeCsv } from '../../src/lib/exportRows';

function row(partial: Partial<KeywordRow>): KeywordRow {
  return {
    keyword: 'keyword',
    volume: 100,
    kd: 50,
    cpc: 1,
    competition: 0.2,
    competitionLevel: 'LOW',
    intent: 'informational',
    foreignIntents: [],
    trendMonthly: 0,
    trendQuarterly: 0,
    trendYearly: 0,
    monthly: [],
    serpFeatures: ['organic'],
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

const rows: KeywordRow[] = [
  row({ keyword: 'free keyword research tool', volume: 2400, kd: 88, cpc: 14.8, intent: 'commercial', serpFeatures: ['ai_overview', 'organic'] }),
  row({ keyword: 'how to do keyword research', volume: 880, kd: 53, cpc: 24.34, intent: 'informational', serpFeatures: ['organic', 'video'] }),
  row({ keyword: 'seo keyword research', volume: 8100, kd: 88, cpc: 13.23, intent: 'commercial', serpFeatures: ['ai_overview'] }),
  row({ keyword: 'keyword research jobs', volume: 100, kd: 12, cpc: 0.5, intent: 'transactional', serpFeatures: [] }),
];

describe('filterKeywordRows', () => {
  it('returns all rows with default filters', () => {
    expect(filterKeywordRows(rows, DEFAULT_KEYWORD_FILTERS)).toHaveLength(4);
  });

  it('applies volume, KD, CPC, intent, include and exclude together', () => {
    const result = filterKeywordRows(rows, {
      ...DEFAULT_KEYWORD_FILTERS,
      minVolume: '800',
      maxKd: '90',
      minCpc: '2',
      intent: 'commercial',
      include: 'keyword research',
      exclude: 'free, jobs',
    });
    expect(result.map((entry) => entry.keyword)).toEqual(['seo keyword research']);
  });

  it('filters by SERP feature and question intent', () => {
    const withVideo = filterKeywordRows(rows, { ...DEFAULT_KEYWORD_FILTERS, feature: 'video' });
    expect(withVideo.map((entry) => entry.keyword)).toEqual(['how to do keyword research']);
    const questions = filterKeywordRows(rows, { ...DEFAULT_KEYWORD_FILTERS, questionsOnly: true });
    expect(questions.map((entry) => entry.keyword)).toEqual(['how to do keyword research']);
  });

  it('excludes rows with missing KD when maxKd is set', () => {
    const withNull = [...rows, row({ keyword: 'no kd', kd: null })];
    const result = filterKeywordRows(withNull, { ...DEFAULT_KEYWORD_FILTERS, maxKd: '100' });
    expect(result.some((entry) => entry.keyword === 'no kd')).toBe(false);
  });

  it('counts active filters and collects feature options', () => {
    expect(countActiveFilters({ ...DEFAULT_KEYWORD_FILTERS, minVolume: '10', questionsOnly: true, search: 'free' })).toBe(3);
    expect(collectFeatureOptions(rows)).toEqual(['ai_overview', 'video']);
    expect(isQuestionKeyword('can i rank for this?')).toBe(true);
    expect(isQuestionKeyword('rank tracker')).toBe(false);
  });
});

describe('bulk input parsing', () => {
  it('limits to 100 valid keywords and reports an error when over the cap', () => {
    const source = Array.from({ length: 105 }, (_, index) => `keyword ${index + 1}`).join('\n');
    const parsed = parseBulkInput(source);
    expect(parsed.keywords).toHaveLength(100);
    expect(parsed.error).toContain('105 keywords');
  });

  it('ignores empty and over-long entries', () => {
    const parsed = parseBulkInput(`  SEO Tools \n\n${'x'.repeat(81)}\nseo tools`);
    expect(parsed.keywords).toEqual(['seo tools']);
    expect(parsed.error).toBeNull();
  });
});

describe('summarizeCsv', () => {
  it('totals volume and computes median KD and average CPC', () => {
    const summary = summarizeCsv([
      row({ volume: 100, kd: 10, cpc: 1 }),
      row({ volume: 200, kd: 30, cpc: 3 }),
      row({ volume: 300, kd: 80, cpc: null }),
      row({ volume: null, kd: null, cpc: 5 }),
    ]);
    expect(summary.totalVolume).toBe(600);
    expect(summary.medianKd).toBe(30);
    expect(summary.avgCpc).toBe(3);
  });
});
