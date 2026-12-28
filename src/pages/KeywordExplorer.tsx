import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Copy,
  FolderPlus,
  LayoutGrid,
  Lightbulb,
  ListFilter,
  ListTree,
  MapPin,
  RefreshCw,
  Waypoints,
} from 'lucide-react';
import type { IdeaType, TrackedDomain } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { useRefreshControl } from '../lib/hooks';
import { addRecentSearch } from '../lib/recent';
import { formatDate, formatRelative } from '../lib/format';
import { useToast } from '../components/Toast';
import { AddToListModal } from '../components/AddToListModal';
import { OverviewTab } from './OverviewTab';
import { IdeasView, type MatchingControl } from './IdeasView';
import { SerpOverviewTab } from './SerpOverviewTab';
import { ChartSkeleton, ErrorPanel } from '../components/StateBlocks';
import { useI18n } from '../i18n/I18nProvider';

type TabId = 'overview' | 'matching' | 'related' | 'suggestions' | 'serp';

const TABS: Array<{ id: TabId; label: string; icon: typeof LayoutGrid; title: string }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid, title: 'Volume, difficulty, traffic potential, and trend' },
  { id: 'matching', label: 'Matching terms', icon: ListFilter, title: 'Keywords containing your seed words' },
  { id: 'related', label: 'Related terms', icon: Waypoints, title: 'Queries from Google’s related-searches graph' },
  { id: 'suggestions', label: 'Search suggestions', icon: Lightbulb, title: 'Category-driven semantic keyword ideas' },
  { id: 'serp', label: 'SERP overview', icon: ListTree, title: 'Top 10 pages, link metrics, and estimated traffic' },
];

const VALID_TABS = new Set<TabId>(TABS.map((tab) => tab.id));

interface KeywordExplorerProps {
  keyword: string;
  locationCode: number;
  languageCode: string;
}

