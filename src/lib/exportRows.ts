import type { KeywordRow, SerpRow } from '../../shared/types';
import { downloadCsv, formatCompact, monthLabel } from './format';
import { estimateKeywordTraffic } from '../../shared/metrics';

export function exportKeywordsCsv(rows: KeywordRow[], filenameBase: string): void {
  const headers = [
    'Keyword',
    'Search volume',
    'Keyword difficulty',
    'CPC (USD)',
    'Competition',
    'Competition level',
    'Intent',
    'Secondary intents',
    'Trend monthly %',
    'Trend quarterly %',
    'Trend yearly %',
    'SERP features',
    'Core keyword',
    'Avg. referring domains',
    'Avg. backlinks',
    'Monthly history (last 12)',
    'Data updated',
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
    'Position',
    'Domain',
    'URL',
    'Title',
    'Domain rank (0-100)',
    'Page rank (0-100)',
    'Backlinks',
    'Est. traffic from this query',
    'Est. traffic value (USD)',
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
