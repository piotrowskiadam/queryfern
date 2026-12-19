// CTR curve coefficients published by DataForSEO for Estimated Traffic Volume (ETV).
// https://dataforseo.com/help-center/how-is-etv-calculated

export const CTR_BY_POSITION: Record<number, number> = {
  1: 0.304,
  2: 0.162,
  3: 0.0973,
  4: 0.0659,
  5: 0.0469,
  6: 0.0338,
  7: 0.0256,
  8: 0.0197,
  9: 0.015,
  10: 0.0113,
};

export const ADS_DISCOUNT = 0.81;

export function ctrForPosition(position: number): number {
  if (position <= 0) return 0;
  if (position <= 10) return CTR_BY_POSITION[position] ?? 0.0113;
  if (position <= 22) return Math.max(0.0021, 0.0024 - (position - 20) * 0.0001);
  return 0.0021;
}

/** Estimated monthly organic visits for one keyword at a given organic position. */
export function estimateKeywordTraffic(
  volume: number | null | undefined,
  position: number,
  hasPaidResults = false,
): number | null {
  if (volume === null || volume === undefined) return null;
  const base = volume * ctrForPosition(position);
  return Math.round(base * (hasPaidResults ? ADS_DISCOUNT : 1));
}
