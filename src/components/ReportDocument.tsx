import React, { useMemo } from 'react';
import { ArrowUpRight, Globe2, Target, TrendingUp } from 'lucide-react';
import type { ReportSnapshot, ReportSnapshotKeyword } from '../../shared/types';
import { formatCompact, formatDate, formatNumber, formatPercent, intentLabel, kdInfo } from '../lib/format';
import { countryFlag } from '../lib/flags';
import { positionBadgeStyle } from '../lib/domains';
import { useI18n } from '../i18n/I18nProvider';

export function ReportDocument({ snapshot }: { snapshot: ReportSnapshot }) {
  const { t } = useI18n();
  const kpi = useMemo(() => {
    const keywords = snapshot.keywords;
    const volumes = keywords.map((row) => row.volume).filter((value): value is number => value !== null);
    const totalVolume = volumes.reduce((sum, value) => sum + value, 0);
    const kds = keywords.map((row) => row.kd).filter((value): value is number => value !== null).sort((a, b) => a - b);
    const medianKd = kds.length
      ? kds.length % 2 === 0
        ? (kds[kds.length / 2 - 1] + kds[kds.length / 2]) / 2
        : kds[Math.floor(kds.length / 2)]
      : null;
    const cpcs = keywords.map((row) => row.cpc).filter((value): value is number => value !== null);
    const avgCpc = cpcs.length ? cpcs.reduce((sum, value) => sum + value, 0) / cpcs.length : null;
    const easyWins = keywords.filter((row) => row.kd !== null && row.kd <= 30).length;
    return { totalVolume, medianKd, avgCpc, easyWins };
  }, [snapshot.keywords]);

  return (
    <article className="report-document mx-auto w-full max-w-[1120px] rounded-[28px] border border-line bg-surface p-6 text-ink shadow-[var(--shadow-card)] sm:p-9 print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="border-b border-line pb-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0 flex-1">
            {snapshot.branding.logoDataUrl ? (
              <img
                src={snapshot.branding.logoDataUrl}
                alt={snapshot.branding.agencyName}
                className="mb-3 h-14 max-w-[240px] object-contain object-left"
              />
            ) : null}
            <div className="eyebrow">{snapshot.branding.agencyName}</div>
            <h1 className="font-display mt-3 break-words text-[32px] font-semibold leading-[1.04] tracking-[-0.04em] text-ink sm:text-[42px] print:text-[32px]">
              {snapshot.title}
            </h1>
            <p className="mt-3 max-w-[680px] break-words text-[14px] leading-relaxed text-muted">
              {snapshot.project.name}
              {snapshot.project.description ? ` — ${snapshot.project.description}` : ''}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-surface-2/70 px-4 py-3 text-left sm:text-right print:bg-transparent">
            <div className="eyebrow">{t('Market')}</div>
            <div className="mt-1.5 flex items-center gap-2 text-[13px] font-semibold text-ink sm:justify-end">
              <span aria-hidden="true">{countryFlag(snapshot.market.location.iso)}</span>
              {snapshot.market.location.name}
            </div>
            <div className="mt-0.5 text-[11.5px] text-muted">{snapshot.market.language.name}</div>
          </div>
        </div>

        <div className="mt-6 grid gap-3 border-t border-line/80 pt-4 text-[11.5px] text-muted sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="eyebrow">{t('Data as of')}</div>
            <div className="mt-1 font-medium text-ink-2">{snapshot.dataAsOf ? formatDate(snapshot.dataAsOf, { time: true }) : t('No cached data')}</div>
          </div>
          <div>
            <div className="eyebrow">{t('Generated')}</div>
            <div className="mt-1 font-medium text-ink-2">{formatDate(snapshot.generatedAt, { time: true })}</div>
          </div>
          <div>
            <div className="eyebrow">{t('Data source')}</div>
            <div className="mt-1 font-medium text-ink-2">{snapshot.refreshed ? t('Refreshed live for this report') : t('Cached snapshot')}</div>
          </div>
          <div>
            <div className="eyebrow">{t('Tracked domain')}</div>
            <div className="mt-1 font-mono text-[11px] font-medium text-ink-2">{snapshot.project.targetDomain || '—'}</div>
          </div>
        </div>
      </header>

      <div className="mt-7 space-y-8">
        {snapshot.sections.map((section) => (
          <React.Fragment key={section}>
        {section === 'summary' ? (
          <section aria-labelledby="report-summary-heading">
            <div className="flex items-center gap-2">
              <TrendingUp size={16} className="text-ink-3" />
              <h2 id="report-summary-heading" className="font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">
                {t('Summary')}
              </h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-line bg-surface-2/60 p-4 print:bg-transparent">
                <div className="text-[11px] font-medium text-muted">{t('Keywords in report')}</div>
                <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatNumber(snapshot.keywords.length)}</div>
              </div>
              <div className="rounded-2xl border border-line bg-surface-2/60 p-4 print:bg-transparent">
                <div className="text-[11px] font-medium text-muted">{t('Total monthly volume')}</div>
                <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatNumber(kpi.totalVolume)}</div>
              </div>
              <div className="rounded-2xl border border-line bg-surface-2/60 p-4 print:bg-transparent">
                <div className="text-[11px] font-medium text-muted">{t('Median keyword difficulty')}</div>
                <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">
                  {kpi.medianKd === null ? '—' : Math.round(kpi.medianKd)}
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-surface-2/60 p-4 print:bg-transparent">
                <div className="text-[11px] font-medium text-muted">{t('Average CPC')}</div>
                <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">
                  {kpi.avgCpc === null ? '—' : `$${kpi.avgCpc.toFixed(2)}`}
                </div>
              </div>
            </div>
            {snapshot.positions ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-2/40 px-4 py-3 text-[12px] text-muted">
                <Target size={14} className="text-ink-3" />
                <span className="font-semibold text-ink">{snapshot.positions.domain}</span>
                <span>{t('ranks in the top 100 for')}</span>
                <span className="font-semibold text-ink tnum">
                  {snapshot.positions.foundCount} of {snapshot.positions.totalCount}
                </span>
                <span>{t('tracked keywords.')}</span>
              </div>
            ) : null}
          </section>
        ) : null}

        {section === 'keywords' ? (
          <section aria-labelledby="report-keywords-heading">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowUpRight size={16} className="text-ink-3" />
                <h2 id="report-keywords-heading" className="font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">
                  {t('Keyword opportunities')}
                </h2>
              </div>
              <span className="text-[11.5px] text-muted">
                {snapshot.keywords.length} {snapshot.keywords.length === 1 ? t('keyword') : t('keywords')}
                {kpi.easyWins ? ` · ${kpi.easyWins} ${t('with KD ≤ 30')}` : ''}
              </span>
            </div>

            <div className="scroll-thin mt-4 overflow-x-auto rounded-2xl border border-line print:overflow-visible">
              <table className="w-full min-w-[760px] border-collapse text-left text-[12px] print:min-w-0">
                <thead>
                  <tr className="border-b border-line bg-surface-2/80 text-[10.5px] uppercase tracking-[0.08em] text-muted">
                    <th className="px-3.5 py-2.5 font-semibold">{t('Keyword')}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{t('Volume')}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{t('KD')}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{t('CPC')}</th>
                    <th className="px-3 py-2.5 font-semibold">{t('Intent')}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{t('Monthly trend')}</th>
                    <th className="px-3.5 py-2.5 font-semibold">{t('SERP features')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {snapshot.keywords.map((row) => (
                    <ReportKeywordRow key={row.keyword} row={row} />
                  ))}
                </tbody>
              </table>
            </div>
            {snapshot.dataAsOf === null ? (
              <p className="mt-2 text-[11.5px] text-muted-2">
                {t('Metrics were not cached for these keywords when the report was published. Publish with live refresh to include DataForSEO metrics.')}
              </p>
            ) : null}
          </section>
        ) : null}

        {section === 'positions' ? (
          <section aria-labelledby="report-positions-heading">
            <div className="flex items-center gap-2">
              <Target size={16} className="text-ink-3" />
              <h2 id="report-positions-heading" className="font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">
                {t('Organic positions')}
              </h2>
            </div>
            {snapshot.positions ? (
              <>
                <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
                  <Globe2 size={13} className="text-ink-3" />
                  <span className="font-semibold text-ink">{snapshot.positions.domain}</span>
                  <span>· {t('organic top 100, subdomains included')} · {snapshot.market.location.name}</span>
                </p>
                <div className="scroll-thin mt-4 overflow-x-auto rounded-2xl border border-line print:overflow-visible">
                  <table className="w-full min-w-[420px] border-collapse text-left text-[12px] print:min-w-0">
                    <thead>
                      <tr className="border-b border-line bg-surface-2/80 text-[10.5px] uppercase tracking-[0.08em] text-muted">
                        <th className="px-3.5 py-2.5 font-semibold">{t('Keyword')}</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">{t('Position')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/70">
                      {snapshot.positions.items.map((item) => {
                        const style = positionBadgeStyle(item.position);
                        return (
                          <tr key={item.keyword}>
                            <td className="break-words px-3.5 py-2.5 align-top font-medium text-ink [overflow-wrap:anywhere]">{item.keyword}</td>
                            <td className="px-3.5 py-2.5 text-right align-top">
                              {item.position === null ? (
                                <span className="text-[12px] font-semibold text-muted-2" title={t('Not in the top 100 organic results')}>
                                  —
                                </span>
                              ) : (
                                <span
                                  className="inline-flex h-6 min-w-[38px] items-center justify-center rounded-lg px-2 text-[12px] font-bold tnum"
                                  style={{ color: style.color, background: style.background }}
                                  title={style.label}
                                >
                                  #{item.position}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="mt-3 rounded-2xl border border-line bg-surface-2/50 px-4 py-3 text-[12px] text-muted">
                {t('Position data was not included in this snapshot.')}
              </p>
            )}
          </section>
        ) : null}

        {section === 'notes' && snapshot.notes ? (
          <section aria-labelledby="report-notes-heading">
            <h2 id="report-notes-heading" className="font-display text-[21px] font-semibold tracking-[-0.02em] text-ink">
              {t('Notes & recommendations')}
            </h2>
            <div className="mt-3 whitespace-pre-wrap break-words rounded-2xl border border-line bg-surface-2/55 px-5 py-4 text-[13px] leading-relaxed text-ink-2 print:bg-transparent">
              {snapshot.notes}
            </div>
          </section>
        ) : null}
          </React.Fragment>
        ))}
      </div>

      <footer className="mt-8 border-t border-line pt-4 text-[10.5px] leading-relaxed text-muted-2">
        {t('Prepared by {agency} with Queryfern. Figures are DataForSEO estimates for {location} ({language}) and should be validated before making business decisions. This read-only report snapshot contains no account credentials or internal workspace data.', { agency: snapshot.branding.agencyName, location: snapshot.market.location.name, language: snapshot.market.language.name })}
      </footer>
    </article>
  );
}

function ReportKeywordRow({ row }: { row: ReportSnapshotKeyword }) {
  const kd = kdInfo(row.kd);
  return (
    <tr className="align-top">
      <td className="break-words px-3.5 py-3 font-medium text-ink [overflow-wrap:anywhere]">{row.keyword}</td>
      <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-ink tnum">{row.volume === null ? '—' : formatCompact(row.volume)}</td>
      <td className="whitespace-nowrap px-3 py-3 text-right">
        {row.kd === null ? (
          <span className="text-muted-2">—</span>
        ) : (
          <span
            className="inline-flex min-w-[34px] justify-center rounded-md px-1.5 py-0.5 text-[11.5px] font-bold tnum"
            style={{ color: kd.color, background: kd.soft }}
            title={kd.description}
          >
            {row.kd}
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-right text-ink-2 tnum">{row.cpc === null ? '—' : `$${row.cpc.toFixed(2)}`}</td>
      <td className="whitespace-nowrap px-3 py-3 text-ink-2">{row.intent ? intentLabel(row.intent) : '—'}</td>
      <td
        className={`whitespace-nowrap px-3 py-3 text-right font-medium tnum ${
          row.trendMonthly === null ? 'text-muted-2' : row.trendMonthly > 0 ? 'text-good' : row.trendMonthly < 0 ? 'text-bad' : 'text-ink-2'
        }`}
      >
        {formatPercent(row.trendMonthly)}
      </td>
      <td className="px-3.5 py-3">
        {row.serpFeatures.length ? (
          <div className="flex flex-wrap gap-1">
            {row.serpFeatures.slice(0, 5).map((feature) => (
              <span key={feature} className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted">
                {feature.replace(/_/g, ' ')}
              </span>
            ))}
            {row.serpFeatures.length > 5 ? <span className="text-[10px] text-muted-2">+{row.serpFeatures.length - 5}</span> : null}
          </div>
        ) : (
          <span className="text-muted-2">—</span>
        )}
      </td>
    </tr>
  );
}
