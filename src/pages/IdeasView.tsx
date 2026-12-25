import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Copy,
  Download,
  FolderPlus,
  Lightbulb,
  ListFilter,
  Network,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { IdeaType, IdeasResponse } from '../../shared/types';
import { api } from '../lib/api';
import { useRefreshControl } from '../lib/hooks';
import {
  collectFeatureOptions,
  countActiveFilters,
  DEFAULT_KEYWORD_FILTERS,
  FilterBar,
  useFilteredRows,
  type KeywordFiltersState,
} from '../components/KeywordFilters';
import { KeywordTable, type KeywordSortState } from '../components/KeywordTable';
import { CostChip, Hint } from '../components/Panel';
import { ErrorPanel, TableSkeleton } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { exportKeywordsCsv } from '../lib/exportRows';
import { copyKeywordsTable } from '../lib/clipboard';
import { formatNumber, formatRelative } from '../lib/format';

export interface MatchingControl {
  data?: IdeasResponse;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  onRetry: () => void;
  onRefresh: () => void;
  match: 'terms' | 'phrase';
  onMatchChange: (match: 'terms' | 'phrase') => void;
}

interface IdeasViewProps {
  type: IdeaType;
  keyword: string;
  locationCode: number;
  languageCode: string;
  locationName: string;
  onOpenKeyword: (keyword: string) => void;
  onAddKeywords: (keywords: string[]) => void;
  controlledMatching?: MatchingControl;
}

const REPORT_COPY: Record<IdeaType, { title: string; description: string; icon: typeof ListFilter }> = {
  matching: {
    title: 'Matching terms',
    description: 'Keywords that contain your seed words. Terms match accepts the words in any order; Phrase match requires the exact phrase.',
    icon: ListFilter,
  },
  related: {
    title: 'Related terms',
    description: 'Queries from Google’s “Related searches” graph for your seed. Depth 2 walks one hop beyond the direct related searches.',
    icon: Network,
  },
  suggestions: {
    title: 'Search suggestions',
    description: 'Google Ads keyword suggestions — queries related to your seed that advertisers also target — enriched with DataForSEO Keyword Difficulty and search intent. Not Google autocomplete.',
    icon: Lightbulb,
  },
};

const DEPTH_OPTIONS = [
  { value: 1, label: 'Focused', hint: 'Direct related searches only — the smallest, tightest set.' },
  { value: 2, label: 'Broad', hint: 'Adds one more hop into the related-search graph — recommended.' },
  { value: 3, label: 'Deep', hint: 'Explores further into the graph. Still capped to keep API cost predictable.' },
];

