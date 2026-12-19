import { describe, expect, it } from 'vitest';
import type { KeywordList } from '../../shared/types';
import { computeProjectsRefreshPlan } from '../services/projects';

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

describe('computeProjectsRefreshPlan', () => {
  it('counts unique keywords once, batches overviews and adds one position check per tracked list', () => {
    const plan = computeProjectsRefreshPlan([
      makeList({ id: 'a', keywords: ['Przeprowadzki Łódź', 'przeprowadzki łódź', 'piercing łódź'], targetDomain: 'fortis-przeprowadzki.pl' }),
      makeList({ id: 'b', keywords: ['piercing łódź', 'tatuaż łódź'], targetDomain: 'miloscstudio.com' }),
      makeList({ id: 'c', keywords: ['keyword research'], targetDomain: null }),
    ]);
    expect(plan.totals).toEqual({
      lists: 3,
      activeLists: 3,
      listsWithDomain: 2,
      keywords: 6,
      uniqueKeywords: 4,
      batches: 1,
      positionChecks: 2,
    });
    // overview: 1 * 0.012 + 4 * 0.00012 = 0.01248; positions: 2 * (0.012 + 0.00012) = 0.02424
    expect(plan.estimate).toEqual({ overviewCost: 0.01248, positionsCost: 0.02424, totalCost: 0.03672 });
    expect(plan.lists[0]).toMatchObject({ listId: 'a', checksPositions: true, keywordCount: 3, targetDomain: 'fortis-przeprowadzki.pl' });
    expect(plan.lists[2]).toMatchObject({ listId: 'c', checksPositions: false, targetDomain: null });
  });

  it('splits large keyword sets into batches of 100', () => {
    const keywords = Array.from({ length: 205 }, (_, index) => `keyword ${index}`);
    const plan = computeProjectsRefreshPlan([makeList({ id: 'big', keywords, targetDomain: null })]);
    expect(plan.totals.batches).toBe(3);
    expect(plan.totals.uniqueKeywords).toBe(205);
    expect(plan.estimate.positionsCost).toBe(0);
    expect(plan.estimate.totalCost).toBe(Number((3 * 0.012 + 205 * 0.00012).toFixed(6)));
  });

  it('skips empty lists and never charges for lists without keywords', () => {
    const plan = computeProjectsRefreshPlan([
      makeList({ id: 'empty', keywords: [], targetDomain: 'example.com' }),
      makeList({ id: 'empty2', keywords: [], targetDomain: null }),
    ]);
    expect(plan.totals).toMatchObject({ lists: 2, activeLists: 0, listsWithDomain: 0, uniqueKeywords: 0, batches: 0, positionChecks: 0 });
    expect(plan.estimate.totalCost).toBe(0);
  });
});
