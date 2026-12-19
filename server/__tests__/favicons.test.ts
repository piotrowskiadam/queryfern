import { describe, expect, it } from 'vitest';
import { normalizeFaviconDomain, sniffImageType } from '../favicons';

describe('normalizeFaviconDomain', () => {
  it('normalises valid hostnames', () => {
    expect(normalizeFaviconDomain('Fortis-Przeprowadzki.pl')).toBe('fortis-przeprowadzki.pl');
    expect(normalizeFaviconDomain(' www.semrush.com. ')).toBe('www.semrush.com');
    expect(normalizeFaviconDomain('sub.domain.co.uk')).toBe('sub.domain.co.uk');
    expect(normalizeFaviconDomain('xn--bcher-kva.example')).toBe('xn--bcher-kva.example');
  });

  it('rejects URLs, paths and malformed hostnames', () => {
    for (const value of [
      '',
      null,
      undefined,
      'localhost',
      'https://example.com',
      'example.com/path',
      'exa mple.com',
      '../etc/passwd',
      'a..b.com',
      '-bad.com',
      'bad-.com',
      'a'.repeat(254),
      123,
    ]) {
      expect(normalizeFaviconDomain(value)).toBeNull();
    }
  });
});

describe('sniffImageType', () => {
  it('recognises common favicon formats by magic bytes', () => {
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe('image/png');
    expect(sniffImageType(Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01]))).toBe('image/x-icon');
    expect(sniffImageType(Buffer.from('GIF89a'))).toBe('image/gif');
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageType(Buffer.from('RIFFxxxxWEBP'))).toBe('image/webp');
    expect(sniffImageType(Buffer.from('  <svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe('image/svg+xml');
  });

  it('rejects HTML error pages and empty payloads', () => {
    expect(sniffImageType(Buffer.from('<!doctype html><html></html>'))).toBeNull();
    expect(sniffImageType(Buffer.from('not an image at all'))).toBeNull();
    expect(sniffImageType(Buffer.alloc(0))).toBeNull();
  });
});
