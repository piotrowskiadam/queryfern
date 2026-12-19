import { describe, expect, it } from 'vitest';
import { extractDomainPositions } from '../services/positions';

describe('extractDomainPositions', () => {
  it('maps keyword positions for the tracked domain, including subdomains', () => {
    const rows = extractDomainPositions(
      [
        {
          domain: 'fortis-przeprowadzki.pl',
          keywords_positions: { 'przeprowadzki łódź': [2], 'przeprowadzki międzynarodowe': [5] },
        },
        { domain: 'www.fortis-przeprowadzki.pl', keywords_positions: { 'przeprowadzki łódź': [1, 7] } },
      ],
      'fortis-przeprowadzki.pl',
      ['przeprowadzki łódź', 'przeprowadzki międzynarodowe', 'przeprowadzki warszawa'],
    );
    expect(rows).toEqual([
      { keyword: 'przeprowadzki łódź', position: 1 },
      { keyword: 'przeprowadzki międzynarodowe', position: 5 },
      { keyword: 'przeprowadzki warszawa', position: null },
    ]);
  });

  it('ignores lookalike domains and malformed position values', () => {
    const rows = extractDomainPositions(
      [
        { domain: 'notfortis-przeprowadzki.pl', keywords_positions: { 'przeprowadzki łódź': [1] } },
        { domain: 'fortis-przeprowadzki.pl.evil.com', keywords_positions: { 'przeprowadzki łódź': [1] } },
        { domain: 'fortis-przeprowadzki.pl', keywords_positions: { 'przeprowadzki łódź': [0, null, 'n/a'], 'przeprowadzki warszawa': 14 } },
      ],
      'fortis-przeprowadzki.pl',
      ['przeprowadzki łódź', 'Przeprowadzki   Warszawa'],
    );
    expect(rows).toEqual([
      { keyword: 'przeprowadzki łódź', position: null },
      { keyword: 'Przeprowadzki   Warszawa', position: 14 },
    ]);
  });
});
