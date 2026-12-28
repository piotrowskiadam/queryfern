import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ExternalLink,
  Globe2,
  HelpCircle,
  Layers,
  Link2,
  LockKeyhole,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import type { IdeasResponse, OverviewResponse, SerpResponse, TrackedDomain, TrafficPotentialResponse } from '../../shared/types';
import { api } from '../lib/api';
import {
  formatCompact,
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercent,
  formatRelative,
  isNoteworthyFeature,
  kdInfo,
  monthLabelLong,
  regionName,
} from '../lib/format';
import { estimateKeywordTraffic } from '../../shared/metrics';
import { findTrackedDomain } from '../lib/domains';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { KdGauge } from '../components/KdGauge';
import { Sparkline } from '../components/Sparkline';
import { VolumeChart } from '../components/VolumeChart';
import { IntentBadge } from '../components/IntentBadge';
import { SerpFeatureChips } from '../components/SerpFeatureChips';
import { CostChip, Hint, Panel } from '../components/Panel';
import { KeywordTable } from '../components/KeywordTable';
import { ErrorPanel } from '../components/StateBlocks';
import { useI18n } from '../i18n/I18nProvider';

interface OverviewTabProps {
  overview: OverviewResponse;
  trackedDomains: TrackedDomain[];
  matching?: IdeasResponse;
  matchingLoading: boolean;
  matchingError?: unknown;
  matchingIsFetching: boolean;
  onRetryMatching: () => void;
  onOpenAllMatching: () => void;
  onOpenKeyword: (keyword: string) => void;
  onAddKeyword: (keyword: string) => void;
  serpFast?: SerpResponse;
  serpFastLoading: boolean;
  fullSerp?: SerpResponse;
  fullSerpResolving: boolean;
  fullSerpError?: unknown;
  onUnlockLinks: () => void;
  onRetryFullSerp: () => void;
  trafficPotential?: TrafficPotentialResponse;
  trafficPotentialLoading: boolean;
  trafficPotentialError?: unknown;
  onRetryTrafficPotential: () => void;
  onOpenSerpTab: () => void;
}

