import { describe, expect, it } from 'vitest';
import { hostMatchesDomain, normalizeTargetDomain } from '../domains';

describe('normalizeTargetDomain', () => {
  it('accepts URLs and bare hostnames and strips protocol, www, port and path', () => {
    expect(normalizeTargetDomain('https://fortis-przeprowadzki.pl/')).toBe('fortis-przeprowadzki.pl');
    expect(normalizeTargetDomain('http://www.Example.com:8080/blog?x=1')).toBe('example.com');
    expect(normalizeTargetDomain('  Fortis-Przeprowadzki.pl  ')).toBe('fortis-przeprowadzki.pl');
    expect(normalizeTargetDomain('sub.example.co.uk')).toBe('sub.example.co.uk');
  });

  it('rejects invalid values and bare IP addresses', () => {
    for (const value of ['', '   ', null, undefined, 'not a domain', 'localhost', 'http://', '192.168.0.1', 'https://192.168.0.1/', 'exa mple.com', 42]) {
      expect(normalizeTargetDomain(value)).toBeNull();
    }
  });
});

describe('hostMatchesDomain', () => {
  it('matches the domain itself, www variants and subdomains', () => {
    expect(hostMatchesDomain('fortis-przeprowadzki.pl', 'fortis-przeprowadzki.pl')).toBe(true);
    expect(hostMatchesDomain('www.fortis-przeprowadzki.pl', 'fortis-przeprowadzki.pl')).toBe(true);
    expect(hostMatchesDomain('blog.fortis-przeprowadzki.pl', 'fortis-przeprowadzki.pl')).toBe(true);
    expect(hostMatchesDomain('FORTIS-PRZEPROWADZKI.PL.', 'fortis-przeprowadzki.pl')).toBe(true);
  });

  it('does not match unrelated or suffix-lookalike domains', () => {
    expect(hostMatchesDomain('notfortis-przeprowadzki.pl', 'fortis-przeprowadzki.pl')).toBe(false);
    expect(hostMatchesDomain('fortis-przeprowadzki.pl.evil.com', 'fortis-przeprowadzki.pl')).toBe(false);
    expect(hostMatchesDomain('olx.pl', 'fortis-przeprowadzki.pl')).toBe(false);
    expect(hostMatchesDomain('', 'fortis-przeprowadzki.pl')).toBe(false);
    expect(hostMatchesDomain('example.com', null)).toBe(false);
  });
});
