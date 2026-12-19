import { describe, expect, it } from 'vitest';
import {
  displayUrlFromUrl,
  domainFromUrl,
  extractIdeaItems,
  extractPeopleAlsoAsk,
  extractRelatedSearches,
  normalizeKeywordItem,
  normalizeMonthly,
  parseKeywordInput,
  sortRowsByVolume,
  dedupeRows,
  isGoogleGotoUrl,
  isQuestionPhrase,
  normalizeKeywordItem as normalize,
} from '../normalize';

describe('normalizeKeywordItem', () => {
  it('maps DataForSEO keyword payloads into the shared KeywordRow shape', () => {
    const row = normalize({
      keyword: 'Keyword Research',
      keyword_info: {
        search_volume: 165000,
        cpc: 17.75,
        competition: 0.04,
        competition_level: 'LOW',
        low_top_of_page_bid: 3.87,
        high_top_of_page_bid: 28.26,
        last_updated_time: '2026-12-16 01:57:49 +00:00',
        monthly_searches: [
          { year: 2026, month: 11, search_volume: 90500 },
          { year: 2026, month: 10, search_volume: 201000 },
        ],
        search_volume_trend: { monthly: -55, quarterly: -80, yearly: 3671 },
        categories: [10004, 10276],
      },
      keyword_properties: { keyword_difficulty: 81, core_keyword: null },
      search_intent_info: { main_intent: 'informational', foreign_intent: ['commercial'] },
      serp_info: { serp_item_types: ['ai_overview', 'organic', 'people_also_ask', 'organic'] },
      avg_backlinks_info: { backlinks: 8011.4, referring_domains: 2205.3, main_domain_rank: 598.9 },
    });

    expect(row.keyword).toBe('keyword research');
    expect(row.volume).toBe(165000);
    expect(row.kd).toBe(81);
    expect(row.cpc).toBe(17.75);
    expect(row.competition).toBe(0.04);
    expect(row.intent).toBe('informational');
    expect(row.foreignIntents).toEqual(['commercial']);
    expect(row.serpFeatures).toEqual(['ai_overview', 'organic', 'people_also_ask']);
    expect(row.avgReferringDomains).toBe(2205.3);
    expect(row.trendYearly).toBe(3671);
    expect(row.monthly).toEqual([
      { year: 2026, month: 10, volume: 201000 },
      { year: 2026, month: 11, volume: 90500 },
    ]);
  });

  it('tolerates missing and null fields', () => {
    const row = normalizeKeywordItem({ keyword: 'bare keyword' });
    expect(row.volume).toBeNull();
    expect(row.kd).toBeNull();
    expect(row.foreignIntents).toEqual([]);
    expect(row.monthly).toEqual([]);
    expect(row.serpFeatures).toEqual([]);
  });
});

describe('monthly history', () => {
  it('sorts ascending and keeps the latest 24 valid points', () => {
    const raw = Array.from({ length: 30 }, (_, index) => ({ year: 2024 + Math.floor(index / 12), month: (index % 12) + 1, search_volume: index }));
    const points = normalizeMonthly(raw.reverse());
    expect(points).toHaveLength(24);
    expect(points[0]).toEqual({ year: 2024, month: 7, volume: 6 });
    expect(points[points.length - 1]).toEqual({ year: 2026, month: 6, volume: 29 });
  });
});

describe('idea extraction', () => {
  it('unwraps related keyword payloads', () => {
    const items = extractIdeaItems('related', { items: [{ keyword_data: { keyword: 'seo tool' } }, { keyword_data: { keyword: 'rank tracker' } }] });
    expect(items.map((item) => item.keyword)).toEqual(['seo tool', 'rank tracker']);
  });

  it('dedupes and sorts rows by volume descending', () => {
    const rows = dedupeRows(
      sortRowsByVolume([
        normalizeKeywordItem({ keyword: 'low', keyword_info: { search_volume: 10 } }),
        normalizeKeywordItem({ keyword: 'high', keyword_info: { search_volume: 500 } }),
        normalizeKeywordItem({ keyword: 'HIGH', keyword_info: { search_volume: 900 } }),
        normalizeKeywordItem({ keyword: 'none' }),
      ]),
    );
    expect(rows.map((row) => row.keyword)).toEqual(['high', 'low', 'none']);
  });
});

describe('SERP helpers', () => {
  it('extracts people also ask questions and related searches', () => {
    const items = [
      { type: 'people_also_ask', items: [{ title: 'What is keyword research?' }, { title: 'What is keyword research?' }, { title: 'How do I start?' }] },
      { type: 'related_searches', items: [{ title: 'free keyword tool' }, { title: 'seo keywords' }] },
    ];
    expect(extractPeopleAlsoAsk(items)).toEqual(['What is keyword research?', 'How do I start?']);
    expect(extractRelatedSearches(items)).toEqual(['free keyword tool', 'seo keywords']);
  });

  it('detects Google redirect links and domains', () => {
    expect(isGoogleGotoUrl('https://google.com/goto?url=abc')).toBe(true);
    expect(isGoogleGotoUrl('https://www.google.com/search?q=test')).toBe(true);
    expect(isGoogleGotoUrl('https://www.semrush.com/analytics/keywordmagic/')).toBe(false);
    expect(domainFromUrl('https://www.Semrush.com/analytics/')).toBe('semrush.com');
    expect(displayUrlFromUrl('https://www.semrush.com/analytics/keywordmagic/')).toBe('semrush.com/analytics/keywordmagic/');
  });

  it('flags question keywords', () => {
    expect(isQuestionPhrase('how to do keyword research')).toBe(true);
    expect(isQuestionPhrase('keyword research')).toBe(false);
    expect(isQuestionPhrase('is seo dead?')).toBe(true);
  });
});

describe('parseKeywordInput', () => {
  it('splits bulk input, lowercases, trims and dedupes', () => {
    expect(parseKeywordInput('  Keyword Research \nseo tools, keyword research, ,  best coffee grinder ', true)).toEqual([
      'keyword research',
      'seo tools',
      'best coffee grinder',
    ]);
  });

  it('keeps a single keyword intact when not in bulk mode', () => {
    expect(parseKeywordInput('  How to   do SEO ')).toEqual(['how to do seo']);
  });
});
