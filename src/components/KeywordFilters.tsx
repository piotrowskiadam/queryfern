import React, { useMemo, useState } from 'react';
import { ChevronDown, Filter, RotateCcw, Search, X } from 'lucide-react';
import type { KeywordRow } from '../../shared/types';
import { featureLabel } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

export interface KeywordFiltersState {
  search: string;
  include: string;
  exclude: string;
  minVolume: string;
  maxKd: string;
  minCpc: string;
  intent: string;
  feature: string;
  questionsOnly: boolean;
}

export const DEFAULT_KEYWORD_FILTERS: KeywordFiltersState = {
  search: '',
  include: '',
  exclude: '',
  minVolume: '',
  maxKd: '',
  minCpc: '',
  intent: '',
  feature: '',
  questionsOnly: false,
};

export function isQuestionKeyword(keyword: string): boolean {
  return /^(what|how|why|when|where|who|which|can|is|are|do|does|did|should|will|would|could)\b/i.test(keyword.trim()) || keyword.trim().endsWith('?');
}

function splitTerms(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);
}

export function filterKeywordRows(rows: KeywordRow[], filters: KeywordFiltersState): KeywordRow[] {
  const search = filters.search.trim().toLowerCase();
  const include = splitTerms(filters.include);
  const exclude = splitTerms(filters.exclude);
  const minVolume = filters.minVolume.trim() === '' ? null : Number(filters.minVolume);
  const maxKd = filters.maxKd.trim() === '' ? null : Number(filters.maxKd);
  const minCpc = filters.minCpc.trim() === '' ? null : Number(filters.minCpc);

  return rows.filter((row) => {
    const keyword = row.keyword.toLowerCase();
    if (search && !keyword.includes(search)) return false;
    if (include.length && !include.every((term) => keyword.includes(term))) return false;
    if (exclude.length && exclude.some((term) => keyword.includes(term))) return false;
    if (minVolume !== null && Number.isFinite(minVolume) && (row.volume ?? -1) < minVolume) return false;
    if (maxKd !== null && Number.isFinite(maxKd)) {
      if (row.kd === null) return false;
      if (row.kd > maxKd) return false;
    }
    if (minCpc !== null && Number.isFinite(minCpc) && (row.cpc ?? -1) < minCpc) return false;
    if (filters.intent && row.intent !== filters.intent) return false;
    if (filters.feature && !row.serpFeatures.includes(filters.feature)) return false;
    if (filters.questionsOnly && !isQuestionKeyword(row.keyword)) return false;
    return true;
  });
}

export function countActiveFilters(filters: KeywordFiltersState): number {
  let count = 0;
  if (filters.search.trim()) count += 1;
  if (filters.include.trim()) count += 1;
  if (filters.exclude.trim()) count += 1;
  if (filters.minVolume.trim()) count += 1;
  if (filters.maxKd.trim()) count += 1;
  if (filters.minCpc.trim()) count += 1;
  if (filters.intent) count += 1;
  if (filters.feature) count += 1;
  if (filters.questionsOnly) count += 1;
  return count;
}

export function collectFeatureOptions(rows: KeywordRow[]): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    for (const feature of row.serpFeatures) {
      if (feature !== 'organic') set.add(feature);
    }
  }
  return Array.from(set).sort((a, b) => featureLabel(a).localeCompare(featureLabel(b)));
}

interface FilterBarProps {
  filters: KeywordFiltersState;
  onChange: (patch: Partial<KeywordFiltersState>) => void;
  onReset: () => void;
  featureOptions: string[];
  resultCount: number;
  totalCount: number;
  labels?: { search?: string; volume?: string; kd?: string };
}

