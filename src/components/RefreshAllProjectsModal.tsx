import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Folder,
  Globe2,
  ListChecks,
  RefreshCw,
  Target,
} from 'lucide-react';
import type { LocationOption, ProjectsRefreshResult } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { useLocations } from '../lib/hooks';
import { getMarketPrefs, saveMarketPrefs } from '../lib/recent';
import { formatCost, formatNumber, formatRelative } from '../lib/format';
import { AnimatedNumber } from './AnimatedNumber';
import { Modal } from './Modal';
import { LocationSelect } from './LocationSelect';
import { Favicon } from './Favicon';

interface RefreshAllProjectsModalProps {
  open: boolean;
  onClose: () => void;
  /** When provided, only these keyword lists are estimated and refreshed. */
  listIds?: string[];
}

const FALLBACK_US: LocationOption = {
  code: 2840,
  name: 'United States',
  iso: 'US',
  languages: [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
  ],
};

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError || error instanceof Error) return error.message;
  return fallback;
}

export function RefreshAllProjectsModal({ open, onClose, listIds }: RefreshAllProjectsModalProps) {
  const queryClient = useQueryClient();
  const locationsQuery = useLocations();
  const locations = locationsQuery.data?.locations || [FALLBACK_US];
  const selectionKey = useMemo(
    () => (listIds?.length ? Array.from(new Set(listIds)).sort().join(',') : ''),
    [listIds],
  );
  const selection = useMemo(() => (selectionKey ? selectionKey.split(',') : undefined), [selectionKey]);
  const isSelected = Boolean(selectionKey);

  const [market, setMarket] = useState(() => getMarketPrefs());
  const [result, setResult] = useState<ProjectsRefreshResult | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const activeLocation =
    locations.find((location) => location.code === market.locationCode) || locations[0] || FALLBACK_US;
  const activeLanguage = activeLocation.languages.some((language) => language.code === market.languageCode)
    ? market.languageCode
    : activeLocation.languages.find((language) => language.code === 'en')?.code || activeLocation.languages[0]?.code || 'en';

  const estimateQ = useQuery({
    queryKey: ['projects-refresh-estimate', activeLocation.code, activeLanguage, selectionKey],
    queryFn: () => api.projectsRefreshEstimate({ location: activeLocation.code, language: activeLanguage, listIds: selection }),
    enabled: open && locationsQuery.isSuccess && (!isSelected || Boolean(selectionKey)),
    staleTime: 0,
    retry: false,
  });
  const estimate = estimateQ.data;

  const mutation = useMutation({
    mutationFn: () => api.refreshAllProjects({ location: activeLocation.code, language: activeLanguage, listIds: selection }),
    onSuccess: (data) => {
      saveMarketPrefs({ locationCode: activeLocation.code, languageCode: activeLanguage });
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['list'] });
      queryClient.invalidateQueries({ queryKey: ['list-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['list-positions'] });
      queryClient.invalidateQueries({ queryKey: ['bulk-overview'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      queryClient.invalidateQueries({ queryKey: ['projects-refresh-estimate'] });
    },
  });

  useEffect(() => {
    if (!open) return;
    const prefs = getMarketPrefs();
    setMarket({ locationCode: prefs.locationCode, languageCode: prefs.languageCode });
    setResult(null);
    setElapsed(0);
    mutation.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectionKey]);

  useEffect(() => {
    if (!mutation.isPending) {
      setElapsed(0);
      return;
    }
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [mutation.isPending]);

  const activeCount = estimate?.totals.activeLists ?? 0;
  const uniqueCount = estimate?.totals.uniqueKeywords ?? 0;
  const canRun = Boolean(estimate) && uniqueCount > 0 && !estimateQ.isLoading && !mutation.isPending;
  const elapsedLabel = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;

  const trackedListCount = useMemo(
    () => estimate?.lists.filter((list) => list.checksPositions).length ?? 0,
    [estimate],
  );

  const handleClose = () => {
    if (mutation.isPending) return;
    onClose();
  };

  const changeMarket = (locationCode: number, languageCode: string) => {
    setMarket({ locationCode, languageCode });
    setResult(null);
    mutation.reset();
  };

  const title = result
    ? 'Refresh complete'
    : mutation.isPending
      ? isSelected
        ? 'Refreshing selected projects…'
        : 'Refreshing all projects…'
      : isSelected
        ? 'Refresh selected projects'
        : 'Refresh all projects';
  const description = result
    ? 'Fresh keyword metrics and domain positions are now stored in the local cache.'
    : mutation.isPending
      ? isSelected
        ? 'Fetching fresh DataForSEO results for the selected keywords. Keep this dialog open.'
        : 'Fetching fresh DataForSEO results for every saved keyword. Keep this dialog open.'
      : isSelected
        ? 'Fetch new keyword metrics for every keyword in the selected projects (keyword lists) and re-check your domain positions where a tracked domain is set.'
        : 'Fetch new keyword metrics for every keyword in all projects (keyword lists) and re-check your domain positions where a tracked domain is set.';

  const footer = result ? (
    <button type="button" className="btn btn-primary" onClick={handleClose}>
      Done
    </button>
  ) : mutation.isPending ? (
    <button type="button" className="btn btn-primary" disabled>
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" aria-hidden="true" />
      Refreshing… {elapsedLabel}
    </button>
  ) : (
    <>
      <button type="button" className="btn btn-ghost" onClick={handleClose}>
        Cancel
      </button>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!canRun}
        onClick={() => {
          mutation.reset();
          mutation.mutate();
        }}
      >
        <RefreshCw size={15} />
        {estimate
          ? `Refresh ${uniqueCount} keyword${uniqueCount === 1 ? '' : 's'}${trackedListCount ? ` + ${trackedListCount} position check${trackedListCount === 1 ? '' : 's'}` : ''} · ~${formatCost(estimate.estimate.totalCost)}`
          : isSelected
            ? 'Refresh selected projects'
            : 'Refresh all projects'}
      </button>
    </>
  );

  return (
    <Modal open={open} onClose={handleClose} title={title} description={description} size="lg" breadcrumb="Keyword lists" footer={footer}>
      {/* ----------------------------- pending ----------------------------- */}
      {mutation.isPending ? (
        <div>
          <div className="rounded-2xl bg-contrast px-5 py-6 text-contrast-text">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lime text-on-accent">
                  <RefreshCw size={19} className="animate-spin" />
                </span>
                <div>
                  <div className="font-display text-[20px] font-semibold tracking-[-0.02em] text-contrast-text">
                    Refreshing {activeCount} project{activeCount === 1 ? '' : 's'}
                  </div>
                  <div className="mt-0.5 text-[12px] text-white/55">
                    {uniqueCount} unique keyword{uniqueCount === 1 ? '' : 's'}
                    {trackedListCount ? ` · ${trackedListCount} domain position check${trackedListCount === 1 ? '' : 's'}` : ''}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 font-mono text-[12px] font-semibold text-lime tnum">
                <Clock3 size={12} /> {elapsedLabel}
              </span>
            </div>
            <div className="mt-5 space-y-2.5 text-[12px] text-white/60">
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5">
                <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-lime" />
                Refreshing keyword overviews in batches of up to 100 unique keywords
              </div>
              {estimate?.lists.filter((list) => list.checksPositions).map((list) => (
                <div key={list.listId} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5">
                  <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-sky" />
                  Re-checking organic positions for <span className="font-medium text-contrast-text">{list.targetDomain}</span> · {list.listName}
                </div>
              ))}
            </div>
          </div>
          <p className="mt-3 text-center text-[11.5px] leading-relaxed text-muted">
            DataForSEO requests are sequential and can take a few seconds each. Cached data is bypassed for every item in this run.
          </p>
        </div>
      ) : result ? (
        /* ----------------------------- result ------------------------------ */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-good/25 bg-good/10 px-4 py-4 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 animate-icon-pop place-items-center rounded-2xl bg-good/15 text-good">
                <CheckCircle2 size={20} />
              </span>
              <div>
                <div className="font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink">
                  Refreshed {result.totals.activeLists} project{result.totals.activeLists === 1 ? '' : 's'}
                </div>
                <div className="mt-0.5 text-[12px] text-muted">
                  {formatNumber(result.totals.overviewFetched)} keyword{result.totals.overviewFetched === 1 ? '' : 's'} fetched ·{' '}
                  {result.totals.positionsChecked} of {result.totals.positionChecks} position check{result.totals.positionChecks === 1 ? '' : 's'} completed
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted">Actual API cost</div>
              <AnimatedNumber
                value={result.cost.total}
                format={formatCost}
                duration={620}
                className="mt-0.5 block font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted"><ListChecks size={13} /> Keyword overviews</div>
              <AnimatedNumber
                value={result.totals.overviewFetched}
                format={formatNumber}
                duration={620}
                className="mt-2 block font-display text-[24px] font-semibold leading-none text-ink tnum"
              />
              <div className="mt-1.5 text-[11px] text-muted">Cost {formatCost(result.cost.overview)}</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted"><Target size={13} /> Domain positions</div>
              <AnimatedNumber
                value={result.totals.positionsFound}
                format={formatNumber}
                duration={620}
                className="mt-2 block font-display text-[24px] font-semibold leading-none text-ink tnum"
              />
              <div className="mt-1.5 text-[11px] text-muted">Top-100 matches · cost {formatCost(result.cost.positions)}</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11.5px] font-medium text-muted">Market</div>
              <div className="mt-2 text-[15px] font-semibold leading-tight text-ink">{result.location.name}</div>
              <div className="mt-1 text-[11px] text-muted">{result.language.name} · refreshed {formatRelative(result.refreshedAt)}</div>
            </div>
          </div>

          {result.totals.overviewMissing.length > 0 ? (
            <div className="rounded-2xl border border-amber/35 bg-amber/10 px-4 py-3 text-[12px] leading-relaxed text-warn-text">
              <span className="font-semibold">No keyword data returned for {result.totals.overviewMissing.length}:</span>{' '}
              {result.totals.overviewMissing.slice(0, 8).map((keyword) => `“${keyword}”`).join(', ')}
              {result.totals.overviewMissing.length > 8 ? ` and ${result.totals.overviewMissing.length - 8} more` : ''}.
            </div>
          ) : null}

          {result.failures.length > 0 ? (
            <div className="rounded-2xl border border-danger-border bg-danger-bg px-4 py-3.5 text-[12px] leading-relaxed text-danger-text">
              <div className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={14} className="text-bad" /> Some steps failed</div>
              <ul className="mt-2 space-y-1">
                {result.failures.map((failure, index) => (
                  <li key={index}><span className="font-semibold">{failure.scope}:</span> {failure.message}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="overflow-hidden rounded-2xl border border-line">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-line bg-surface-2/70 px-4 py-2.5 text-[11px] font-semibold text-muted">
              <span>Project</span>
              <span>Result</span>
            </div>
            <div className="divide-y divide-line/80">
              {result.lists.map((list) => (
                <div key={list.listId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {list.targetDomain ? <Favicon domain={list.targetDomain} size={26} className="rounded-lg" /> : (
                      <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg bg-surface-2 text-muted"><Folder size={13} /></span>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-ink">{list.listName}</div>
                      <div className="text-[10.5px] text-muted">
                        {list.keywordCount} keyword{list.keywordCount === 1 ? '' : 's'}
                        {list.targetDomain ? ` · ${list.targetDomain}` : ' · no tracked domain'}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11.5px]">
                    {list.error ? (
                      <span className="font-medium text-bad">Positions failed</span>
                    ) : list.targetDomain ? (
                      <span className="text-muted">
                        <span className="font-semibold text-ink">{list.foundCount ?? 0}</span> of {list.totalCount ?? list.keywordCount} in top 100
                      </span>
                    ) : (
                      <span className="text-muted-2">Metrics only</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="rounded-2xl border border-line bg-surface-2/50 px-4 py-3 text-[11.5px] leading-relaxed text-muted">
            Fresh results are cached locally. Open any project to view them — the just-refreshed data loads straight from cache at no extra cost.
          </p>
        </div>
      ) : mutation.isError ? (
        /* ----------------------------- error ------------------------------- */
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-danger-border bg-danger-bg px-4 py-4 text-[13px] leading-relaxed text-danger-text">
            <AlertTriangle size={17} className="mt-0.5 shrink-0 text-bad" />
            <div>
              <div className="font-semibold">Could not refresh projects</div>
              <p className="mt-1 text-[12.5px]">{errorText(mutation.error, 'The refresh request failed.')}</p>
              <p className="mt-1.5 text-[11.5px] text-danger-muted">No further requests will be made unless you press Refresh again. Partial results, if any, were cached and billed by DataForSEO.</p>
            </div>
          </div>
          {estimate ? (
            <div className="flex items-center justify-between rounded-2xl border border-line bg-surface-2/60 px-4 py-3 text-[12px] text-muted">
              <span>{estimate.totals.activeLists} active projects · {estimate.totals.uniqueKeywords} unique keywords · {estimate.totals.positionChecks} position checks</span>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => estimateQ.refetch()}>
                <RefreshCw size={12} /> Refresh estimate
              </button>
            </div>
          ) : null}
        </div>
      ) : estimateQ.isLoading || locationsQuery.isLoading ? (
        /* --------------------------- estimating ---------------------------- */
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-3 text-[12.5px] text-muted">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden="true" />
            Calculating scope and estimated API cost for your projects…
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="rounded-2xl border border-line bg-surface-2/60 p-4">
                <div className="skeleton h-3 w-20" />
                <div className="skeleton mt-3 h-7 w-16 rounded-lg" />
                <div className="skeleton mt-2 h-3 w-24" />
              </div>
            ))}
          </div>
        </div>
      ) : estimateQ.isError ? (
        <div className="flex items-start gap-3 rounded-2xl border border-danger-border bg-danger-bg px-4 py-4 text-[13px] leading-relaxed text-danger-text">
          <AlertTriangle size={17} className="mt-0.5 shrink-0 text-bad" />
          <div>
            <div className="font-semibold">Could not calculate the refresh estimate</div>
            <p className="mt-1 text-[12.5px]">{errorText(estimateQ.error, 'Unknown error')}</p>
            <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => estimateQ.refetch()}>
              <RefreshCw size={13} /> Try again
            </button>
          </div>
        </div>
      ) : estimate ? (
        /* ---------------------------- estimate ----------------------------- */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/60 px-4 py-3">
            <div className="flex items-center gap-2 text-[12px] text-muted">
              <Globe2 size={14} className="text-ink-3" />
              <span className="font-semibold text-ink">Market for this refresh</span>
              <span className="text-muted-2">·</span>
              <span>Keyword metrics and domain positions will be refreshed for this market.</span>
            </div>
            <div className="inline-flex items-center rounded-full border border-line bg-surface pl-1.5 pr-1">
              <LocationSelect
                locations={locations}
                locationCode={activeLocation.code}
                languageCode={activeLanguage}
                onSelect={changeMarket}
                size="sm"
                align="right"
                menuWidth={330}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11px] font-medium text-muted">Projects</div>
              <div className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{estimate.totals.activeLists}</div>
              <div className="mt-1.5 text-[10.5px] text-muted">{estimate.totals.lists} list{estimate.totals.lists === 1 ? '' : 's'} total · empty lists skipped</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11px] font-medium text-muted">Unique keywords</div>
              <div className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatNumber(estimate.totals.uniqueKeywords)}</div>
              <div className="mt-1.5 text-[10.5px] text-muted">
                {estimate.totals.keywords !== estimate.totals.uniqueKeywords
                  ? `${formatNumber(estimate.totals.keywords)} saved entries → duplicates billed once`
                  : `${estimate.totals.batches} bulk batch${estimate.totals.batches === 1 ? '' : 'es'} of up to 100`}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11px] font-medium text-muted">Position checks</div>
              <div className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{trackedListCount}</div>
              <div className="mt-1.5 text-[10.5px] text-muted">one per project with a tracked domain</div>
            </div>
            <div className="rounded-2xl bg-contrast p-4 text-contrast-text">
              <div className="text-[11px] font-medium text-white/55">Estimated cost</div>
              <div className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.03em] text-lime tnum">~{formatCost(estimate.estimate.totalCost)}</div>
              <div className="mt-1.5 text-[10.5px] text-white/50">actual cost shown after completion</div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-line">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-line bg-surface-2/70 px-4 py-2.5 text-[11px] font-semibold text-muted">
              <span>What will be refreshed</span>
              <span>Scope</span>
            </div>
            <div className="scroll-thin max-h-[220px] divide-y divide-line/80 overflow-y-auto">
              {estimate.lists.map((list) => (
                <div key={list.listId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {list.targetDomain ? <Favicon domain={list.targetDomain} size={26} className="rounded-lg" /> : (
                      <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg bg-surface-2 text-muted"><Folder size={13} /></span>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-ink">{list.listName}</div>
                      <div className="text-[10.5px] text-muted">
                        {list.keywordCount === 0 ? 'No keywords — skipped' : `${list.keywordCount} keyword${list.keywordCount === 1 ? '' : 's'}`}
                        {list.targetDomain ? ` · positions for ${list.targetDomain}` : ' · no tracked domain'}
                      </div>
                    </div>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${list.keywordCount === 0 ? 'bg-surface-2 text-muted-2' : list.checksPositions ? 'bg-lime/25 text-ink-2' : 'bg-surface-2 text-muted'}`}>
                    {list.keywordCount === 0 ? 'Skipped' : list.checksPositions ? 'Metrics + positions' : 'Metrics only'}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line bg-surface-2/50 px-4 py-2.5 text-[11px] text-muted">
              <span>Keyword overviews: {formatNumber(estimate.totals.uniqueKeywords)} unique × $0.00012 + {estimate.totals.batches} × $0.012 task fee</span>
              <span className="font-mono font-medium text-ink-2">{formatCost(estimate.estimate.overviewCost)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line bg-surface-2/50 px-4 py-2.5 text-[11px] text-muted">
              <span>Domain positions: {trackedListCount} × SERP Competitors request (~$0.012 + item fee)</span>
              <span className="font-mono font-medium text-ink-2">{formatCost(estimate.estimate.positionsCost)}</span>
            </div>
          </div>

          {uniqueCount === 0 ? (
            <div className="rounded-2xl border border-line bg-surface-2/60 px-4 py-3 text-[12.5px] leading-relaxed text-muted">
              No saved keywords to refresh yet. Create a list and add keywords first.
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-2xl border border-amber/35 bg-amber/10 px-4 py-3 text-[12px] leading-relaxed text-warn-text">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                <span className="font-semibold">Cost warning:</span> this bypasses the local cache for every keyword and every position check listed above, so all of them are billed by DataForSEO. The estimate uses pricing observed by Queryfern; the exact cost is recorded and shown after completion (current balance: see sidebar).
              </span>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
