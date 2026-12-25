import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Copy, Download, FolderPlus, RefreshCw, X } from 'lucide-react';
import type { BulkOverviewResponse, KeywordRow } from '../../shared/types';
import { api } from '../lib/api';
import { useRefreshControl } from '../lib/hooks';
import {
  collectFeatureOptions,
  DEFAULT_KEYWORD_FILTERS,
  FilterBar,
  useFilteredRows,
  type KeywordFiltersState,
} from '../components/KeywordFilters';
import { KeywordTable, type KeywordSortState } from '../components/KeywordTable';
import { CostChip } from '../components/Panel';
import { ErrorPanel, TableSkeleton } from '../components/StateBlocks';
import { AddToListModal } from '../components/AddToListModal';
import { useToast } from '../components/Toast';
import { exportKeywordsCsv, summarizeCsv } from '../lib/exportRows';
import { copyKeywordsTable } from '../lib/clipboard';
import { formatCompact, formatCost, formatCurrency, formatNumber, kdInfo } from '../lib/format';

interface BulkExplorePageProps {
  keywords: string[];
  locationCode: number;
  languageCode: string;
}

export function BulkExplorePage({ keywords, locationCode, languageCode }: BulkExplorePageProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const refreshCtl = useRefreshControl();
  const keywordsKey = keywords.join('\n');
  const [filters, setFilters] = useState<KeywordFiltersState>(DEFAULT_KEYWORD_FILTERS);
  const [sort, setSort] = useState<KeywordSortState>({ key: 'volume', dir: 'desc' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addKeywords, setAddKeywords] = useState<string[] | null>(null);

  useEffect(() => {
    setFilters(DEFAULT_KEYWORD_FILTERS);
    setSort({ key: 'volume', dir: 'desc' });
    setSelected(new Set());
  }, [keywordsKey, locationCode, languageCode]);

  const query = useQuery({
    queryKey: ['bulk-overview', keywordsKey, locationCode, languageCode, refreshCtl.nonce],
    queryFn: async () => {
      const force = refreshCtl.consumeForce();
      return api.bulkOverview({ keywords, location: locationCode, language: languageCode, refresh: force });
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const data: BulkOverviewResponse | undefined = query.data;
  const rows: KeywordRow[] = data?.rows || [];
  const filtered = useFilteredRows(rows, filters);
  const featureOptions = useMemo(() => collectFeatureOptions(rows), [rows]);
  const selectedVisible = useMemo(() => filtered.filter((row) => selected.has(row.keyword)), [filtered, selected]);
  const summary = useMemo(() => summarizeCsv(rows), [rows]);

  const cheapest = useMemo(() => {
    const withKd = rows.filter((row) => row.kd !== null);
    if (!withKd.length) return null;
    return [...withKd].sort((a, b) => (a.kd ?? 100) - (b.kd ?? 100) || (b.volume ?? 0) - (a.volume ?? 0))[0];
  }, [rows]);

  const locationName = data?.location.name || 'your market';
  const languageName = data?.language.name || languageCode.toUpperCase();

  const toggleSelect = (kw: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(kw)) next.delete(kw);
      else next.add(kw);
      return next;
    });
  };

  const togglePage = (pageRows: KeywordRow[], select: boolean) => {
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
    exportKeywordsCsv(exportRows, `bulk-overview-${locationCode}-${keywords.length}kw`);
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
    const maxCost = keywords.length * 0.01212;
    const ok = window.confirm(
      `Refresh all ${keywords.length} keyword overviews live from DataForSEO?\n\nCached keywords are free; uncached keywords cost about $0.012 each (up to ${formatCost(maxCost)} for this batch).`,
    );
    if (!ok) return;
    refreshCtl.refresh();
  };

  const openKeyword = (row: KeywordRow) => {
    const next = new URLSearchParams({
      q: row.keyword,
      loc: String(data?.location.code || locationCode),
      lang: data?.language.code || languageCode,
    });
    navigate(`/?${next.toString()}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const emptyState =
    rows.length === 0 ? (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
        <h3 className="font-display text-[18px] font-semibold text-ink">No keyword data returned</h3>
        <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted">
          DataForSEO did not return overview metrics for these keywords. Check the spelling or try a different market.
        </p>
      </div>
    ) : (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
        <h3 className="font-display text-[18px] font-semibold text-ink">No keywords match these filters</h3>
        <p className="mt-1.5 text-[12.5px] text-muted">Reset the filters to see all {formatNumber(rows.length)} keywords.</p>
        <button type="button" onClick={() => setFilters(DEFAULT_KEYWORD_FILTERS)} className="btn btn-dark btn-sm mt-4">
          Clear all filters
        </button>
      </div>
    );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="eyebrow">Bulk overview</div>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.04em] text-ink sm:text-[40px]">
              {data ? rows.length : keywords.length} keyword{(data ? rows.length : keywords.length) === 1 ? '' : 's'} at a glance
            </h1>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-muted">
              {locationName} · {languageName}
            </span>
          </div>
          <p className="mt-2 max-w-[720px] text-[13px] leading-relaxed text-muted">
            Sort, filter, and compare the same core metrics as a single keyword overview. Overviews are fetched together in one DataForSEO Labs request.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {data ? (
            <CostChip cached={data.liveCount === 0} cost={data.cost} cachedAtLabel={data.liveCount === 0 ? 'from local cache' : undefined} loading={query.isFetching && Boolean(data)} />
          ) : null}
          <button type="button" onClick={handleRefresh} disabled={query.isFetching} className="btn btn-ghost btn-sm">
            <RefreshCw size={14} className={query.isFetching && data ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button type="button" onClick={handleExport} disabled={!filtered.length} className="btn btn-dark btn-sm">
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {query.isLoading && !data ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-[12.5px] text-muted">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" />
            Fetching overview metrics for {keywords.length} keyword{keywords.length === 1 ? '' : 's'} from DataForSEO…
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="card flex min-h-[136px] flex-col p-5">
                <div className="skeleton h-3.5 w-24" />
                <div className="skeleton mt-4 h-9 w-28 rounded-xl" />
                <div className="skeleton mt-auto h-3 w-32" />
              </div>
            ))}
          </div>
          <TableSkeleton rows={10} />
        </div>
      ) : query.isError && !data ? (
        <div className="mt-6">
          <ErrorPanel error={query.error} onRetry={() => query.refetch()} title="Could not load the bulk overview" />
        </div>
      ) : data ? (
        <div className="mt-6 space-y-5">
          {data.missing.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber/35 bg-amber/10 px-4 py-3 text-[12.5px] leading-relaxed text-warn-text">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                <span className="font-semibold">No data returned for {data.missing.length} keyword{data.missing.length === 1 ? '' : 's'}:</span>{' '}
                {data.missing.slice(0, 8).map((keyword) => `“${keyword}”`).join(', ')}
                {data.missing.length > 8 ? ` and ${data.missing.length - 8} more` : ''}. Check spelling or try another market.
              </span>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card flex min-h-[136px] flex-col p-5">
              <div className="text-[12px] font-medium text-muted">Combined monthly volume</div>
              <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tnum" title={formatNumber(summary.totalVolume)}>
                {formatCompact(summary.totalVolume)}
              </div>
              <div className="mt-auto pt-3 text-[11.5px] text-muted">Sum across {rows.length} keyword{rows.length === 1 ? '' : 's'} in {data.location.name}</div>
            </div>
            <div className="card flex min-h-[136px] flex-col p-5">
              <div className="text-[12px] font-medium text-muted">Median keyword difficulty</div>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tnum">{summary.medianKd === null ? '—' : Math.round(summary.medianKd)}</span>
                {summary.medianKd !== null ? (
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: kdInfo(summary.medianKd).color, background: kdInfo(summary.medianKd).soft }}>
                    {kdInfo(summary.medianKd).label}
                  </span>
                ) : null}
              </div>
              <div className="mt-auto pt-3 text-[11.5px] text-muted">Half of the keywords are easier, half are harder</div>
            </div>
            <div className="card flex min-h-[136px] flex-col p-5">
              <div className="text-[12px] font-medium text-muted">Average CPC</div>
              <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink tnum">
                {summary.avgCpc === null ? '—' : formatCurrency(summary.avgCpc, { cents: true })}
              </div>
              <div className="mt-auto pt-3 text-[11.5px] text-muted">Mean paid cost per click across keywords with CPC data</div>
            </div>
            <div className="card flex min-h-[136px] flex-col p-5">
              <div className="text-[12px] font-medium text-muted">Easiest keyword in this set</div>
              {cheapest ? (
                <>
                  <button
                    type="button"
                    onClick={() => openKeyword(cheapest)}
                    className="focus-ring mt-3 line-clamp-1 rounded text-left font-display text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink decoration-line-strong underline-offset-4 hover:underline"
                    title={cheapest.keyword}
                  >
                    {cheapest.keyword}
                  </button>
                  <div className="mt-auto flex items-center gap-2 pt-3 text-[11.5px] text-muted">
                    <span className="rounded-md px-1.5 py-0.5 font-semibold tnum" style={{ color: kdInfo(cheapest.kd).color, background: kdInfo(cheapest.kd).soft }}>
                      KD {cheapest.kd}
                    </span>
                    <span>{formatCompact(cheapest.volume)} searches / mo</span>
                  </div>
                </>
              ) : (
                <div className="mt-3 text-[14px] text-muted-2">No KD data</div>
              )}
            </div>
          </div>

          <FilterBar
            filters={filters}
            onChange={(patch) => setFilters((current) => ({ ...current, ...patch }))}
            onReset={() => setFilters(DEFAULT_KEYWORD_FILTERS)}
            featureOptions={featureOptions}
            resultCount={filtered.length}
            totalCount={rows.length}
            labels={{ search: 'Search keywords', volume: 'Min volume', kd: 'Max KD' }}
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
                <button type="button" onClick={() => setAddKeywords(selectedVisible.map((row) => row.keyword))} className="btn btn-primary btn-xs">
                  <FolderPlus size={13} /> Add to list
                </button>
              </div>
            </div>
          ) : null}

          <KeywordTable
            rows={filtered}
            selected={selected}
            onToggleSelect={toggleSelect}
            onTogglePage={togglePage}
            onOpen={openKeyword}
            onAdd={(row) => setAddKeywords([row.keyword])}
            sort={sort}
            onSortChange={setSort}
            emptyState={emptyState}
            showCachedDot
            rowNoun="keywords"
          />

          <p className="px-1 text-[11px] leading-relaxed text-muted-2">
            {data.liveCount > 0
              ? `${data.liveCount} keyword${data.liveCount === 1 ? '' : 's'} fetched live${data.cachedCount ? `, ${data.cachedCount} served from cache` : ''}. `
              : `All ${data.cachedCount} keyword${data.cachedCount === 1 ? '' : 's'} served from local cache. `}
            Volume is the 12-month average monthly search volume; KD is DataForSEO Keyword Difficulty (0–100). Traffic potential is shown when you open an individual keyword.
          </p>
        </div>
      ) : null}

      <AddToListModal open={Boolean(addKeywords)} keywords={addKeywords || []} onClose={() => setAddKeywords(null)} />
    </div>
  );
}