function TrendArrow({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return null;
  return value >= 0 ? <ArrowUpRight size={13} strokeWidth={2.4} /> : <ArrowDownRight size={13} strokeWidth={2.4} />;
}

export function OverviewTab({
  overview,
  trackedDomains,
  matching,
  matchingLoading,
  matchingError,
  matchingIsFetching,
  onRetryMatching,
  onOpenAllMatching,
  onOpenKeyword,
  onAddKeyword,
  serpFast,
  serpFastLoading,
  fullSerp,
  fullSerpResolving,
  fullSerpError,
  onUnlockLinks,
  onRetryFullSerp,
  trafficPotential,
  trafficPotentialLoading,
  trafficPotentialError,
  onRetryTrafficPotential,
  onOpenSerpTab,
}: OverviewTabProps) {
  const { t } = useI18n();
  const { row, keyword, location, language } = overview;
  const [globalRequested, setGlobalRequested] = useState(false);
  const [unlockElapsed, setUnlockElapsed] = useState(0);

  useEffect(() => {
    setGlobalRequested(false);
  }, [keyword, location.code, language.code]);

  useEffect(() => {
    if (!fullSerpResolving) {
      setUnlockElapsed(0);
      return;
    }
    const timer = window.setInterval(() => setUnlockElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [fullSerpResolving]);

  const peekQ = useQuery({
    queryKey: ['global-volume-peek', keyword],
    queryFn: () => api.peekGlobalVolume(keyword),
    enabled: !globalRequested,
    staleTime: 60_000,
    retry: false,
  });

  const globalLoadQ = useQuery({
    queryKey: ['global-volume-load', keyword],
    queryFn: () => api.globalVolume({ keyword }),
    enabled: globalRequested,
    staleTime: 60_000,
    retry: false,
  });

  const globalData = globalRequested ? globalLoadQ.data : peekQ.data ?? undefined;
  const globalLoading = globalRequested ? globalLoadQ.isLoading : peekQ.isLoading && !globalData;
  const globalError = globalRequested ? globalLoadQ.error : null;

  const loadGlobal = () => setGlobalRequested(true);

  const kd = kdInfo(row.kd);
  const yearlyTrend = row.trendYearly;
  const monthlyTrend = row.trendMonthly;
  const activeSerp = fullSerp ?? serpFast;
  const tpLoading =
    trafficPotentialLoading ||
    (!serpFast && !fullSerp && serpFastLoading) ||
    (Boolean(activeSerp?.topUrl) && !trafficPotential && !trafficPotentialError);

  const last12 = useMemo(() => row.monthly.slice(-12), [row.monthly]);
  const validPoints = useMemo(() => last12.filter((point) => point.volume !== null) as Array<{ year: number; month: number; volume: number }>, [last12]);
  const averageVolume = validPoints.length ? Math.round(validPoints.reduce((sum, point) => sum + point.volume, 0) / validPoints.length) : null;
  const peakPoint = validPoints.reduce<{ year: number; month: number; volume: number } | null>(
    (best, point) => (!best || point.volume > best.volume ? point : best),
    null,
  );
  const latestPoint = validPoints[validPoints.length - 1] || null;

  const topPages = activeSerp?.items.slice(0, 3) || [];
  const unresolvedCount = activeSerp?.items.filter((item) => item.displayUrl.includes('redirect')).length || 0;
  const topPageDomain = trafficPotential?.targetUrl ? (() => {
    try {
      return new URL(trafficPotential.targetUrl).hostname.replace(/^www\./, '');
    } catch {
      return trafficPotential.targetUrl;
    }
  })() : null;
  const topPageTraffic = topPages[0] ? estimateKeywordTraffic(row.volume, 1, Boolean(activeSerp?.itemTypes.includes('paid'))) : null;
  const questions = activeSerp?.peopleAlsoAsk.slice(0, 4) || [];
  const previewRows = matching?.items.slice(0, 5) || [];
  const serpFeatures = row.serpFeatures.filter(isNoteworthyFeature);
  const globalCountries = globalData?.countries.slice(0, 10) || [];
  const maxCountryPercentage = Math.max(1, ...globalCountries.map((country) => country.percentage));

  const handleUnlock = () => {
    if (fullSerpResolving) return;
    const ok = window.confirm(
      t('Unlock hidden publisher links?\n\nDataForSEO will resolve every Google redirect in this SERP and return the full top 10 with domain/page rank and backlink metrics. This can take up to about two minutes, costs roughly $0.057, and is cached for up to 12 hours.'),
    );
    if (ok) onUnlockLinks();
  };

  return (
    <div className="space-y-5">
      {/* Primary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card flex min-h-[196px] items-center gap-3 p-4">
          <KdGauge kd={row.kd} size={92} stroke={8} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 whitespace-nowrap text-[11.5px] font-medium text-muted">
              {t('Keyword Difficulty')}
              <Hint text={t("DataForSEO Keyword Difficulty estimates how hard it is to rank in Google's top 10 organic results on a 0–100 scale, based partly on the link profiles of the pages that currently rank.")} />
            </div>
            <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ color: kd.color, background: kd.soft }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: kd.color }} />
              {kd.label}
            </span>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              {row.kd === null
                ? t('No difficulty data for this keyword.')
                : row.kd <= 10
                  ? t('Quick win with a focused page.')
                  : row.kd <= 30
                    ? t('Reachable with solid content.')
                    : row.kd <= 50
                      ? t('Needs content and quality links.')
                      : row.kd <= 70
                        ? t('Competitive — strong links help.')
                        : t('Needs authority and strong links.')}
            </p>
            {row.avgReferringDomains !== null ? (
              <p className="mt-2 text-[11px] leading-snug text-muted-2">
                {t('Top 10 ref. domains')} <span className="font-semibold text-ink-2 tnum">{formatCompact(row.avgReferringDomains)}</span>
              </p>
            ) : null}
          </div>
        </div>

        <div className="card flex min-h-[196px] flex-col p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1 text-[12px] font-medium text-muted">
              {t('Search volume')}
              <Hint text={`Average monthly searches over the latest 12 months in ${location.name}, based on Google Ads data.`} />
            </div>
            {monthlyTrend !== null ? (
              <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${monthlyTrend >= 0 ? 'bg-good/10 text-good' : 'bg-bad/10 text-bad'}`} title={t('Change vs. previous month')}>
                <TrendArrow value={monthlyTrend} />
                {formatPercent(monthlyTrend)}
              </span>
            ) : null}
          </div>
          <div className="mt-4 flex items-end gap-2">
            <AnimatedNumber
              value={row.volume}
              format={formatCompact}
              className="font-display text-[42px] font-semibold leading-none tracking-[-0.045em] text-ink tnum"
              title={row.volume !== null ? `${formatNumber(row.volume)} searches per month` : undefined}
            />
            <span className="mb-1.5 text-[12px] text-muted">/ {t('month')}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-muted">
            <span>{location.name}</span>
            <span className="text-muted-2">·</span>
            <span className="truncate">{formatNumber(row.volume)} avg./mo</span>
          </div>
          <div className="mt-auto flex items-end justify-between gap-3 pt-4">
            <div className="text-[11.5px] leading-relaxed text-muted">
              {yearlyTrend !== null ? (
                <span className="inline-flex items-center gap-1">
                  <span className={`inline-flex items-center gap-0.5 font-semibold ${yearlyTrend >= 0 ? 'text-good' : 'text-bad'}`}>
                    <TrendArrow value={yearlyTrend} />
                    {formatPercent(yearlyTrend)}
                  </span>
                  {t('vs. last year')}
                </span>
              ) : (
                <span>{t('Year-over-year change unavailable')}</span>
              )}
              {latestPoint ? (
                <span className="mt-0.5 block text-[11px] text-muted-2">
                  {t('Latest month:')} {formatNumber(latestPoint.volume)} · {monthLabelLong(latestPoint.year, latestPoint.month)}
                </span>
              ) : null}
            </div>
            <Sparkline points={row.monthly} width={82} height={34} fill={false} />
          </div>
        </div>

        <div className="card flex min-h-[196px] flex-col p-5">
          <div className="flex items-center gap-1 text-[12px] font-medium text-muted">
            {t('Traffic potential')}
            <Hint text={t('Estimated monthly organic traffic (ETV) that the #1 ranking page receives from all the keywords it ranks for in the top 10. A DataForSEO-powered estimate of the traffic you could reach by taking the top spot.')} />
          </div>
          {trafficPotentialError ? (
            <>
              <div className="mt-4 font-display text-[42px] font-semibold leading-none text-muted-2">—</div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{t('Traffic potential is unavailable for the top page right now.')}</p>
              <button type="button" onClick={onRetryTrafficPotential} className="focus-ring mt-3 inline-flex w-fit items-center gap-1.5 text-[12px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                <RefreshCw size={12} /> {t('Try again')}
              </button>
            </>
          ) : tpLoading ? (
            <>
              <div className="skeleton mt-4 h-10 w-28 rounded-xl" />
              <div className="skeleton mt-3 h-3 w-40" />
              <div className="skeleton mt-2 h-3 w-28" />
              <p className="mt-auto pt-3 text-[11px] text-muted-2">{t('Checking the #1 page’s keyword footprint…')}</p>
            </>
          ) : (
            <>
              <div className="mt-4 flex items-end gap-2">
                <AnimatedNumber
                  value={trafficPotential?.etv ?? null}
                  format={formatCompact}
                  className="font-display text-[42px] font-semibold leading-none tracking-[-0.045em] text-ink tnum"
                  title={trafficPotential?.etv != null ? `${formatNumber(trafficPotential.etv)} estimated visits per month` : undefined}
                />
                <span className="mb-1.5 text-[12px] text-muted">{t('visits / mo')}</span>
              </div>
              <div className="mt-2 flex min-w-0 items-center gap-1.5 text-[11.5px] text-muted">
                <span className="shrink-0">{t('#1 page')}</span>
                <span className="text-muted-2">·</span>
                <span className="truncate font-medium text-ink-2" title={topPageDomain || undefined}>
                  {topPageDomain || t('not available')}
                </span>
                {trafficPotential?.targetUrl ? (
                  <a href={trafficPotential.targetUrl} target="_blank" rel="noopener noreferrer" className="focus-ring shrink-0 rounded text-muted transition hover:text-ink" aria-label={t('Open top-ranking page')}>
                    <ExternalLink size={12} />
                  </a>
                ) : null}
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[11.5px] text-muted">
                <span>
                  {trafficPotential?.keywordCount != null ? (
                    <>
                      {t('from')} <span className="font-semibold text-ink-2 tnum">{formatNumber(trafficPotential.keywordCount)}</span> {t('top-10 keywords')}
                    </>
                  ) : (
                    t('No top-10 keyword footprint found')
                  )}
                </span>
                <button type="button" onClick={onOpenSerpTab} className="focus-ring inline-flex shrink-0 items-center gap-1 rounded text-[11.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                  SERP <ArrowRight size={12} />
                </button>
              </div>
            </>
          )}
        </div>

        <div className="card flex min-h-[196px] flex-col p-5">
          <div className="flex items-center gap-1 text-[12px] font-medium text-muted">
            {t('Global volume')}
            <Hint text={t("Worldwide average monthly searches from DataForSEO's clickstream dataset, with a country-by-country distribution. This is a separate on-demand request (about $0.18) that is cached for 30 days.")} />
          </div>
          {globalError ? (
            <>
              <div className="mt-4 font-display text-[42px] font-semibold leading-none text-muted-2">—</div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{t('Could not load worldwide demand.')}</p>
              <button type="button" onClick={() => globalLoadQ.refetch()} className="focus-ring mt-3 inline-flex w-fit items-center gap-1.5 text-[12px] font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                <RefreshCw size={12} /> {t('Try again')}
              </button>
            </>
          ) : globalLoading ? (
            <>
              <div className="skeleton mt-4 h-10 w-28 rounded-xl" />
              <div className="skeleton mt-3 h-3 w-36" />
              <div className="skeleton mt-2 h-3 w-24" />
              <p className="mt-auto pt-3 text-[11px] text-muted-2">{t('Checking local cache…')}</p>
            </>
          ) : globalData ? (
            <>
              <div className="mt-4 flex items-end gap-2">
                <AnimatedNumber
                  value={globalData.searchVolume}
                  format={formatCompact}
                  className="font-display text-[42px] font-semibold leading-none tracking-[-0.045em] text-ink tnum"
                  title={globalData.searchVolume != null ? `${formatNumber(globalData.searchVolume)} worldwide searches per month` : undefined}
                />
                <span className="mb-1.5 text-[12px] text-muted">/ {t('month')}</span>
              </div>
              <div className="mt-2 text-[11.5px] leading-relaxed text-muted">{t('Worldwide · clickstream estimate')}</div>
              {globalCountries[0] ? (
                <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[11.5px] text-muted">
                  <span className="truncate">
                    {t('Top market:')} <span className="font-semibold text-ink-2">{regionName(globalCountries[0].code)}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[10.5px] font-medium text-ink-2">
                    {globalCountries[0].percentage.toFixed(1)}%
                  </span>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="mt-4 font-display text-[42px] font-semibold leading-none tracking-[-0.045em] text-muted-2">—</div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                {t('Load worldwide volume and the top countries on demand. One DataForSEO Clickstream request.')}
              </p>
              <button type="button" onClick={loadGlobal} className="btn btn-soft btn-xs mt-auto w-fit">
                <Globe2 size={13} /> {t('Load worldwide data · ~$0.18')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* SERP features — shown prominently above the history/profile row */}
      <section className="card flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 sm:px-6" aria-label={t('SERP features')}>
        <div className="flex shrink-0 items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime/45 text-ink">
            <Layers size={17} strokeWidth={1.9} />
          </span>
          <div>
            <div className="flex items-center gap-1 text-[13px] font-semibold leading-tight text-ink">
              {t('SERP features')}
              <Hint text={t('Non-organic elements detected on the results page for this keyword. They can change how much traffic organic results receive.')} />
            </div>
            <div className="mt-0.5 text-[11px] text-muted">
              {serpFeatures.length
                ? t('{count} detected on Google · {location}', { count: serpFeatures.length, location: location.name })
                : t('None detected on Google · {location}', { location: location.name })}
            </div>
          </div>
        </div>
        <span className="hidden h-8 w-px shrink-0 bg-line md:block" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <SerpFeatureChips features={serpFeatures} size="md" />
        </div>
      </section>

      {/* History + profile */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title={t('Search volume history')}
          subtitle={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{t('Monthly Google searches ·')} {location.name}</span>
              {overview.cached ? (
                <>
                  <span className="text-muted-2">·</span>
                  <CostChip cached cachedAtLabel={formatRelative(overview.cachedAt)} />
                </>
              ) : (
                <>
                  <span className="text-muted-2">·</span>
                  <CostChip cost={overview.cost} />
                </>
              )}
            </span>
          }
          action={
            yearlyTrend !== null ? (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${yearlyTrend >= 0 ? 'bg-good/10 text-good' : 'bg-bad/10 text-bad'}`}>
                {yearlyTrend >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {formatPercent(yearlyTrend)} {t('YoY')}
              </span>
            ) : null
          }
        >
          <VolumeChart monthly={row.monthly} height={282} />
          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
            {[
              {
                label: t('12-mo average'),
                value: formatCompact(averageVolume),
                sub: averageVolume !== null ? `${formatNumber(averageVolume)} / ${t('mo')}` : t('No monthly data'),
              },
              {
                label: t('Peak month'),
                value: peakPoint ? formatCompact(peakPoint.volume) : '—',
                sub: peakPoint ? monthLabelLong(peakPoint.year, peakPoint.month) : '—',
              },
              {
                label: t('Latest month'),
                value: latestPoint ? formatCompact(latestPoint.volume) : '—',
                sub: latestPoint ? monthLabelLong(latestPoint.year, latestPoint.month) : '—',
              },
              {
                label: t('Last 12 months'),
                value: last12.length ? `${last12.length} ${t('mo')}` : '—',
                sub: last12.length ? `${monthLabelLong(last12[0].year, last12[0].month)} – ${monthLabelLong(last12[last12.length - 1].year, last12[last12.length - 1].month)}` : '—',
              },
            ].map((stat) => (
              <div key={stat.label} className="bg-surface px-3.5 py-3">
                <div className="text-[10.5px] font-medium text-muted">{stat.label}</div>
                <div className="mt-1 text-[17px] font-semibold leading-none tracking-[-0.02em] text-ink tnum">{stat.value}</div>
                <div className="mt-1 truncate text-[10.5px] text-muted-2" title={stat.sub}>
                  {stat.sub}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="xl:col-span-4" title={t('Search profile')} subtitle={t('Intent, paid metrics, and the link profile of the top 10.')}>
          <dl className="divide-y divide-line/80">
            <div className="flex items-start justify-between gap-4 py-3 first:pt-0">
              <dt className="flex items-center gap-1 pt-0.5 text-[12px] font-medium text-muted">
                {t('Search intent')}
                <Hint text={t("DataForSEO's in-house model classifies queries as informational, commercial, transactional, or navigational based on keyword and SERP signals.")} />
              </dt>
              <dd className="text-right">
                <IntentBadge intent={row.intent} foreign={row.foreignIntents} />
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="flex items-center gap-1 pt-1 text-[12px] font-medium text-muted">
                {t('Cost per click')}
                <Hint text={t('Average amount advertisers pay for a click on an ad for this keyword, in USD. Top-of-page bid shows the typical low and high range.')} />
              </dt>
              <dd className="text-right">
                <div className="text-[17px] font-semibold leading-none tracking-[-0.02em] text-ink tnum">{row.cpc === null ? '—' : formatCurrency(row.cpc, { cents: true })}</div>
                {row.lowTopBid !== null && row.highTopBid !== null ? (
                  <div className="mt-1.5 text-[11px] text-muted-2">
                    {t('Top-of-page bid')} {formatCurrency(row.lowTopBid, { cents: true })}–{formatCurrency(row.highTopBid, { cents: true })}
                  </div>
                ) : null}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="flex items-center gap-1 pt-0.5 text-[12px] font-medium text-muted">
                {t('Paid competition')}
                <Hint text={t('Relative advertiser competition from Google Ads on a 0–1 scale. This measures paid search competition, not organic ranking difficulty.')} />
              </dt>
              <dd className="text-right">
                {row.competition === null ? (
                  <span className="text-[13px] text-muted-2">—</span>
                ) : (
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-[14px] font-semibold text-ink tnum">{row.competition.toFixed(2)}</span>
                    <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.08em] text-muted">
                      {row.competitionLevel || '—'}
                    </span>
                  </div>
                )}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="flex items-center gap-1 pt-0.5 text-[12px] font-medium text-muted">
                {t('Core keyword')}
                <Hint text={t("DataForSEO's synonym-cluster core keyword for this query. It can help you see whether a broader page could target this topic.")} />
              </dt>
              <dd className="max-w-[58%] text-right">
                {row.coreKeyword ? (
                  <button
                    type="button"
                    onClick={() => onOpenKeyword(row.coreKeyword!)}
                    className="focus-ring inline-flex items-center gap-1 rounded-md text-left text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
                    title={t('Explore “{keyword}”', { keyword: row.coreKeyword })}
                  >
                    {row.coreKeyword}
                    <ArrowUpRight size={12} />
                  </button>
                ) : (
                  <span className="text-[12px] text-muted-2">{t('Not clustered')}</span>
                )}
              </dd>
            </div>
            <div className="py-3">
              <dt className="flex items-center gap-1 text-[12px] font-medium text-muted">
                {t('Top 10 link profile')}
                <Hint text={t("Average backlink metrics across the pages currently ranking in the top 10 organic results, from DataForSEO's keyword overview.")} />
              </dt>
              <dd className="mt-2.5 grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-line bg-surface-2/60 px-3 py-2.5">
                  <div className="text-[10.5px] text-muted">{t('Ref. domains')}</div>
                  <div className="mt-0.5 text-[16px] font-semibold text-ink tnum">{formatCompact(row.avgReferringDomains)}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface-2/60 px-3 py-2.5">
                  <div className="text-[10.5px] text-muted">{t('Backlinks')}</div>
                  <div className="mt-0.5 text-[16px] font-semibold text-ink tnum">{formatCompact(row.avgBacklinks)}</div>
                </div>
              </dd>
            </div>
          </dl>
        </Panel>
      </div>

      {/* Top pages + worldwide demand */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title={t('Top-ranking pages')}
          subtitle={
            <span>
              {t('Google · {location} · desktop snapshot', { location: location.name })}
              {fullSerp ? ` · ${t('publisher links resolved')}` : ''}
              {trackedDomains.length ? ` · ${t('tracking {domains}', { domains: trackedDomains.map((entry) => entry.domain).join(', ') })}` : ''}
            </span>
          }
          action={
            <button type="button" onClick={onOpenSerpTab} className="btn btn-ghost btn-sm">
              {t('Open SERP overview')} <ArrowRight size={14} />
            </button>
          }
        >
          {serpFastLoading && !serpFast && !fullSerp ? (
            <div className="space-y-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="flex items-start gap-3.5 rounded-2xl border border-line/80 px-4 py-3.5">
                  <div className="skeleton h-7 w-7 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-3 w-24" />
                    <div className="skeleton h-3.5 w-3/4" />
                    <div className="skeleton h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : activeSerp && topPages.length ? (
            <>
              {fullSerpResolving ? (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-contrast px-4 py-3.5 text-contrast-text">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/20 border-t-lime" aria-hidden="true" />
                    <div>
                      <div className="text-[12.5px] font-semibold text-white">{t('Resolving publisher links with DataForSEO…')}</div>
                      <div className="mt-0.5 text-[11.5px] leading-relaxed text-white/55">
                        {t('This can take up to two minutes. You can switch tabs — hidden links unlock here and in the SERP overview when it finishes.')}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-lime tnum">
                    {Math.floor(unlockElapsed / 60)}:{String(unlockElapsed % 60).padStart(2, '0')}
                  </span>
                </div>
              ) : fullSerpError ? (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger-border bg-danger-bg px-4 py-3">
                  <div className="flex min-w-0 items-start gap-2.5 text-[12px] leading-relaxed text-danger-text">
                    <LockKeyhole size={15} className="mt-0.5 shrink-0 text-bad" />
                    <span>
                      <span className="font-semibold">{t('Could not unlock publisher links.')}</span> {t('The fast snapshot below still works. Try again, or run the full report from the SERP overview tab.')}
                    </span>
                  </div>
                  <button type="button" onClick={onRetryFullSerp} className="btn btn-ghost btn-xs">
                    <RefreshCw size={12} /> {t('Try again')}
                  </button>
                </div>
              ) : unresolvedCount > 0 ? (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/65 px-4 py-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-contrast text-lime">
                      <LockKeyhole size={15} strokeWidth={2} />
                    </span>
                    <div>
                      <div className="text-[12.5px] font-semibold text-ink">
                        {unresolvedCount === 1
                          ? t('{count} publisher link hidden behind Google redirects', { count: unresolvedCount })
                          : t('{count} publisher links hidden behind Google redirects', { count: unresolvedCount })}
                      </div>
                      <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                        {t('Unlock them to reveal the real domains and URLs here. DataForSEO resolves them in up to about 2 minutes (~$0.057, cached 12 h).')}
                      </div>
                    </div>
                  </div>
                  <button type="button" onClick={handleUnlock} className="btn btn-dark btn-sm">
                    <Unlock size={14} /> {t('Unlock links')}
                  </button>
                </div>
              ) : null}
              <div className="space-y-2.5">
                {topPages.map((item, index) => {
                  const unresolved = item.displayUrl.includes('redirect');
                  const tracked = findTrackedDomain(item.domain, trackedDomains);
                  return (
                    <div
                      key={`${item.position}-${item.url}`}
                      className={`group flex items-start gap-3.5 rounded-2xl border px-4 py-3.5 transition ${
                        tracked
                          ? 'border-lime-2/80 bg-lime/[0.10] hover:border-lime-2 hover:bg-lime/[0.14]'
                          : 'border-line/85 bg-surface hover:border-ink/20 hover:bg-row-hover-alt'
                      }`}
                    >
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[12px] font-bold tnum ${
                          tracked || index === 0 ? 'bg-lime text-on-accent' : 'border border-line bg-surface-2 text-ink-2'
                        }`}
                      >
                        {item.position}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-muted">
                          <span className="font-semibold text-ink-2">{unresolved ? t('Publisher link hidden') : item.domain}</span>
                          {tracked ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-lime px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-on-accent"
                              title={tracked.listName ? `${t('Tracked domain')} · ${tracked.listName}` : t('Tracked domain')}
                            >
                              <Target size={10} strokeWidth={2.4} /> {t('Your domain')}
                            </span>
                          ) : null}
                          <span className="text-muted-2">·</span>
                          <span className="max-w-[260px] truncate font-mono text-[10.5px] text-muted-2" title={unresolved ? t('Google redirect link — unlock links to resolve it') : item.url}>
                            {unresolved ? t('Google redirect link') : item.displayUrl}
                          </span>
                          {item.isVideo ? <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[9.5px] font-medium text-muted">{t('Video')}</span> : null}
                          {item.isFeaturedSnippet ? <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[9.5px] font-medium text-muted">{t('Featured snippet')}</span> : null}
                        </div>
                        {unresolved ? (
                          <button
                            type="button"
                            onClick={fullSerpError ? onRetryFullSerp : handleUnlock}
                            disabled={fullSerpResolving}
                            className="focus-ring mt-1 flex items-start gap-1.5 rounded text-left text-[13.5px] font-semibold leading-snug text-ink decoration-line-strong underline-offset-4 transition hover:underline disabled:cursor-wait"
                            title={fullSerpResolving ? t('Resolving publisher links…') : t('Click to unlock publisher links for this SERP')}
                          >
                            <LockKeyhole size={12} className="mt-1.5 shrink-0 text-muted-2" />
                            <span className="line-clamp-1">{item.title}</span>
                            {!fullSerpResolving ? <span className="mt-0.5 shrink-0 rounded-md bg-lime/60 px-1.5 py-0.5 text-[9.5px] font-semibold text-ink">{t('Unlock')}</span> : null}
                          </button>
                        ) : (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="focus-ring mt-1 flex items-start gap-1.5 rounded text-[13.5px] font-semibold leading-snug text-ink decoration-line-strong underline-offset-4 transition hover:underline"
                          >
                            <span className="line-clamp-1">{item.title}</span>
                            <ExternalLink size={12} className="mt-1 shrink-0 text-muted-2 opacity-0 transition group-hover:opacity-100" />
                          </a>
                        )}
                        {item.description ? <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">{item.description}</p> : null}
                      </div>
                      {index === 0 && topPageTraffic !== null ? (
                        <div className="hidden shrink-0 rounded-xl border border-line bg-surface-2/70 px-3 py-2 text-right lg:block" title={t("Estimated organic clicks from this query at position 1, using DataForSEO's CTR curve")}>
                          <div className="text-[9.5px] font-medium uppercase tracking-[0.08em] text-muted-2">{t('From this query')}</div>
                          <div className="mt-0.5 text-[14px] font-semibold text-ink tnum">~{formatCompact(topPageTraffic)} {t('clicks')}</div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {questions.length > 0 ? (
                <div className="mt-5 border-t border-line/80 pt-4">
                  <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                    <HelpCircle size={14} className="text-muted" /> {t('People also ask')}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {questions.map((question) => (
                      <a
                        key={question}
                        href={`https://www.google.com/search?q=${encodeURIComponent(question)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring group flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-surface-2/40 px-3.5 py-2.5 text-[12.5px] font-medium text-ink-2 transition hover:border-ink/20 hover:bg-elevated"
                      >
                        <span className="line-clamp-1">{question}</span>
                        <Search size={12} className="shrink-0 text-muted-2 transition group-hover:text-ink" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : activeSerp ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[12.5px] text-muted">
              {t('Google returned no organic results for this query, or the snapshot could not be parsed.')}
            </p>
          ) : (
            <p className="text-[12.5px] text-muted">{t('SERP preview unavailable right now.')}</p>
          )}
        </Panel>

        <Panel
          className="xl:col-span-4"
          title={t('Volume by country')}
          subtitle={t('Share of worldwide clickstream searches')}
          action={<Hint text={t("Country shares come from DataForSEO's Clickstream Global Search Volume endpoint. They describe worldwide demand, not just the selected market.")} />}
        >
          {globalError ? (
            <ErrorPanel error={globalError} onRetry={() => globalLoadQ.refetch()} title={t('Worldwide data unavailable')} compact />
          ) : globalLoading ? (
            <div className="space-y-4 py-1">
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <div key={index}>
                  <div className="flex justify-between">
                    <div className="skeleton h-3 w-24" />
                    <div className="skeleton h-3 w-12" />
                  </div>
                  <div className="skeleton mt-2 h-1.5 w-full rounded-full" />
                </div>
              ))}
            </div>
          ) : globalData && globalCountries.length ? (
            <>
              <div className="mb-4 flex items-end justify-between gap-3 rounded-2xl bg-contrast px-4 py-3.5 text-contrast-text">
                <div>
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/45">{t('Worldwide / month')}</div>
                  <div className="mt-1 font-display text-[28px] font-semibold leading-none tracking-[-0.035em] text-lime tnum">{formatCompact(globalData.searchVolume)}</div>
                </div>
                <div className="pb-0.5 text-right text-[10.5px] leading-relaxed text-white/50">
                  {t('{count} markets', { count: globalData.countries.length })}
                  <br />
                  {globalData.cached ? t('cached') : t('live data')}
                </div>
              </div>
              <div className="space-y-3">
                {globalCountries.map((country) => (
                  <div key={country.code}>
                    <div className="flex items-baseline justify-between gap-2 text-[12px]">
                      <span className="truncate font-medium text-ink-2">{regionName(country.code)}</span>
                      <span className="shrink-0 tnum text-muted">
                        <span className="font-semibold text-ink">{formatCompact(country.volume)}</span>
                        <span className="ml-1.5 font-mono text-[10px] text-muted-2">{country.percentage.toFixed(1)}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-ink-3 to-lime-2"
                        style={{ width: `${Math.max(3, (country.percentage / maxCountryPercentage) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              {globalData.countries.length > globalCountries.length ? (
                <p className="mt-3.5 text-[11px] text-muted-2">{t('+ {count} more markets in the response', { count: globalData.countries.length - globalCountries.length })}</p>
              ) : null}
            </>
          ) : (
            <div className="flex flex-col items-center px-2 py-5 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lime/45 text-ink">
                <Globe2 size={21} strokeWidth={1.9} />
              </span>
              <h3 className="mt-3.5 font-display text-[17px] font-semibold text-ink">{t('See where the demand is')}</h3>
              <p className="mt-1.5 max-w-[250px] text-[12px] leading-relaxed text-muted">
                {t('Load worldwide search volume and the countries that contribute most of it. This is one Clickstream request, cached for 30 days.')}
              </p>
              <button type="button" onClick={loadGlobal} className="btn btn-dark btn-sm mt-4">
                <Globe2 size={14} /> {t('Load worldwide data · ~$0.18')}
              </button>
              <p className="mt-2 text-[10.5px] text-muted-2">{t('Only charged if this keyword is not already cached.')}</p>
            </div>
          )}
        </Panel>
      </div>

      {/* Keyword ideas preview */}
      <Panel
        title={matching?.params.match === 'phrase' ? t('Top phrase-match ideas') : t('Top matching terms')}
        subtitle={
          matching ? (
            <span>
              {t("{available} ideas in DataForSEO's index · showing the {shown} highest-volume results", { available: formatNumber(matching.totalAvailable), shown: Math.min(5, previewRows.length) })}
            </span>
          ) : (
            t('Fetching keyword ideas for this seed…')
          )
        }
        action={
          <button type="button" onClick={onOpenAllMatching} className="btn btn-ghost btn-sm">
            {t('See all matching terms')} <ArrowRight size={14} />
          </button>
        }
      >
        {matchingError && !matching ? (
          <ErrorPanel error={matchingError} onRetry={onRetryMatching} title={t('Keyword ideas unavailable')} compact />
        ) : !matching ? (
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="flex items-center gap-4 rounded-xl border border-line/70 px-4 py-3">
                <div className="skeleton h-3.5 w-48" />
                <div className="skeleton ml-auto h-5 w-20 rounded-full" />
                <div className="skeleton h-3.5 w-12" />
                <div className="skeleton h-5 w-8 rounded-md" />
              </div>
            ))}
          </div>
        ) : previewRows.length ? (
          <>
            {matchingIsFetching ? (
              <div className="mb-2 flex items-center gap-2 text-[11.5px] text-muted">
                <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-sky" /> {t('Updating ideas live…')}
              </div>
            ) : null}
            <KeywordTable
              rows={previewRows}
              onOpen={(row) => onOpenKeyword(row.keyword)}
              onAdd={(row) => onAddKeyword(row.keyword)}
              hideFeatures
              compact
            />
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-[12.5px] text-muted">
            {t('DataForSEO returned no matching terms for this seed. Open the Matching terms tab to try Phrase match, or explore Related terms.')}
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-2">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles size={12} /> {t('Keyword data from DataForSEO Labs · Google Ads · Clickstream. Figures are estimates; data refreshes periodically.')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <BarChart3 size={12} /> {t('Keyword overview last updated')} {formatDate(row.lastUpdated)}
        </span>
      </div>
    </div>
  );
}
