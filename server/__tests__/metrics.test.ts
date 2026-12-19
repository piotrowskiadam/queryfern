import { describe, expect, it } from 'vitest';
import { ADS_DISCOUNT, CTR_BY_POSITION, ctrForPosition, estimateKeywordTraffic } from '../../shared/metrics';

describe('DataForSEO CTR curve helpers', () => {
  it('uses the published coefficients for positions 1–10', () => {
    expect(CTR_BY_POSITION[1]).toBe(0.304);
    expect(ctrForPosition(1)).toBe(0.304);
    expect(ctrForPosition(10)).toBe(0.0113);
    expect(ctrForPosition(30)).toBe(0.0021);
  });

  it('computes estimated traffic with and without ads', () => {
    expect(estimateKeywordTraffic(165000, 1)).toBe(Math.round(165000 * 0.304));
    expect(estimateKeywordTraffic(165000, 1, true)).toBe(Math.round(165000 * 0.304 * ADS_DISCOUNT));
    expect(estimateKeywordTraffic(1000, 3)).toBe(97);
    expect(estimateKeywordTraffic(null, 1)).toBeNull();
    expect(estimateKeywordTraffic(undefined, 1)).toBeNull();
  });
});