export function KeywordExplorer({ keyword, locationCode, languageCode }: KeywordExplorerProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const rawTab = searchParams.get('tab') as TabId | null;
  const tab: TabId = rawTab && VALID_TABS.has(rawTab) ? rawTab : 'overview';

  const overviewRefresh = useRefreshControl();
  const matchingRefresh = useRefreshControl();
  const serpFullRefresh = useRefreshControl();
  const [matchingMatch, setMatchingMatch] = useState<'terms' | 'phrase'>('terms');
  const [unlockRequested, setUnlockRequested] = useState(false);
  const [copied, setCopied] = useState(false);
  const [addKeywords, setAddKeywords] = useState<string[] | null>(null);

  useEffect(() => {
    setMatchingMatch('terms');
    setAddKeywords(null);
    setUnlockRequested(false);
  }, [keyword, locationCode, languageCode]);

  const overviewQ = useQuery({
    queryKey: ['overview', keyword, locationCode, languageCode, overviewRefresh.nonce],
    queryFn: async () => {
      const force = overviewRefresh.consumeForce();
      return api.overview({ keyword, location: locationCode, language: languageCode, refresh: force });
    },
    placeholderData: (previousData, previousQuery) => {
      const key = previousQuery?.queryKey as unknown[] | undefined;
      if (key && key[1] === keyword && key[2] === locationCode && key[3] === languageCode) return previousData;
      return undefined;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const overview = overviewQ.data;
  const hasOverview = Boolean(overview);

  const matchingQ = useQuery({
    queryKey: ['ideas', 'matching', keyword, locationCode, languageCode, matchingMatch, 'default', matchingRefresh.nonce],
    queryFn: async () => {
      const force = matchingRefresh.consumeForce();
      return api.ideas({
        type: 'matching',
        keyword,
        location: locationCode,
        language: languageCode,
        match: matchingMatch,
        refresh: force,
      });
    },
    enabled: hasOverview && (tab === 'overview' || tab === 'matching'),
    placeholderData: (previousData, previousQuery) => {
      const key = previousQuery?.queryKey as unknown[] | undefined;
      if (key && key[1] === 'matching' && key[2] === keyword && key[3] === locationCode && key[4] === languageCode) return previousData;
      return undefined;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const serpFastQ = useQuery({
    queryKey: ['serp-fast', keyword, locationCode, languageCode],
    queryFn: () => api.serp({ keyword, location: locationCode, language: languageCode, full: false }),
    enabled: hasOverview && tab !== 'serp',
    staleTime: 5 * 60_000,
    retry: false,
  });

  // The full SERP (resolved publisher links + link metrics) is shared by the SERP overview tab
  // and the overview's "Unlock hidden links" action. Opening either one starts the same query.
  const fullSerpQ = useQuery({
    queryKey: ['serp-full', keyword, locationCode, languageCode, serpFullRefresh.nonce],
    queryFn: async () => {
      const force = serpFullRefresh.consumeForce();
      return api.serp({ keyword, location: locationCode, language: languageCode, full: true, refresh: force });
    },
    enabled: hasOverview && (tab === 'serp' || unlockRequested),
    placeholderData: (previousData, previousQuery) => {
      const key = previousQuery?.queryKey as unknown[] | undefined;
      if (key && key[1] === keyword && key[2] === locationCode && key[3] === languageCode) return previousData;
      return undefined;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  // Prefer the resolved top URL once the full SERP is available; fall back to the fast snapshot.
  const topUrl = (tab !== 'serp' ? fullSerpQ.data?.topUrl : null) || serpFastQ.data?.topUrl || null;
  const trafficPotentialQ = useQuery({
    queryKey: ['traffic-potential', keyword, locationCode, languageCode, topUrl],
    queryFn: () => api.trafficPotential({ url: topUrl!, location: locationCode, language: languageCode }),
    enabled: hasOverview && Boolean(topUrl) && tab !== 'serp',
    staleTime: 5 * 60_000,
    retry: false,
  });

  const targetParam = (searchParams.get('target') || '').trim().toLowerCase().replace(/^www\./, '');
  const trackedDomainsQ = useQuery({
    queryKey: ['tracked-domains', overview?.keyword || keyword],
    queryFn: () => api.trackedDomains(overview?.keyword || keyword),
    enabled: hasOverview,
    staleTime: 15_000,
    retry: false,
  });

  // Domains configured on lists that contain this keyword (plus an explicit ?target= domain).
  const trackedDomains: TrackedDomain[] = useMemo(() => {
    const map = new Map<string, TrackedDomain>();
    if (/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/i.test(targetParam)) map.set(targetParam, { domain: targetParam });
    for (const entry of trackedDomainsQ.data?.domains || []) {
      const existing = map.get(entry.domain);
      if (!existing || (!existing.listName && entry.listName)) map.set(entry.domain, entry);
    }
    return Array.from(map.values());
  }, [targetParam, trackedDomainsQ.data]);

  useEffect(() => {
    document.title = `${keyword} — Keyword research · Queryfern`;
    return () => {
      document.title = 'Queryfern — Keyword research';
    };
  }, [keyword]);

  useEffect(() => {
    if (!overview) return;
    addRecentSearch({
      keyword: overview.keyword,
      locationCode: overview.location.code,
      locationName: overview.location.name,
      languageCode: overview.language.code,
      languageName: overview.language.name,
    });
  }, [overview?.keyword, overview?.location.code, overview?.language.code]);

  const changeTab = (next: TabId) => {
    const nextParams = new URLSearchParams(searchParams);
    if (next === 'overview') nextParams.delete('tab');
    else nextParams.set('tab', next);
    setSearchParams(nextParams, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openKeyword = (nextKeyword: string) => {
    const next = new URLSearchParams();
    next.set('q', nextKeyword.toLowerCase());
    next.set('loc', String(overview?.location.code || locationCode));
    next.set('lang', overview?.language.code || languageCode);
    navigate(`/?${next.toString()}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const copyKeyword = async () => {
    const text = overview?.keyword || keyword;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast(t('Copied keyword to clipboard.'), 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast(t('Clipboard access is not available in this browser.'), 'error');
    }
  };

  const refreshOverview = () => {
    const ok = window.confirm(
      t('Refresh the keyword overview live from DataForSEO?\n\nThis bypasses the local cache and costs about $0.012 for this keyword.'),
    );
    if (!ok) return;
    overviewRefresh.refresh();
  };

  const locationName = overview?.location.name || t('this market');
  const languageName = overview?.language.name || languageCode.toUpperCase();

  /* ------------------------------ loading ------------------------------ */
  if (overviewQ.isLoading && !overview) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="skeleton h-4 w-44" />
            <h1 className="font-display mt-3 break-words text-[34px] font-semibold leading-[1.03] tracking-[-0.04em] text-ink sm:text-[42px]">{keyword}</h1>
            <div className="mt-2 flex items-center gap-2 text-[12.5px] text-muted">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line border-t-ink" />
              {t('Fetching live keyword data from DataForSEO…')}
            </div>
          </div>
        </div>
        <div className="mt-6 flex gap-1 overflow-hidden border-b border-line pb-0.5">
          {TABS.map((item) => (
            <div key={item.id} className={`flex items-center gap-2 px-3.5 py-3 text-[13px] font-semibold ${item.id === 'overview' ? 'text-ink' : 'text-muted-2'}`}>
              <item.icon size={15} />
              {t(item.label)}
            </div>
          ))}
        </div>
        <div className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="card flex min-h-[196px] flex-col p-5">
                <div className="skeleton h-3.5 w-28" />
                <div className="skeleton mt-5 h-10 w-32 rounded-xl" />
                <div className="skeleton mt-3 h-3 w-40" />
                <div className="skeleton mt-auto h-3 w-32" />
              </div>
            ))}
          </div>
          <div className="grid gap-5 xl:grid-cols-12">
            <div className="card p-5 sm:p-6 xl:col-span-8">
              <div className="skeleton h-5 w-48" />
              <div className="skeleton mt-2 h-3 w-64" />
              <div className="mt-5">
                <ChartSkeleton height={270} />
              </div>
            </div>
            <div className="card p-5 sm:p-6 xl:col-span-4">
              <div className="skeleton h-5 w-36" />
              <div className="mt-6 space-y-5">
                {[0, 1, 2, 3, 4].map((index) => (
                  <div key={index} className="flex items-center justify-between">
                    <div className="skeleton h-3.5 w-28" />
                    <div className="skeleton h-4 w-20" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------- error ------------------------------- */
  if (!overview) {
    const apiError = overviewQ.error instanceof ApiClientError ? overviewQ.error : null;
    const notFound = apiError?.code === 'KEYWORD_NOT_FOUND';
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="eyebrow">{t('Keyword research')}</div>
        <h1 className="font-display mt-2 break-words text-[34px] font-semibold leading-[1.03] tracking-[-0.04em] text-ink sm:text-[42px]">{keyword}</h1>
        <div className="mt-6">
          <ErrorPanel
            error={overviewQ.error}
            onRetry={() => overviewQ.refetch()}
            title={notFound ? t('No keyword data found') : t('Could not load this keyword')}
          />
        </div>
        {notFound ? (
          <div className="mt-6 rounded-2xl border border-line bg-surface px-5 py-4 text-[12.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">{t('What to try next:')}</span> {t('Check the spelling, use a shorter seed phrase, or change the market in the search bar. Very new or extremely rare queries may not exist in DataForSEO’s keyword database yet.')}
          </div>
        ) : null}
      </div>
    );
  }

  /* ------------------------------- matching ----------------------------- */
  const matchingControl: MatchingControl = {
    data: matchingQ.data,
    isLoading: matchingQ.isLoading,
    isFetching: matchingQ.isFetching,
    error: matchingQ.error,
    onRetry: () => matchingQ.refetch(),
    onRefresh: () => matchingRefresh.refresh(),
    match: matchingMatch,
    onMatchChange: (match) => setMatchingMatch(match),
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Keyword header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-2">
              <MapPin size={12} strokeWidth={2} className="text-ink-3" />
              {overview.location.name} · {overview.language.name}
            </span>
            <span>{t('Keyword overview')}</span>
            <span className="text-muted-2">·</span>
            <span>{t('Keyword data updated')} {formatDate(overview.row.lastUpdated)}</span>
            {overview.cached ? (
              <>
                <span className="text-muted-2">·</span>
                <span title={t('Served from local cache · {time}', { time: formatRelative(overview.cachedAt) })} className="inline-flex items-center gap-1 text-muted-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-good" /> {t('cached')} {formatRelative(overview.cachedAt)}
                </span>
              </>
            ) : null}
          </div>
          <div className="mt-2.5 flex items-start gap-2">
            <h1 className="font-display min-w-0 break-words text-[34px] font-semibold leading-[1.03] tracking-[-0.04em] text-ink sm:text-[42px]">{overview.keyword}</h1>
            <button
              type="button"
              onClick={copyKeyword}
              className="focus-ring mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-ink"
              title={t('Copy keyword')}
              aria-label={t('Copy keyword')}
            >
              {copied ? <Check size={15} className="text-good" /> : <Copy size={15} />}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setAddKeywords([overview.keyword])} className="btn btn-dark btn-sm">
            <FolderPlus size={14} /> {t('Add to list')}
          </button>
          <button type="button" onClick={refreshOverview} disabled={overviewQ.isFetching} className="btn btn-ghost btn-sm">
            <RefreshCw size={14} className={overviewQ.isFetching ? 'animate-spin' : ''} />
            {overviewQ.isFetching ? t('Refreshing…') : t('Refresh')}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="scroll-thin mt-5 flex items-center gap-0.5 overflow-x-auto border-b border-line" role="tablist" aria-label={t('Keyword reports')}>
        {TABS.map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={active}
              aria-controls={`tabpanel-${item.id}`}
              title={t(item.title)}
              onClick={() => changeTab(item.id)}
              className={`focus-ring relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-3 text-[13px] font-semibold transition ${
                active ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon size={15} strokeWidth={2} className={active ? 'text-ink' : 'text-muted-2'} />
              {t(item.label)}
              {active ? <span className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-t-full bg-ink" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      <div className="mt-5" role="tabpanel" id={`tabpanel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' ? (
          <OverviewTab
            overview={overview}
            matching={matchingQ.data}
            matchingLoading={matchingQ.isLoading}
            matchingError={matchingQ.error}
            matchingIsFetching={matchingQ.isFetching && Boolean(matchingQ.data)}
            onRetryMatching={() => matchingQ.refetch()}
            onOpenAllMatching={() => changeTab('matching')}
            onOpenKeyword={openKeyword}
            onAddKeyword={(kw) => setAddKeywords([kw])}
            serpFast={serpFastQ.data}
            serpFastLoading={serpFastQ.isLoading}
            fullSerp={fullSerpQ.data}
            fullSerpResolving={unlockRequested && fullSerpQ.isFetching && !fullSerpQ.data}
            fullSerpError={unlockRequested && fullSerpQ.isError && !fullSerpQ.data ? fullSerpQ.error : undefined}
            onUnlockLinks={() => setUnlockRequested(true)}
            onRetryFullSerp={() => fullSerpQ.refetch()}
            trafficPotential={trafficPotentialQ.data}
            trafficPotentialLoading={trafficPotentialQ.isLoading}
            trafficPotentialError={trafficPotentialQ.error}
            onRetryTrafficPotential={() => trafficPotentialQ.refetch()}
            onOpenSerpTab={() => changeTab('serp')}
            trackedDomains={trackedDomains}
          />
        ) : null}

        {tab === 'matching' ? (
          <IdeasView
            type="matching"
            keyword={overview.keyword}
            locationCode={overview.location.code}
            languageCode={overview.language.code}
            locationName={locationName}
            onOpenKeyword={openKeyword}
            onAddKeywords={(keywords) => setAddKeywords(keywords)}
            controlledMatching={matchingControl}
          />
        ) : null}

        {tab === 'related' || tab === 'suggestions' ? (
          <IdeasView
            key={`${tab}-${overview.keyword}-${overview.location.code}-${overview.language.code}`}
            type={tab as IdeaType}
            keyword={overview.keyword}
            locationCode={overview.location.code}
            languageCode={overview.language.code}
            locationName={locationName}
            onOpenKeyword={openKeyword}
            onAddKeywords={(keywords) => setAddKeywords(keywords)}
          />
        ) : null}

        {tab === 'serp' ? (
          <SerpOverviewTab
            keyword={overview.keyword}
            locationCode={overview.location.code}
            languageCode={overview.language.code}
            locationName={locationName}
            languageName={languageName}
            volume={overview.row.volume}
            cpc={overview.row.cpc}
            fullSerp={fullSerpQ.data}
            fullLoading={fullSerpQ.isLoading}
            fullFetching={fullSerpQ.isFetching}
            fullError={fullSerpQ.error}
            onRefreshFull={() => serpFullRefresh.refresh()}
            onRetryFull={() => fullSerpQ.refetch()}
            trackedDomains={trackedDomains}
          />
        ) : null}
      </div>

      <AddToListModal open={Boolean(addKeywords)} keywords={addKeywords || []} onClose={() => setAddKeywords(null)} />
    </div>
  );
}
