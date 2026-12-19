import { describe, expect, it } from 'vitest';
import { parseFlag } from '../flags';

describe('parseFlag', () => {
  it('accepts the flag formats used by the browser client and hand-written URLs', () => {
    expect(parseFlag('1')).toBe(true);
    expect(parseFlag('true')).toBe(true);
    expect(parseFlag('TRUE')).toBe(true);
    expect(parseFlag('yes')).toBe(true);
    expect(parseFlag(['true'])).toBe(true);
    expect(parseFlag(true)).toBe(true);
  });

  it('treats false-like and missing values as false', () => {
    expect(parseFlag('0')).toBe(false);
    expect(parseFlag('false')).toBe(false);
    expect(parseFlag('')).toBe(false);
    expect(parseFlag(undefined)).toBe(false);
    expect(parseFlag(null)).toBe(false);
    expect(parseFlag(false)).toBe(false);
  });
});
