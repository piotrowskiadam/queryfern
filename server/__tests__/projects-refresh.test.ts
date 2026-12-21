import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeywordList } from '../../shared/types';

vi.mock('../locations', () => ({
  requireLocation: vi.fn(async () => ({ code: 2616, name: 'Poland', iso: 'PL', languages: [{ code: 'pl', name: 'Polish' }] })),
  requireLanguage: vi.fn(() => ({ code: 'pl', name: 'Polish' })),
}));

vi.mock('../store', () => ({
  allKeywordLists: vi.fn(),
  touchKeywordLists: vi.fn(),
}));

vi.mock('../services/explorer', () => ({
  getBulkOverview: vi.fn(),
}));

vi.mock('../services/positions', () => ({
  getListPositions: vi.fn(),
}));

import { getProjectsRefreshEstimate, refreshAllProjects } from '../services/projects';
import { getBulkOverview } from '../services/explorer';
import { getListPositions } from '../services/positions';
import { allKeywordLists, touchKeywordLists } from '../store';

function makeList(partial: Partial<KeywordList> & { id: string; keywords: string[] }): KeywordList {
  return {
    name: partial.id,
    description: '',
    targetDomain: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

const lists: KeywordList[] = [
  makeList({ id: 'a', name: 'Alpha', keywords: ['Przeprowadzki Łódź', 'piercing łódź'], targetDomain: 'alpha.pl' }),
  makeList({ id: 'b', name: 'Beta', keywords: ['piercing łódź', 'tatuaż łódź'], targetDomain: null }),
  makeList({ id: 'c', name: 'Empty', keywords: [], targetDomain: 'empty.pl' }),
];

describe('refreshAllProjects orchestration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('refreshes unique keywords together, checks tracked lists and touches active lists', async () => {
    vi.mocked(allKeywordLists).mockReturnValue(lists);
    vi.mocked(getBulkOverview).mockResolvedValue({
      rows: [{ keyword: 'przeprowadzki łódź' }, { keyword: 'piercing łódź' }, { keyword: 'tatuaż łódź' }] as never,
      missing: [],
      cost: 0.01236,
      cachedCount: 0,
      liveCount: 3,
      fetchedAt: '2026-01-01T00:00:00.000Z',
      location: { code: 2616, name: 'Poland', iso: 'PL', languages: [{ code: 'pl', name: 'Polish' }] },
      language: { code: 'pl', name: 'Polish' },
    });
    vi.mocked(getListPositions).mockResolvedValue({
      listId: 'a',
      domain: 'alpha.pl',
      items: [{ keyword: 'piercing łódź', position: 4 }],
      foundCount: 1,
      totalCount: 2,
      location: { code: 2616, name: 'Poland', iso: 'PL', languages: [{ code: 'pl', name: 'Polish' }] },
      language: { code: 'pl', name: 'Polish' },
      cached: false,
      cachedAt: '2026-01-01T00:00:00.000Z',
      cost: 0.01212,
      source: 'test',
    });

    const result = await refreshAllProjects({ location: 2616, language: 'pl' });

    expect(getBulkOverview).toHaveBeenCalledTimes(1);
    expect(getBulkOverview).toHaveBeenCalledWith({
      keywords: ['przeprowadzki łódź', 'piercing łódź', 'tatuaż łódź'],
      location: 2616,
      language: 'pl',
      refresh: true,
    });
    expect(getListPositions).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getListPositions).mock.calls[0][0].list.id).toBe('a');
    expect(vi.mocked(getListPositions).mock.calls[0][0].refresh).toBe(true);
    expect(touchKeywordLists).toHaveBeenCalledWith(['a', 'b'], result.refreshedAt);

    expect(result.totals).toMatchObject({
      lists: 3,
      activeLists: 2,
      listsWithDomain: 1,
      uniqueKeywords: 3,
      overviewFetched: 3,
      positionChecks: 1,
      positionsChecked: 1,
      positionsFound: 1,
    });
    expect(result.cost).toEqual({ overview: 0.01236, positions: 0.01212, total: 0.02448 });
    expect(result.failures).toEqual([]);
    const beta = result.lists.find((entry) => entry.listId === 'b');
    expect(beta).toMatchObject({ targetDomain: null, foundCount: null, positions: null });
    const empty = result.lists.find((entry) => entry.listId === 'c');
    expect(empty).toMatchObject({ keywordCount: 0, foundCount: null });
  });

  it('records a failed overview batch, skips touching lists, but still checks positions', async () => {
    vi.mocked(allKeywordLists).mockReturnValue(lists);
    vi.mocked(getBulkOverview).mockRejectedValue(new Error('DataForSEO unavailable'));
    vi.mocked(getListPositions).mockResolvedValue({
      listId: 'a',
      domain: 'alpha.pl',
      items: [],
      foundCount: 0,
      totalCount: 2,
      location: { code: 2616, name: 'Poland', iso: 'PL', languages: [{ code: 'pl', name: 'Polish' }] },
      language: { code: 'pl', name: 'Polish' },
      cached: false,
      cachedAt: '2026-01-01T00:00:00.000Z',
      cost: 0.012,
      source: 'test',
    });

    const result = await refreshAllProjects({ location: 2616, language: 'pl' });

    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toMatchObject({ scope: 'Keyword overviews (batch 1)', message: 'DataForSEO unavailable' });
    expect(result.totals.overviewFetched).toBe(0);
    expect(result.totals.positionsChecked).toBe(1);
    expect(result.cost).toEqual({ overview: 0, positions: 0.012, total: 0.012 });
    expect(touchKeywordLists).not.toHaveBeenCalled();
  });

  it('refreshes only the selected list ids', async () => {
    vi.mocked(allKeywordLists).mockReturnValue(lists);
    vi.mocked(getBulkOverview).mockResolvedValue({
      rows: [{ keyword: 'przeprowadzki łódź' }, { keyword: 'piercing łódź' }] as never,
      missing: [],
      cost: 0.01224,
      cachedCount: 0,
      liveCount: 2,
      fetchedAt: '2026-01-01T00:00:00.000Z',
      location: { code: 2616, name: 'Poland', iso: 'PL', languages: [{ code: 'pl', name: 'Polish' }] },
      language: { code: 'pl', name: 'Polish' },
    });
    vi.mocked(getListPositions).mockResolvedValue({
      listId: 'a',
      domain: 'alpha.pl',
      items: [],
      foundCount: 0,
      totalCount: 2,
      location: { code: 2616, name: 'Poland', iso: 'PL', languages: [{ code: 'pl', name: 'Polish' }] },
      language: { code: 'pl', name: 'Polish' },
      cached: false,
      cachedAt: '2026-01-01T00:00:00.000Z',
      cost: 0.01212,
      source: 'test',
    });

    const result = await refreshAllProjects({ location: 2616, language: 'pl', listIds: ['a'] });

    expect(getBulkOverview).toHaveBeenCalledWith({
      keywords: ['przeprowadzki łódź', 'piercing łódź'],
      location: 2616,
      language: 'pl',
      refresh: true,
    });
    expect(getListPositions).toHaveBeenCalledTimes(1);
    expect(vi.mocked(getListPositions).mock.calls[0][0].list.id).toBe('a');
    expect(touchKeywordLists).toHaveBeenCalledWith(['a'], result.refreshedAt);
    expect(result.totals).toMatchObject({ lists: 1, activeLists: 1, uniqueKeywords: 2, positionChecks: 1 });
    expect(result.lists.map((entry) => entry.listId)).toEqual(['a']);
  });

  it('estimates only selected list ids from a comma-separated query value', async () => {
    vi.mocked(allKeywordLists).mockReturnValue(lists);

    const estimate = await getProjectsRefreshEstimate(2616, 'pl', 'b, a');

    expect(estimate.totals).toMatchObject({ lists: 2, activeLists: 2, uniqueKeywords: 3, positionChecks: 1 });
    expect(estimate.lists.map((entry) => entry.listId)).toEqual(['a', 'b']);
    expect(getBulkOverview).not.toHaveBeenCalled();
  });

  it('rejects when there are no lists, no saved keywords, or selected ids are missing', async () => {
    vi.mocked(allKeywordLists).mockReturnValue([]);
    await expect(refreshAllProjects({ location: 2616, language: 'pl' })).rejects.toMatchObject({ code: 'NO_LISTS' });

    vi.mocked(allKeywordLists).mockReturnValue([makeList({ id: 'empty', keywords: [], targetDomain: 'example.com' })]);
    await expect(refreshAllProjects({ location: 2616, language: 'pl' })).rejects.toMatchObject({ code: 'NO_KEYWORDS' });

    vi.mocked(allKeywordLists).mockReturnValue(lists);
    await expect(refreshAllProjects({ location: 2616, language: 'pl', listIds: ['missing'] })).rejects.toMatchObject({
      code: 'NO_SELECTED_LISTS',
    });
  });
});
