import { describe, expect, it } from 'vitest';
import { REDUCE_MOTION_STORAGE_KEY, resolveReducedMotion } from '../../src/lib/motion';

describe('motion preference helpers', () => {
  it('uses an explicit stored preference when present', () => {
    expect(resolveReducedMotion(true, false)).toBe(true);
    expect(resolveReducedMotion(false, true)).toBe(false);
  });

  it('falls back to the system preference when no choice is stored', () => {
    expect(resolveReducedMotion(null, true)).toBe(true);
    expect(resolveReducedMotion(null, false)).toBe(false);
  });

  it('exposes a stable localStorage key', () => {
    expect(REDUCE_MOTION_STORAGE_KEY).toBe('queryfern.reduceMotion.v1');
  });
});
