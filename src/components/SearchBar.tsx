import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Layers, ListPlus, Search } from 'lucide-react';
import { useLocations, useStatus } from '../lib/hooks';
import { getMarketPrefs, saveMarketPrefs } from '../lib/recent';
import { LocationSelect } from './LocationSelect';
import { BulkSearchModal } from './BulkSearchModal';
import type { LocationOption } from '../../shared/types';
import { useI18n } from '../i18n/I18nProvider';

const FALLBACK_US: LocationOption = {
  code: 2840,
  name: 'United States',
  iso: 'US',
  languages: [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
  ],
};

export function SearchBar({ variant }: { variant: 'compact' | 'hero' }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const locationsQuery = useLocations();
  const statusQuery = useStatus();
  const locations = locationsQuery.data?.locations || [FALLBACK_US];
  const inputRef = useRef<HTMLInputElement>(null);
  const [bulkOpen, setBulkOpen] = useState(false);

  const q = searchParams.get('q') || '';
  const isBulk = searchParams.get('bulk') === '1' || /[\n,]/.test(q);
  const canonicalSingle = isBulk ? '' : q;
  const [value, setValue] = useState(canonicalSingle);

  const urlLoc = Number(searchParams.get('loc'));
  const urlLang = searchParams.get('lang') || '';
  const prefs = getMarketPrefs();
  const [market, setMarket] = useState({
    locationCode: Number.isFinite(urlLoc) && urlLoc > 0 ? urlLoc : prefs.locationCode,
    languageCode: urlLang || prefs.languageCode,
  });

  useEffect(() => {
    setValue(canonicalSingle);
  }, [canonicalSingle]);

  useEffect(() => {
    if (Number.isFinite(urlLoc) && urlLoc > 0) {
      setMarket({ locationCode: urlLoc, languageCode: urlLang || 'en' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlLoc, urlLang]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const modalOpen = Boolean(document.querySelector('[role="dialog"]'));
      const slash = event.key === '/' && !typing && !modalOpen;
      const cmdK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !modalOpen;
      if (slash || cmdK) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const activeLocation = locations.find((entry) => entry.code === market.locationCode) || locations[0] || FALLBACK_US;
  const activeLanguage = activeLocation.languages.some((entry) => entry.code === market.languageCode)
    ? market.languageCode
    : activeLocation.languages.find((entry) => entry.code === 'en')?.code || activeLocation.languages[0]?.code || 'en';

  const applyMarket = (nextLoc: number, nextLang: string) => {
    setMarket({ locationCode: nextLoc, languageCode: nextLang });
    saveMarketPrefs({ locationCode: nextLoc, languageCode: nextLang });
    if (location.pathname === '/') {
      const next = new URLSearchParams(searchParams);
      next.set('loc', String(nextLoc));
      next.set('lang', nextLang);
      setSearchParams(next, { replace: true });
    }
  };

  const submit = (raw: string) => {
    const keyword = raw.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!keyword) {
      inputRef.current?.focus();
      return;
    }
    if (keyword.length > 80) return;
    saveMarketPrefs({ locationCode: activeLocation.code, languageCode: activeLanguage });
    const next = new URLSearchParams();
    next.set('q', keyword);
    next.set('loc', String(activeLocation.code));
    next.set('lang', activeLanguage);
    navigate(`/?${next.toString()}`);
    setValue(keyword);
    inputRef.current?.blur();
  };

  const submitBulk = (keywords: string[]) => {
    if (!keywords.length) return;
    saveMarketPrefs({ locationCode: activeLocation.code, languageCode: activeLanguage });
    const next = new URLSearchParams();
    next.set('q', keywords.join('\n'));
    next.set('bulk', '1');
    next.set('loc', String(activeLocation.code));
    next.set('lang', activeLanguage);
    navigate(`/?${next.toString()}`);
    setValue('');
  };

  const apiConfigured = statusQuery.data?.auth.configured;

  const bulkModal = (
    <BulkSearchModal
      open={bulkOpen}
      onClose={() => setBulkOpen(false)}
      locations={locations}
      locationCode={activeLocation.code}
      languageCode={activeLanguage}
      onMarketChange={applyMarket}
      onSubmit={submitBulk}
    />
  );

  if (variant === 'hero') {
    return (
      <>
        <form
          className="rounded-[28px] border border-line bg-surface p-2 shadow-[0_2px_4px_rgba(14,27,26,0.04),0_28px_70px_-28px_rgba(14,27,26,0.28)]"
          onSubmit={(event) => {
            event.preventDefault();
            submit(value);
          }}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3 pl-3 sm:pl-4">
              <Search size={22} strokeWidth={2} className="shrink-0 text-muted-2" />
              <input
                ref={inputRef}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={t('Enter a keyword — e.g. project management software')}
                aria-label={t('Keyword to explore')}
                autoComplete="off"
                spellCheck={false}
                maxLength={80}
                className="h-14 min-w-0 flex-1 bg-transparent text-[17px] font-medium tracking-[-0.015em] text-ink outline-none placeholder:font-normal placeholder:text-muted-2 sm:h-16 sm:text-[19px]"
              />
            </div>
            <button type="submit" className="btn btn-primary h-12 shrink-0 px-6 text-[14px] sm:mr-1 sm:h-[52px] sm:px-7">
              {t('Explore keyword')}
              <ArrowUpRight size={17} strokeWidth={2.4} />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 px-1.5 pt-2.5 sm:px-2">
            <div className="flex flex-wrap items-center gap-1">
              <LocationSelect
                locations={locations}
                locationCode={activeLocation.code}
                languageCode={activeLanguage}
                onSelect={applyMarket}
                align="left"
                menuWidth={330}
              />
              <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="focus-ring inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-ink-2 transition hover:bg-surface-2"
              >
                <ListPlus size={15} strokeWidth={2} className="text-ink-3" />
                {t('Bulk keywords')}
              </button>
            </div>
            <div className="hidden items-center gap-2 pr-2 text-[11.5px] text-muted-2 lg:flex">
              <span>{t('Quick focus')}</span>
              <span className="kbd">/</span>
              <span className="kbd">⌘K</span>
            </div>
          </div>
        </form>
        {bulkModal}
        {apiConfigured === false ? (
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-2.5 text-[12.5px] text-warn-text">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
            {t('DataForSEO is not connected yet. You can enter a keyword, then add your API key when prompted.')}
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(value);
        }}
        className="flex h-11 w-full items-center gap-1 rounded-full border border-line bg-surface pl-3.5 pr-1 shadow-[0_1px_2px_rgba(14,27,26,0.04)] transition focus-within:border-ink/35 focus-within:shadow-[0_0_0_3px_rgba(14,27,26,0.05)]"
      >
        <Search size={16} strokeWidth={2.1} className="shrink-0 text-muted-2" />
        <input
          ref={inputRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={isBulk ? t('Search another keyword…') : t('Search a keyword…')}
          aria-label={t('Search a keyword')}
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          className="h-full min-w-0 flex-1 bg-transparent px-2 text-[13.5px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-muted-2"
        />
        <div className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
        <div>
          <LocationSelect
            locations={locations}
            locationCode={activeLocation.code}
            languageCode={activeLanguage}
            onSelect={applyMarket}
            size="sm"
            align="right"
            menuWidth={320}
            compactOnMobile
          />
        </div>
        <button
          type="button"
          onClick={() => setBulkOpen(true)}
          className="focus-ring hidden h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink md:grid"
          title={t('Bulk keyword research')}
          aria-label={t('Bulk keyword research')}
        >
          <Layers size={15} strokeWidth={2} />
        </button>
        <button type="submit" className="btn btn-dark btn-sm h-8 shrink-0 px-3.5">
          <span className="hidden sm:inline">{t('Explore')}</span>
          <ArrowUpRight size={15} strokeWidth={2.4} className="sm:hidden" />
        </button>
      </form>
      {bulkModal}
    </>
  );
}