export function IdeasView({
  type,
  keyword,
  locationCode,
  languageCode,
  locationName,
  onOpenKeyword,
  onAddKeywords,
  controlledMatching,
}: IdeasViewProps) {
  const isMatching = type === 'matching';
  const copy = REPORT_COPY[type];
  const ReportIcon = copy.icon;
  const { toast } = useToast();
  const [relatedDepth, setRelatedDepth] = useState(2);
  const refreshCtl = useRefreshControl();

  const reportQuery = useQuery({
    queryKey: ['ideas', type, keyword, locationCode, languageCode, type === 'related' ? relatedDepth : 0, refreshCtl.nonce],
    queryFn: async () => {
      const force = refreshCtl.consumeForce();
      return api.ideas({
        type,
        keyword,
        location: locationCode,
        language: languageCode,
        depth: type === 'related' ? relatedDepth : undefined,
        refresh: force,
      });
    },
    enabled: !isMatching,
    placeholderData: (previousData, previousQuery) => {
      const key = previousQuery?.queryKey as unknown[] | undefined;
      if (key && key[1] === type && key[2] === keyword && key[3] === locationCode && key[4] === languageCode) return previousData;
      return undefined;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const data = isMatching ? controlledMatching?.data : reportQuery.data;
  const error = isMatching ? controlledMatching?.error : reportQuery.error;
  const isLoading = isMatching ? Boolean(controlledMatching?.isLoading && !data) : reportQuery.isLoading && !data;
  const isFetching = isMatching ? Boolean(controlledMatching?.isFetching) : reportQuery.isFetching;
  const isError = Boolean(error) && !data;
  const matchingMatch = controlledMatching?.match || 'terms';

  const [filters, setFilters] = useState<KeywordFiltersState>(DEFAULT_KEYWORD_FILTERS);
  const [sort, setSort] = useState<KeywordSortState>({ key: 'volume', dir: 'desc' });
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    setFilters(DEFAULT_KEYWORD_FILTERS);
    setSort({ key: 'volume', dir: 'desc' });
    setSelected(new Set());
    setRelatedDepth(2);
  }, [keyword, locationCode, languageCode, type]);

  const rows = data?.items || [];
  const filtered = useFilteredRows(rows, filters);
  const featureOptions = useMemo(() => collectFeatureOptions(rows), [rows]);
  const activeFilters = countActiveFilters(filters);

  const selectedVisible = useMemo(() => filtered.filter((row) => selected.has(row.keyword)), [filtered, selected]);

  const toggleSelect = (kw: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(kw)) next.delete(kw);
      else next.add(kw);
      return next;
    });
  };

  const togglePage = (pageRows: typeof filtered, select: boolean) => {
    setSelected((current) => {
      const next = new Set(current);
      for (const row of pageRows) {
        if (select) next.add(row.keyword);
        else next.delete(row.keyword);
      }
      return next;
    });
  };

  const handleExport = () => {
    const exportRows = selectedVisible.length ? selectedVisible : filtered;
    if (!exportRows.length) return;
    exportKeywordsCsv(exportRows, `${type}-${keyword}-${locationCode}`);
    toast(`Exported ${exportRows.length} keyword${exportRows.length === 1 ? '' : 's'} to CSV.`, 'success');
  };

  const handleCopyTable = async () => {
    const copyRows = selectedVisible.length ? selectedVisible : filtered;
    if (!copyRows.length) return;
    try {
      const count = await copyKeywordsTable(copyRows);
      toast(`Copied ${count} keyword${count === 1 ? '' : 's'} with search volume to clipboard.`, 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not copy keywords to clipboard.', 'error');
    }
  };

  const handleRefresh = () => {
    const estimate = isMatching ? '$0.02–$0.08' : type === 'related' ? '$0.02–$0.04' : '$0.12–$0.20';
    const ok = window.confirm(
      `Refresh “${copy.title}” live from DataForSEO?\n\nThis bypasses the local cache and may charge your API account (roughly ${estimate}, depending on how many ideas are returned).`,
    );
    if (!ok) return;
    if (isMatching) controlledMatching?.onRefresh();
    else refreshCtl.refresh();
  };

  const onRetry = () => {
    if (isMatching) controlledMatching?.onRetry();
    else reportQuery.refetch();
  };

  const emptyState = rows.length === 0 ? (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-surface-2 text-muted">
        <Sparkles size={19} />
      </span>
      <h3 className="mt-3 font-display text-[18px] font-semibold text-ink">No ideas returned for this seed</h3>
      <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted">
        DataForSEO has no {copy.title.toLowerCase()} for “{keyword}” in {locationName}. Try a broader seed, a different match mode or depth, or another market.
      </p>
    </div>
  ) : (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-surface-2 text-muted">
        <ListFilter size={19} />
      </span>
      <h3 className="mt-3 font-display text-[18px] font-semibold text-ink">No keywords match these filters</h3>
      <p className="mt-1.5 text-[12.5px] text-muted">Relax a filter or reset them to see all {formatNumber(rows.length)} loaded ideas.</p>
      <button type="button" onClick={() => setFilters(DEFAULT_KEYWORD_FILTERS)} className="btn btn-dark btn-sm mt-4">
        Clear all filters
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="mt-0.5 hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink shadow-sm sm:grid">
            <ReportIcon size={18} strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[25px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">{copy.title}</h2>
              {data ? (
                <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  {formatNumber(data.itemsCount)} loaded of {formatNumber(data.totalAvailable)} available
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 max-w-[760px] text-[12.5px] leading-relaxed text-muted">{copy.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CostChip cached={data?.cached} cost={data?.cost} cachedAtLabel={data?.cached ? formatRelative(data.cachedAt) : undefined} loading={isFetching && !isLoading} />
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isFetching || isLoading}
            className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-muted transition hover:border-ink/30 hover:text-ink disabled:opacity-45"
            title="Refresh live from DataForSEO (bypasses cache)"
            aria-label="Refresh live from DataForSEO"
          >
            <RefreshCw size={14} className={isFetching && data ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Report-specific controls */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        {isMatching ? (
          <>
            <div className="inline-flex rounded-full border border-line bg-surface p-1" role="group" aria-label="Match mode">
              {(
                [
                  { value: 'terms', label: 'Terms match' },
                  { value: 'phrase', label: 'Phrase match' },
                ] as const
              ).map((option) => {
                const active = matchingMatch === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (!active) controlledMatching?.onMatchChange(option.value);
                    }}
                    className={`focus-ring rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                      active ? 'bg-contrast text-contrast-text shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <span className="text-[12px] text-muted">
              {matchingMatch === 'terms'
                ? 'All seed words, any order.'
                : 'Exact phrase, in the order written.'}
            </span>
          </>
        ) : null}

        {type === 'related' ? (
          <>
            <span className="text-[12px] font-medium text-muted">Depth</span>
            <div className="inline-flex rounded-full border border-line bg-surface p-1" role="group" aria-label="Related keywords depth">
              {DEPTH_OPTIONS.map((option) => {
                const active = relatedDepth === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    title={option.hint}
                    onClick={() => {
                      if (!active) setRelatedDepth(option.value);
                    }}
                    className={`focus-ring rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                      active ? 'bg-contrast text-contrast-text shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                    <span className={`ml-1.5 font-mono text-[10px] font-medium ${active ? 'text-lime' : 'text-muted-2'}`}>{option.value}</span>
                  </button>
                );
              })}
            </div>
            <span className="hidden text-[12px] text-muted md:inline">{DEPTH_OPTIONS.find((option) => option.value === relatedDepth)?.hint}</span>
          </>
        ) : null}

        {type === 'suggestions' ? (
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-2 text-[12px] text-muted">
            <Sparkles size={13} className="text-ink-3" />
            Google Ads suggestions + DataForSEO KD &amp; intent
            <Hint text="Top 100 Google Ads keyword suggestions for your seed, enriched with DataForSEO's Bulk Keyword Difficulty and Search Intent endpoints. Use Matching terms for phrases containing your seed, or Related terms for Google's 'searches related to' graph." />
          </div>
        ) : null}

        {data?.sourceLabel ? (
          <span className="ml-auto hidden items-center gap-1.5 font-mono text-[10px] text-muted-2 xl:inline-flex">
            <span className="h-1 w-1 rounded-full bg-muted-2" /> {data.sourceLabel}
          </span>
        ) : null}
      </div>

      {isLoading ? (
        <TableSkeleton rows={10} />
      ) : isError ? (
        <ErrorPanel
          error={error}
          onRetry={onRetry}
          title={`Could not load ${copy.title.toLowerCase()}`}
        />
      ) : data ? (
        <>
          <FilterBar
            filters={filters}
            onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
            onReset={() => setFilters(DEFAULT_KEYWORD_FILTERS)}
            featureOptions={featureOptions}
            resultCount={filtered.length}
            totalCount={rows.length}
          />

          {selectedVisible.length > 0 ? (
            <div className="animate-fade-in flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-contrast px-4 py-2.5 text-contrast-text">
              <div className="flex items-center gap-2 text-[12.5px] font-medium">
                <span className="grid h-5 min-w-5 place-items-center rounded-full bg-lime px-1.5 font-mono text-[10px] font-semibold text-on-accent">{selectedVisible.length}</span>
                selected
                <button type="button" onClick={() => setSelected(new Set())} className="focus-ring ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-white/55 transition hover:bg-white/10 hover:text-white">
                  <X size={12} /> Clear
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleExport} className="btn btn-xs border border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.14]">
                  <Download size={13} /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleCopyTable}
                  className="btn btn-xs border border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.14]"
                  title="Copy Keyword, Search volume, KD, CPC, and Intent as a table for Sheets, Excel, or Docs"
                >
                  <Copy size={13} /> Copy as table
                </button>
                <button type="button" onClick={() => onAddKeywords(selectedVisible.map((row) => row.keyword))} className="btn btn-primary btn-xs">
                  <FolderPlus size={13} /> Add to list
                </button>
              </div>
            </div>
          ) : null}

          {isFetching && data ? (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-[11.5px] text-muted">
              <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-sky" />
              Fetching fresh ideas from DataForSEO…
            </div>
          ) : null}

          <KeywordTable
            rows={filtered}
            selected={selected}
            onToggleSelect={toggleSelect}
            onTogglePage={togglePage}
            onOpen={(row) => onOpenKeyword(row.keyword)}
            onAdd={(row) => onAddKeywords([row.keyword])}
            sort={sort}
            onSortChange={setSort}
            emptyState={emptyState}
            hideFeatures={type === 'suggestions'}
            rowNoun="keywords"
          />

          <p className="px-1 text-[11px] leading-relaxed text-muted-2">
            {activeFilters > 0 ? `${activeFilters} filter${activeFilters === 1 ? '' : 's'} active · ` : ''}
            Volume is the 12-month average monthly search volume in {locationName}. KD is DataForSEO Keyword Difficulty (0–100). Figures are estimates.
          </p>
        </>
      ) : null}
    </div>
  );
}