export function FilterBar({ filters, onChange, onReset, featureOptions, resultCount, totalCount, labels }: FilterBarProps) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const active = countActiveFilters(filters);
  const extraActive = [filters.include, filters.exclude, filters.minCpc, filters.feature, filters.questionsOnly].filter(Boolean).length;

  return (
    <div className="rounded-2xl border border-line bg-surface-2/55 p-3">
      <div className="flex flex-wrap items-end gap-2.5">
        <div className="min-w-[190px] flex-1">
          <label className="label" htmlFor="kw-filter-search">
            {labels?.search || t('Search in results')}
          </label>
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-2" />
            <input
              id="kw-filter-search"
              value={filters.search}
              onChange={(event) => onChange({ search: event.target.value })}
              placeholder={t('Contains…')}
              className="input input-sm pl-8 pr-8"
            />
            {filters.search ? (
              <button
                type="button"
                onClick={() => onChange({ search: '' })}
                className="focus-ring absolute right-2 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full text-muted-2 hover:text-ink"
                aria-label={t('Clear search')}
              >
                <X size={12} />
              </button>
            ) : null}
          </div>
        </div>
        <div className="w-[112px]">
          <label className="label" htmlFor="kw-filter-volume">
            {labels?.volume || t('Min volume')}
          </label>
          <input
            id="kw-filter-volume"
            type="number"
            min={0}
            inputMode="numeric"
            value={filters.minVolume}
            onChange={(event) => onChange({ minVolume: event.target.value })}
            placeholder="0"
            className="input input-sm tnum"
          />
        </div>
        <div className="w-[102px]">
          <label className="label" htmlFor="kw-filter-kd">
            {labels?.kd || t('Max KD')}
          </label>
          <input
            id="kw-filter-kd"
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            value={filters.maxKd}
            onChange={(event) => onChange({ maxKd: event.target.value })}
            placeholder="100"
            className="input input-sm tnum"
          />
        </div>
        <div className="w-[144px]">
          <label className="label" htmlFor="kw-filter-intent">
            {t('Search intent')}
          </label>
          <select id="kw-filter-intent" value={filters.intent} onChange={(event) => onChange({ intent: event.target.value })} className="input input-sm pr-7">
            <option value="">{t('Any intent')}</option>
            <option value="informational">{t('Informational')}</option>
            <option value="commercial">{t('Commercial')}</option>
            <option value="transactional">{t('Transactional')}</option>
            <option value="navigational">{t('Navigational')}</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className={`btn btn-ghost btn-sm h-9 ${expanded || extraActive ? 'border-ink/25 bg-elevated' : ''}`}
          aria-expanded={expanded}
        >
          <Filter size={14} />
          {t('More filters')}
          {extraActive ? <span className="grid h-4 min-w-4 place-items-center rounded-full bg-contrast px-1 font-mono text-[9.5px] text-lime">{extraActive}</span> : null}
          <ChevronDown size={13} className={`transition ${expanded ? 'rotate-180' : ''}`} />
        </button>
        {active > 0 ? (
          <button type="button" onClick={onReset} className="btn btn-ghost btn-sm h-9 px-2.5 text-muted hover:text-ink" title={t('Clear all filters')}>
            <RotateCcw size={13} />
            <span className="hidden sm:inline">{t('Reset')}</span>
          </button>
        ) : null}
      </div>

      {expanded ? (
        <div className="mt-3 grid gap-2.5 border-t border-line/80 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="kw-filter-include">
              {t('Must include terms')}
            </label>
            <input
              id="kw-filter-include"
              value={filters.include}
              onChange={(event) => onChange({ include: event.target.value })}
              placeholder={t('e.g. free, template')}
              className="input input-sm"
            />
          </div>
          <div>
            <label className="label" htmlFor="kw-filter-exclude">
              {t('Exclude terms')}
            </label>
            <input
              id="kw-filter-exclude"
              value={filters.exclude}
              onChange={(event) => onChange({ exclude: event.target.value })}
              placeholder={t('e.g. jobs, course')}
              className="input input-sm"
            />
          </div>
          <div>
            <label className="label" htmlFor="kw-filter-cpc">
              {t('Min CPC (USD)')}
            </label>
            <input
              id="kw-filter-cpc"
              type="number"
              min={0}
              step={0.5}
              inputMode="decimal"
              value={filters.minCpc}
              onChange={(event) => onChange({ minCpc: event.target.value })}
              placeholder="0.00"
              className="input input-sm tnum"
            />
          </div>
          {featureOptions.length > 0 ? (
            <div>
              <label className="label" htmlFor="kw-filter-feature">
                {t('SERP feature')}
              </label>
              <select id="kw-filter-feature" value={filters.feature} onChange={(event) => onChange({ feature: event.target.value })} className="input input-sm pr-7">
                <option value="">{t('Any feature')}</option>
                {featureOptions.map((feature) => (
                  <option key={feature} value={feature}>
                    {featureLabel(feature)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-ink-2">
              <button
                type="button"
                role="switch"
                aria-checked={filters.questionsOnly}
                onClick={() => onChange({ questionsOnly: !filters.questionsOnly })}
                className={`focus-ring relative h-5 w-9 rounded-full transition ${filters.questionsOnly ? 'bg-contrast' : 'bg-line-strong'}`}
              >
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-contrast-text shadow-sm transition ${filters.questionsOnly ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
              {t('Questions only')}
              <span className="font-normal text-muted-2">({t('what, how, why, can…')})</span>
            </label>
            <span className="text-[11.5px] text-muted">
              {t('Showing')} <span className="font-semibold text-ink tnum">{resultCount.toLocaleString()}</span> {t('of')} {totalCount.toLocaleString()} {t('loaded ideas')}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function useFilteredRows(rows: KeywordRow[], filters: KeywordFiltersState): KeywordRow[] {
  return useMemo(() => filterKeywordRows(rows, filters), [rows, filters]);
}
