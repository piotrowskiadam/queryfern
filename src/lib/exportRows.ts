import type { KeywordRow, SerpRow } from '../../shared/types';
import { downloadCsv, formatCompact, monthLabel } from './format';
import { estimateKeywordTraffic } from '../../shared/metrics';
import { t } from '../i18n/translations';

export function exportKeywordsCsv(rows: KeywordRow[], filenameBase: string): void {
  const headers = [
    t('Keyword'),
    t('Search volume'),
    t('Keyword difficulty'),
    t('CPC (USD)'),
    t('Competition'),
    t('Competition level'),
    t('Intent'),
    t('Secondary intents'),
    t('Trend monthly %'),
    t('Trend quarterly %'),
    t('Trend yearly %'),
    t('SERP features'),
    t('Core keyword'),
    t('Avg. referring domains'),
    t('Avg. backlinks'),
    t('Monthly history (last 12)'),
    t('Data updated'),
  ];
  const data = rows.map((row) => [
    row.keyword,
    row.volume ?? '',
    row.kd ?? '',
    row.cpc ?? '',
    row.competition ?? '',
    row.competitionLevel ?? '',
    row.intent ?? '',
    row.foreignIntents.join('; '),
    row.trendMonthly ?? '',
    row.trendQuarterly ?? '',
    row.trendYearly ?? '',
    row.serpFeatures.join('; '),
    row.coreKeyword ?? '',
    row.avgReferringDomains ?? '',
    row.avgBacklinks ?? '',
    row.monthly
      .slice(-12)
      .map((point) => `${monthLabel(point.year, point.month)}:${point.volume ?? ''}`)
      .join('; '),
    row.lastUpdated ?? '',
  ]);
  downloadCsv(filenameBase, headers, data);
}

export function exportSerpCsv(rows: SerpRow[], volume: number | null, cpc: number | null, hasPaid: boolean, filenameBase: string): void {
  const headers = [
    t('Position'),
    t('Domain'),
    t('URL'),
    t('Title'),
    t('Domain rank (0-100)'),
    t('Page rank (0-100)'),
    t('Backlinks'),
    t('Est. traffic from this query'),
    t('Est. traffic value (USD)'),
  ];
  const data = rows.map((row) => {
    const estTraffic = estimateKeywordTraffic(volume, row.position, hasPaid);
    const value = estTraffic !== null && cpc !== null ? Math.round(estTraffic * cpc) : null;
    return [
      row.position,
      row.domain,
      row.url,
      row.title,
      row.domainRank ?? '',
      row.pageRank ?? '',
      row.backlinks ?? '',
      estTraffic ?? '',
      value ?? '',
    ];
  });
  downloadCsv(filenameBase, headers, data);
}

export function summarizeCsv(rows: KeywordRow[]): { totalVolume: number; medianKd: number | null; avgCpc: number | null } {
  let totalVolume = 0;
  const kds: number[] = [];
  const cpcs: number[] = [];
  for (const row of rows) {
    if (row.volume !== null) totalVolume += row.volume;
    if (row.kd !== null) kds.push(row.kd);
    if (row.cpc !== null) cpcs.push(row.cpc);
  }
  kds.sort((a, b) => a - b);
  const medianKd = kds.length ? (kds.length % 2 === 0 ? (kds[kds.length / 2 - 1] + kds[kds.length / 2]) / 2 : kds[Math.floor(kds.length / 2)]) : null;
  const avgCpc = cpcs.length ? cpcs.reduce((sum, value) => sum + value, 0) / cpcs.length : null;
  return { totalVolume, medianKd, avgCpc };
}

export { formatCompact };
