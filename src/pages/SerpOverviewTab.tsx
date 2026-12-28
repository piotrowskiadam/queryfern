import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Clock3,
  Download,
  ExternalLink,
  Globe2,
  HelpCircle,
  ListTree,
  RefreshCw,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
import type { SerpResponse, SerpRow, TrackedDomain } from '../../shared/types';
import { useToast } from '../components/Toast';
import { CostChip, Hint, Panel } from '../components/Panel';
import { SerpFeatureChips } from '../components/SerpFeatureChips';
import { Favicon } from '../components/Favicon';
import { ErrorPanel, TableSkeleton } from '../components/StateBlocks';
import { estimateKeywordTraffic } from '../../shared/metrics';
import { formatCompact, formatCurrency, formatNumber, formatRelative } from '../lib/format';
import { exportSerpCsv } from '../lib/exportRows';
import { findTrackedDomain } from '../lib/domains';
import { useI18n } from '../i18n/I18nProvider';

interface SerpOverviewTabProps {
  keyword: string;
  locationCode: number;
  languageCode: string;
  locationName: string;
  languageName: string;
  volume: number | null;
  cpc: number | null;
  fullSerp?: SerpResponse;
  fullLoading: boolean;
  fullFetching: boolean;
  fullError: unknown;
  onRefreshFull: () => void;
  onRetryFull: () => void;
  trackedDomains: TrackedDomain[];
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function SerpBuildingState({ keyword, locationName, elapsed }: { keyword: string; locationName: string; elapsed: number }) {
  const { t } = useI18n();
  return (
    <div className="card overflow-hidden">
      <div className="relative px-6 py-10 text-center sm:px-10 sm:py-14">
        <div className="dot-grid pointer-events-none absolute inset-0 opacity-30 [mask-image:radial-gradient(circle_at_center,black,transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid h-16 w-16 place-items-center rounded-[22px] bg-contrast text-lime shadow-[0_16px_40px_-16px_rgba(14,27,26,0.5)]">
          <ListTree size={26} strokeWidth={1.9} />
        </div>
        <h2 className="font-display relative mt-5 text-[24px] font-semibold tracking-[-0.03em] text-ink sm:text-[28px]">{t('Building the full SERP overview for “{keyword}”', { keyword })}</h2>
        <p className="relative mx-auto mt-2 max-w-[590px] text-[13px] leading-relaxed text-muted">
          {t('DataForSEO is fetching Google’s live top 10 in {location} and resolving every publisher redirect before returning the report. The first load can take up to two minutes; after that it is cached locally.', { location: locationName })}
        </p>
        <div className="relative mx-auto mt-7 flex max-w-[560px] flex-col gap-2 text-left">
          {[
            { label: t('Fetch the live Google SERP'), note: t('Search results, titles, descriptions, and SERP features') },
            { label: t('Resolve publisher redirects'), note: t('Usually the slowest step — Google wraps many result links') },
            { label: t('Fetch domain rank, page rank, and backlinks'), note: t('DataForSEO Backlinks bulk requests') },
          ].map((step, index) => (
            <div key={step.label} className="flex items-center gap-3 rounded-2xl border border-line bg-surface/85 px-4 py-3">
              <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line bg-surface-2">
                {index === 0 ? (
                  <span className="h-2 w-2 animate-gentle-pulse rounded-full bg-lime-2 ring-4 ring-lime/30" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-line-strong" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-ink">{step.label}</div>
                <div className="mt-0.5 text-[11.5px] text-muted">{step.note}</div>
              </div>
              <span className="hidden shrink-0 font-mono text-[10px] text-muted-2 sm:block">{t('step')} {index + 1}</span>
            </div>
          ))}
        </div>
        <div className="relative mx-auto mt-6 flex max-w-[560px] flex-wrap items-center justify-between gap-3 rounded-2xl bg-contrast px-4 py-3 text-contrast-text">
          <div className="flex items-center gap-2.5 text-[12px] text-white/75">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-lime" aria-hidden="true" />
            {t('Working on it… you can switch to another tab and come back.')}
          </div>
          <span className="font-mono text-[12px] font-semibold text-lime tnum">{formatElapsed(elapsed)}</span>
        </div>
      </div>
      <div className="border-t border-line bg-surface-2/40 px-5 py-5 sm:px-6">
        <TableSkeleton rows={4} />
      </div>
    </div>
  );
}

export function SerpOverviewTab({
  keyword,
  locationCode,
  languageCode,
  locationName,
  languageName,
  volume,
  cpc,
  fullSerp,
  fullLoading,
  fullFetching,
  fullError,
  onRefreshFull,
  onRetryFull,
  trackedDomains,
}: SerpOverviewTabProps) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [elapsed, setElapsed] = useState(0);

  const data = fullSerp;
  const isInitialLoading = fullLoading && !data;
  const isFetching = fullFetching;
  const hasError = Boolean(fullError) && !data;

  useEffect(() => {
    if (!isInitialLoading) return;
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [isInitialLoading, keyword, locationCode, languageCode]);

  const hasPaid = Boolean(data?.itemTypes.includes('paid'));

  const rows: SerpRow[] = useMemo(() => {
    if (!data) return [];
    return data.items.map((row) => {
      const estTraffic = estimateKeywordTraffic(volume, row.position, hasPaid);
      const trafficValue = estTraffic !== null && cpc !== null ? Math.round(estTraffic * cpc) : null;
      return { ...row, estTraffic, trafficValue };
    });
  }, [data, volume, cpc, hasPaid]);

  const trackedMatches = useMemo(
    () =>
      trackedDomains.map((target) => ({
        target,
        match: rows.find((row) => Boolean(findTrackedDomain(row.domain, [target]))) || null,
      })),
    [trackedDomains, rows],
  );

  const handleRefresh = () => {
    const ok = window.confirm(
      t('Refresh the SERP overview live?\n\nDataForSEO will fetch a new Google SERP and resolve every publisher redirect. This bypasses the cache, costs roughly $0.06, and can take up to two minutes.'),
    );
    if (!ok) return;
    onRefreshFull();
  };

  const handleExport = () => {
    if (!data || !rows.length) return;
    exportSerpCsv(rows, volume, cpc, hasPaid, `serp-${keyword}-${locationCode}`);
    toast(t('Exported {count} SERP results to CSV.', { count: rows.length }), 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="mt-0.5 hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink shadow-sm sm:grid">
            <ListTree size={18} strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-[25px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[28px]">{t('SERP overview')}</h2>
              {data ? (
                <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[11px] font-medium text-muted">
                  {rows.length} {rows.length === 1 ? t('organic result') : t('organic results')}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 max-w-[800px] text-[12.5px] leading-relaxed text-muted">
              {t('The live top 10 for “{keyword}” in {location}, with publisher links resolved, domain and page rank, backlinks, and estimated traffic from this query.', { keyword, location: locationName })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CostChip cached={data?.cached} cost={data?.cost} cachedAtLabel={data?.cached ? formatRelative(data.cachedAt) : undefined} loading={isFetching && !isInitialLoading} />
          {data?.checkUrl ? (
            <a
              href={data.checkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-muted transition hover:border-ink/30 hover:text-ink"
              title={t('Open this query on Google')}
              aria-label={t('Open this query on Google')}
            >
              <ExternalLink size={14} />
            </a>
          ) : null}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isFetching}
            className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-muted transition hover:border-ink/30 hover:text-ink disabled:opacity-45"
            title={t('Refresh live SERP (bypasses cache, can take up to 2 minutes)')}
            aria-label={t('Refresh live SERP')}
          >
            <RefreshCw size={14} className={isFetching && data ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {isInitialLoading ? (
        <SerpBuildingState keyword={keyword} locationName={locationName} elapsed={elapsed} />
      ) : hasError ? (
        <ErrorPanel
          error={fullError}
          onRetry={onRetryFull}
          title={t('Could not build the SERP overview')}
        />
      ) : data ? (
        <>
          {isFetching ? (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[12px] text-muted">
              <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-sky" />
              {t('Refreshing the live SERP — resolving publisher links can take up to two minutes. Showing the previous snapshot below.')}
            </div>
          ) : null}

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="text-[11.5px] font-semibold text-muted">{t('On this results page')}</span>
                <SerpFeatureChips features={data.itemTypes} size="sm" />
              </div>
              <div className="flex shrink-0 items-center gap-2 text-[11.5px] text-muted">
                <Clock3 size={13} />
                {t('Fetched')} {formatRelative(data.fetchedAt)}
                {data.seResultsCount ? (
                  <>
                    <span className="text-muted-2">·</span>
                    <span>{t('{count} results reported', { count: formatNumber(data.seResultsCount) })}</span>
                  </>
                ) : null}
              </div>
            </div>

            {trackedDomains.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-lime/[0.09] px-5 py-3 text-[12px] sm:px-6">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <Target size={14} strokeWidth={2.1} className="text-ink-3" />
                  {trackedDomains.length === 1 ? t('Tracked domain') : t('Tracked domains')}
                </span>
                {trackedMatches.map(({ target, match }) => (
                  <span
                    key={target.domain}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-2"
                    title={target.listName ? t('Configured on the list “{name}”', { name: target.listName }) : t('Tracked domain')}
                  >
                    <span className="font-semibold text-ink">{target.domain}</span>
                    {match ? (
                      <span className="rounded-full bg-lime px-2 py-0.5 text-[10.5px] font-bold text-on-accent">{t('Position')} #{match.position}</span>
                    ) : (
                      <span className="text-muted">{t('not in the top 10')}</span>
                    )}
                  </span>
                ))}
              </div>
            ) : null}

            {rows.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-14 text-center">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-surface-2 text-muted">
                  <Search size={19} />
                </span>
                <h3 className="mt-3 font-display text-[18px] font-semibold text-ink">{t('No organic results returned')}</h3>
                <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted">
                  {t('Google returned no organic results for “{keyword}” in {location}, or the SERP contained only non-organic elements.', { keyword, location: locationName })}
                </p>
              </div>
            ) : (
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[1080px] text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-2/75 text-[11.5px] font-semibold text-muted">
                      <th className="w-[54px] px-3 py-3 pl-5 text-center">{t('Pos.')}</th>
                      <th className="px-3 py-3">{t('Page')}</th>
                      <th className="w-[72px] px-3 py-3 text-right">
                        <span className="inline-flex items-center gap-1" title="DataForSEO Domain Rank on a 0–100 scale">
                          {t('DR')} <Hint text="DataForSEO Domain Rank on a 0–100 scale, based on the domain's backlink profile." />
                        </span>
                      </th>
                      <th className="w-[72px] px-3 py-3 text-right">
                        <span className="inline-flex items-center gap-1" title="DataForSEO Page Rank on a 0–100 scale">
                          {t('PR')} <Hint text="DataForSEO Page Rank on a 0–100 scale for this specific URL." />
                        </span>
                      </th>
                      <th className="w-[96px] px-3 py-3 text-right">
                        <span className="inline-flex items-center gap-1" title="Backlinks pointing to this URL">
                          {t('Backlinks')} <Hint text="Total backlinks pointing to this URL, from DataForSEO Backlinks." />
                        </span>
                      </th>
                      <th className="w-[108px] px-3 py-3 text-right">
                        <span className="inline-flex items-center gap-1" title="Estimated organic visits from this query">
                          {t('Est. traffic')} <Hint text="Estimated monthly organic clicks from this query only: search volume × DataForSEO's CTR for this position, adjusted by 0.81 when paid ads are present on the SERP." />
                        </span>
                      </th>
                      <th className="w-[108px] px-3 py-3 pr-5 text-right">
                        <span className="inline-flex items-center gap-1" title="Estimated value of the traffic from this query">
                          {t('Traffic value')} <Hint text="Estimated monthly traffic from this query × the keyword's average CPC. A rough value of the organic visibility this ranking represents." />
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const unresolved = row.displayUrl.includes('redirect');
                      const tracked = findTrackedDomain(row.domain, trackedDomains);
                      const highlighted = Boolean(tracked);
                      return (
                        <tr
                          key={`${row.position}-${row.url}`}
                          className={`group border-b border-line/70 transition last:border-b-0 ${
                            highlighted ? 'bg-lime/[0.11] hover:bg-lime/[0.17]' : 'hover:bg-row-hover'
                          }`}
                        >
                          <td className="relative px-3 py-4 pl-5 text-center align-top">
                            {highlighted ? <span className="absolute inset-y-2 left-0.5 w-1 rounded-full bg-lime-2" aria-hidden="true" /> : null}
                            <span
                              className={`inline-grid h-8 w-8 place-items-center rounded-xl text-[12.5px] font-bold tnum ${
                                highlighted || row.position === 1
                                  ? 'bg-lime text-on-accent'
                                  : row.position <= 3
                                    ? 'bg-contrast text-contrast-text'
                                    : 'border border-line bg-surface-2 text-ink-2'
                              }`}
                            >
                              {row.position}
                            </span>
                          </td>
                          <td className="px-3 py-4 align-top">
                            <div className="flex items-start gap-3">
                              <Favicon domain={row.domain} size={32} className="mt-0.5" />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
                                  <span className="font-semibold text-ink-2">{unresolved ? t('Unresolved Google redirect') : row.domain}</span>
                                  {tracked ? (
                                    <span
                                      className="inline-flex items-center gap-1 rounded-full bg-lime px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-on-accent"
                                      title={`Tracked domain${tracked.listName ? ` · ${tracked.listName}` : ''}`}
                                    >
                                      <Target size={10} strokeWidth={2.4} /> Your domain
                                    </span>
                                  ) : null}
                                  <span className="text-muted-2">·</span>
                                  <span className="max-w-[420px] truncate font-mono text-[10.5px] text-muted-2" title={unresolved ? 'DataForSEO could not resolve this redirect to a publisher URL' : row.url}>
                                    {unresolved ? t('DataForSEO could not resolve this link') : row.displayUrl}
                                  </span>
                                  {row.isFeaturedSnippet ? <span className="rounded-md bg-lime/50 px-1.5 py-0.5 text-[9.5px] font-semibold text-ink">{t('Featured snippet')}</span> : null}
                                  {row.isVideo ? <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[9.5px] font-medium text-muted">{t('Video')}</span> : null}
                                </div>
                                <a
                                  href={row.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="focus-ring mt-1.5 flex max-w-[620px] items-start gap-1.5 rounded text-[14px] font-semibold leading-snug tracking-[-0.01em] text-ink decoration-line-strong underline-offset-4 transition hover:underline"
                                >
                                  <span className="line-clamp-2">{row.title}</span>
                                  <ExternalLink size={12} className="mt-1.5 shrink-0 text-muted-2 opacity-0 transition group-hover:opacity-100" />
                                </a>
                                {row.description ? (
                                  <p className="mt-1.5 line-clamp-2 max-w-[660px] text-[12px] leading-relaxed text-muted">{row.description}</p>
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-4 text-right align-top">
                            {row.domainRank === null ? (
                              <span className="text-[12.5px] text-muted-2">—</span>
                            ) : (
                              <div className="inline-block w-[46px]">
                                <div className="text-[13.5px] font-semibold text-ink tnum">{Math.round(row.domainRank)}</div>
                                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                                  <div className="h-full rounded-full bg-ink-3" style={{ width: `${Math.max(2, row.domainRank)}%` }} />
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-4 text-right align-top">
                            {row.pageRank === null ? (
                              <span className="text-[12.5px] text-muted-2">—</span>
                            ) : (
                              <div className="inline-block w-[46px]">
                                <div className="text-[13.5px] font-semibold text-ink tnum">{Math.round(row.pageRank)}</div>
                                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                                  <div className="h-full rounded-full bg-lime-2" style={{ width: `${Math.max(2, row.pageRank)}%` }} />
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-4 text-right align-top" title={row.backlinks !== null ? `${formatNumber(row.backlinks)} backlinks` : undefined}>
                            <span className="text-[13.5px] font-semibold text-ink tnum">{row.backlinks === null ? '—' : formatCompact(row.backlinks)}</span>
                          </td>
                          <td className="px-3 py-4 text-right align-top" title={row.estTraffic !== null ? `≈ ${formatNumber(row.estTraffic)} visits / month from this query` : undefined}>
                            <span className="text-[13.5px] font-semibold text-ink tnum">{row.estTraffic === null ? '—' : formatCompact(row.estTraffic)}</span>
                          </td>
                          <td className="px-3 py-4 pr-5 text-right align-top" title={row.trafficValue !== null ? `≈ ${formatCurrency(row.trafficValue, { cents: true })} / month` : undefined}>
                            <span className="text-[13.5px] font-semibold text-ink tnum">
                              {row.trafficValue === null ? '—' : formatCurrency(row.trafficValue, { cents: row.trafficValue < 100 })}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2/40 px-5 py-3.5 text-[11px] leading-relaxed text-muted sm:px-6">
              <p className="max-w-[820px]">
                <span className="font-medium text-ink-2">How to read this:</span> DR and PR are DataForSEO Rank scores on 0–100. Est. traffic uses DataForSEO&apos;s CTR curve and this query&apos;s search volume only — it is not the page&apos;s total organic traffic. Traffic value multiplies that estimate by the keyword&apos;s CPC.
              </p>
              {rows.length ? (
                <button type="button" onClick={handleExport} className="btn btn-ghost btn-sm">
                  <Download size={14} /> Export CSV
                </button>
              ) : null}
            </div>
          </div>

          {data.peopleAlsoAsk.length || data.relatedSearches.length ? (
            <div className={`grid gap-5 ${data.peopleAlsoAsk.length && data.relatedSearches.length ? 'lg:grid-cols-2' : ''}`}>
              {data.peopleAlsoAsk.length ? (
                <Panel title={t('People also ask')} subtitle={t('Questions Google surfaces for this query')} action={<HelpCircle size={16} className="text-muted" />}>
                  <div className={`grid gap-2 ${data.relatedSearches.length ? '' : 'sm:grid-cols-2'}`}>
                    {data.peopleAlsoAsk.map((question) => (
                      <a
                        key={question}
                        href={`https://www.google.com/search?q=${encodeURIComponent(question)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring group flex items-center justify-between gap-3 rounded-xl border border-line/85 bg-surface px-3.5 py-2.5 text-[12.5px] font-medium text-ink-2 transition hover:border-ink/20 hover:bg-surface-2/60"
                      >
                        <span>{question}</span>
                        <ArrowUpRight size={13} className="shrink-0 text-muted-2 transition group-hover:text-ink" />
                      </a>
                    ))}
                  </div>
                </Panel>
              ) : null}
              {data.relatedSearches.length ? (
                <Panel title={t('Related searches')} subtitle={t('Queries from the “Related searches” block on this SERP')} action={<Globe2 size={16} className="text-muted" />}>
                  <div className="flex flex-wrap gap-2">
                    {data.relatedSearches.map((term) => (
                      <a
                        key={term}
                        href={`https://www.google.com/search?q=${encodeURIComponent(term)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-ink-2 transition hover:border-ink/25 hover:bg-lime/30 hover:text-ink"
                      >
                        {term}
                        <Sparkles size={11} className="text-muted-2" />
                      </a>
                    ))}
                  </div>
                </Panel>
              ) : null}
            </div>
          ) : null}

          <p className="px-1 text-[11px] leading-relaxed text-muted-2">
            Google SERP and link metrics from DataForSEO · {locationName} · {languageName} · desktop. SERP snapshots are cached for up to 12 hours. Organic positions are shown; ads and rich results are listed as features above.
          </p>
        </>
      ) : null}
    </div>
  );
}
