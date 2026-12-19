import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { LandingPage } from './LandingPage';
import { BulkExplorePage } from './BulkExplorePage';
import { KeywordExplorer } from './KeywordExplorer';
import { parseBulkInput } from '../lib/keywords';
import { getMarketPrefs } from '../lib/recent';

export function ExplorePage() {
  const [searchParams] = useSearchParams();
  const rawQ = searchParams.get('q') || '';
  const prefs = getMarketPrefs();
  const parsedLoc = Number(searchParams.get('loc'));
  const locationCode = Number.isFinite(parsedLoc) && parsedLoc > 0 ? parsedLoc : prefs.locationCode;
  const languageCode = searchParams.get('lang') || prefs.languageCode;

  if (!rawQ.trim()) return <LandingPage />;

  const isBulk = searchParams.get('bulk') === '1' || /[\n,]/.test(rawQ);
  if (isBulk) {
    const parsed = parseBulkInput(rawQ, 100);
    if (!parsed.keywords.length) return <LandingPage />;
    return (
      <BulkExplorePage
        key={`${parsed.keywords.join('|')}|${locationCode}|${languageCode}`}
        keywords={parsed.keywords}
        locationCode={locationCode}
        languageCode={languageCode}
      />
    );
  }

  const keyword = rawQ.replace(/\s+/g, ' ').trim().toLowerCase();
  return <KeywordExplorer key={`${keyword}|${locationCode}|${languageCode}`} keyword={keyword} locationCode={locationCode} languageCode={languageCode} />;
}
