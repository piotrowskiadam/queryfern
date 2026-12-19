import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronLeft, ChevronRight, ChevronsUpDown, CircleHelp, Plus, X } from 'lucide-react';
import type { KeywordRow } from '../../shared/types';
import { Sparkline } from './Sparkline';
import { IntentBadge } from './IntentBadge';
import { SerpFeatureChips } from './SerpFeatureChips';
import { formatCompact, formatNumber, kdInfo } from '../lib/format';

export type KeywordSortKey = 'keyword' | 'volume' | 'kd' | 'cpc' | 'competition' | 'intent' | 'trend';

export interface KeywordSortState {
  key: KeywordSortKey;
  dir: 'asc' | 'desc';
}

export interface KeywordTableExtraColumn {
  header: string;
  headerTitle?: string;
  render: (row: KeywordRow) => React.ReactNode;
}

interface KeywordTableProps {
  rows: KeywordRow[];
  extraColumn?: KeywordTableExtraColumn;
  selected?: Set<string>;
  onToggleSelect?: (keyword: string) => void;
  onTogglePage?: (rows: KeywordRow[], select: boolean) => void;
  onOpen: (row: KeywordRow) => void;
  onAdd?: (row: KeywordRow) => void;
  onRemove?: (row: KeywordRow) => void;
  sort?: KeywordSortState;
  onSortChange?: (next: KeywordSortState) => void;
  emptyState?: React.ReactNode;
  initialPageSize?: number;
  hideFeatures?: boolean;
  showCachedDot?: boolean;
  rowNoun?: string;
  compact?: boolean;
}

const DEFAULT_SORT: KeywordSortState = { key: 'volume', dir: 'desc' };

function compareRows(a: KeywordRow, b: KeywordRow, key: KeywordSortKey): number {
  switch (key) {
    case 'keyword':
      return a.keyword.localeCompare(b.keyword);
    case 'intent':
      return (a.intent || '').localeCompare(b.intent || '');
    case 'trend':
      return (a.trendYearly ?? -Infinity) - (b.trendYearly ?? -Infinity);
    case 'volume':
      return (a.volume ?? -Infinity) - (b.volume ?? -Infinity);
    case 'kd':
      return (a.kd ?? -Infinity) - (b.kd ?? -Infinity);
    case 'cpc':
      return (a.cpc ?? -Infinity) - (b.cpc ?? -Infinity);
    case 'competition':
      return (a.competition ?? -Infinity) - (b.competition ?? -Infinity);
    default:
      return 0;
  }
}

function isQuestion(keyword: string): boolean {
  return /^(what|how|why|when|where|who|which|can|is|are|do|does|did|should|will|would|could)\b/i.test(keyword.trim()) || keyword.trim().endsWith('?');
}

export function KeywordTable({
  rows,
  extraColumn,
  selected,
  onToggleSelect,
  onTogglePage,
  onOpen,
  onAdd,
  onRemove,
  sort = DEFAULT_SORT,
  onSortChange,
  emptyState,
  initialPageSize = 25,
  hideFeatures = false,
  showCachedDot = false,
  rowNoun = 'keywords',
  compact = false,
}: KeywordTableProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const result = compareRows(a, b, sort.key);
      if (result !== 0) return sort.dir === 'asc' ? result : -result;
      return (b.volume ?? -1) - (a.volume ?? -1) || a.keyword.localeCompare(b.keyword);
    });
    return copy;
  }, [rows, sort.key, sort.dir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [rows, sort.key, sort.dir, pageSize]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const safePage = Math.min(page, pageCount);
  const pageRows = compact ? sorted : sorted.slice((safePage - 1) * pageSize, safePage * pageSize);
  const selectable = Boolean(selected && onToggleSelect);
  const pageSelectedCount = selectable ? pageRows.filter((row) => selected!.has(row.keyword)).length : 0;
  const allPageSelected = pageRows.length > 0 && pageSelectedCount === pageRows.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = pageSelectedCount > 0 && !allPageSelected;
    }
  }, [pageSelectedCount, allPageSelected]);

  if (!rows.length) {
    return <>{emptyState || <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center text-[13px] text-muted">No keywords to show.</div>}</>;
  }

  const toggleSort = (key: KeywordSortKey) => {
    if (!onSortChange) return;
    if (sort.key === key) onSortChange({ key, dir: sort.dir === 'desc' ? 'asc' : 'desc' });
    else onSortChange({ key, dir: key === 'keyword' || key === 'intent' ? 'asc' : 'desc' });
  };

  const SortHeader = ({ label, sortKey, align = 'left', title }: { label: string; sortKey: KeywordSortKey; align?: 'left' | 'right'; title?: string }) => {
    const active = sort.key === sortKey;
    const Icon = active ? (sort.dir === 'desc' ? ArrowDown : ArrowUp) : ChevronsUpDown;
    if (!onSortChange) {
      return (
        <span className={`inline-flex items-center gap-1 ${align === 'right' ? 'justify-end' : ''}`} title={title}>
          {label}
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => toggleSort(sortKey)}
        title={title || `Sort by ${label.toLowerCase()}`}
        className={`focus-ring group inline-flex items-center gap-1 rounded-md text-[11.5px] font-semibold transition hover:text-ink ${align === 'right' ? 'justify-end' : ''} ${
          active ? 'text-ink' : 'text-muted'
        }`}
      >
        {label}
        <Icon size={12} strokeWidth={2.2} className={active ? 'text-ink' : 'text-muted-2 opacity-60 group-hover:opacity-100'} />
      </button>
    );
  };

  return (
    <div>
      <div className="scroll-thin overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className={`w-full text-left ${hideFeatures ? 'min-w-[860px]' : 'min-w-[1100px]'}`}>
          <thead>
            <tr className="border-b border-line bg-surface-2/75 text-[11.5px]">
              {selectable ? (
                <th className="w-[38px] py-3 pl-3 pr-1">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label="Select all keywords on this page"
                    checked={allPageSelected}
                    onChange={(event) => onTogglePage?.(pageRows, event.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer rounded border-line-strong accent-[var(--color-lime)]"
                  />
                </th>
              ) : (
                <th className="w-[18px]" />
              )}
              <th className="px-2.5 py-3">
                <SortHeader label="Keyword" sortKey="keyword" />
              </th>
              {extraColumn ? (
                <th className="w-[92px] min-w-[86px] px-2.5 py-3" title={extraColumn.headerTitle}>
                  <span className="inline-flex items-center text-[11.5px] font-semibold text-muted">{extraColumn.header}</span>
                </th>
              ) : null}
              <th className="w-[108px] min-w-[104px] px-2.5 py-3">
                <SortHeader label="Intent" sortKey="intent" />
              </th>
              <th className="w-[72px] px-2.5 py-3 text-right">
                <SortHeader label="Volume" sortKey="volume" align="right" title="Average monthly searches (last 12 months)" />
              </th>
              <th className="w-[52px] px-2 py-3 text-right">
                <SortHeader label="KD" sortKey="kd" align="right" title="Keyword Difficulty, 0–100" />
              </th>
              <th className="w-[64px] px-2.5 py-3 text-right">
                <SortHeader label="CPC" sortKey="cpc" align="right" title="Average cost per click, USD" />
              </th>
              <th className="w-[66px] px-2.5 py-3 text-right">
                <SortHeader label="Comp." sortKey="competition" align="right" title="Paid search competition (0–1)" />
              </th>
              <th className="w-[140px] min-w-[132px] px-2.5 py-3">
                <SortHeader label="Trend" sortKey="trend" title="12-month volume trend and year-over-year change" />
              </th>
              {!hideFeatures ? (
                <th className={`${extraColumn ? 'w-[196px] min-w-[196px]' : 'w-[236px] min-w-[236px]'} px-2 py-3`}>
                  <span className="text-[11.5px] font-semibold text-muted">SERP features</span>
                </th>
              ) : null}
              <th className="w-[82px] px-2 py-3 pr-3 text-right">
                <span className="text-[11.5px] font-semibold text-muted">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => {
              const isSelected = Boolean(selected?.has(row.keyword));
              const kd = kdInfo(row.kd);
              const cached = (row as KeywordRow & { cached?: boolean }).cached;
              return (
                <tr
                  key={row.keyword}
                  onClick={() => onOpen(row)}
                  className={`group cursor-pointer border-b border-line/70 transition last:border-b-0 ${
                    isSelected ? 'bg-lime/[0.16] hover:bg-lime/[0.22]' : 'hover:bg-row-hover'
                  }`}
                >
                  {selectable ? (
                    <td className="py-3 pl-3 pr-1 align-top" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.keyword}`}
                        checked={isSelected}
                        onChange={() => onToggleSelect?.(row.keyword)}
                        className="mt-1 h-3.5 w-3.5 cursor-pointer rounded border-line-strong accent-[var(--color-lime)]"
                      />
                    </td>
                  ) : (
                    <td />
                  )}
                  <td className={`${extraColumn ? 'max-w-[190px]' : 'max-w-[236px]'} px-2.5 py-3 align-top`}>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(row);
                      }}
                      className="focus-ring block max-w-full truncate rounded text-left text-[13.5px] font-semibold tracking-[-0.01em] text-ink decoration-line-strong underline-offset-4 transition group-hover:underline"
                      title={row.keyword}
                    >
                      {row.keyword}
                    </button>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted-2">
                      {isQuestion(row.keyword) ? (
                        <span className="inline-flex items-center gap-0.5" title="Question keyword">
                          <CircleHelp size={10.5} /> question
                        </span>
                      ) : null}
                      {showCachedDot && cached ? (
                        <span className="inline-flex items-center gap-1" title="Served from local cache — no API charge">
                          <span className="h-1.5 w-1.5 rounded-full bg-good" /> cached
                        </span>
                      ) : null}
                      {row.coreKeyword && row.coreKeyword !== row.keyword ? (
                        <span className="truncate" title={`Core keyword: ${row.coreKeyword}`}>
                          core: {row.coreKeyword}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  {extraColumn ? (
                    <td className="whitespace-nowrap px-2.5 py-3 align-top" onClick={(event) => event.stopPropagation()}>
                      {extraColumn.render(row)}
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap px-2.5 py-3 align-top">
                    <IntentBadge intent={row.intent} size="sm" />
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-3 text-right align-top" title={row.volume !== null ? `${formatNumber(row.volume)} searches / month` : undefined}>
                    <span className="text-[13.5px] font-semibold text-ink tnum">{formatCompact(row.volume)}</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 text-right align-top">
                    {row.kd === null ? (
                      <span className="text-[12.5px] text-muted-2">—</span>
                    ) : (
                      <span
                        className="inline-flex h-6 min-w-[34px] items-center justify-center rounded-lg px-1.5 text-[12px] font-bold tnum"
                        style={{ color: kd.color, background: kd.soft }}
                        title={`${kd.label} — ${kd.description}`}
                      >
                        {row.kd}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-3 text-right align-top">
                    <span className="text-[13px] font-medium text-ink tnum">{row.cpc === null ? '—' : `$${row.cpc.toFixed(2)}`}</span>
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-3 text-right align-top">
                    {row.competition === null ? (
                      <span className="text-[12.5px] text-muted-2">—</span>
                    ) : (
                      <>
                        <div className="text-[13px] font-medium text-ink tnum" title={`Competition index ${row.competition.toFixed(2)} (0–1)`}>
                          {row.competition.toFixed(2)}
                        </div>
                        <div className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-muted-2">{row.competitionLevel || '—'}</div>
                      </>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-3 align-top">
                    <div
                      className="flex items-center gap-1.5"
                      title={`Monthly: ${row.trendMonthly ?? '—'}% · Quarterly: ${row.trendQuarterly ?? '—'}% · Yearly: ${row.trendYearly ?? '—'}%`}
                    >
                      <Sparkline points={row.monthly} width={62} height={26} />
                      {row.trendYearly !== null ? (
                        <span className={`text-[11px] font-semibold tnum ${row.trendYearly >= 0 ? 'text-good' : 'text-bad'}`}>
                          {row.trendYearly >= 0 ? '+' : ''}
                          {formatNumber(row.trendYearly)}%
                        </span>
                      ) : null}
                    </div>
                  </td>
                  {!hideFeatures ? (
                    <td className="px-2 py-3 align-top">
                      <div className={extraColumn ? 'w-[180px] min-w-[180px]' : 'w-[220px] min-w-[220px]'}>
                        <SerpFeatureChips features={row.serpFeatures} size="sm" />
                      </div>
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap px-2 py-3 pr-3 text-right align-top" onClick={(event) => event.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      {onAdd ? (
                        <button
                          type="button"
                          onClick={() => onAdd(row)}
                          className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-lime hover:text-on-accent"
                          title="Add to keyword list"
                          aria-label={`Add ${row.keyword} to a list`}
                        >
                          <Plus size={15} strokeWidth={2.2} />
                        </button>
                      ) : null}
                      {onRemove ? (
                        <button
                          type="button"
                          onClick={() => onRemove(row)}
                          className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger-hover hover:text-bad"
                          title="Remove from list"
                          aria-label={`Remove ${row.keyword} from list`}
                        >
                          <X size={15} strokeWidth={2.2} />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onOpen(row)}
                        className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-lime hover:text-on-accent"
                        title="Open keyword overview"
                        aria-label={`Explore ${row.keyword}`}
                      >
                        <ArrowUpRight size={15} strokeWidth={2.2} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className={`mt-3 flex flex-wrap items-center justify-between gap-3 px-1 ${compact ? 'hidden' : ''}`}>
        <div className="text-[11.5px] text-muted">
          Showing <span className="font-semibold text-ink tnum">{(safePage - 1) * pageSize + 1}</span>–
          <span className="font-semibold text-ink tnum">{Math.min(safePage * pageSize, sorted.length)}</span> of{' '}
          <span className="font-semibold text-ink tnum">{sorted.length.toLocaleString()}</span> {rowNoun}
        </div>
        <div className="flex items-center gap-2">
          <label className="hidden items-center gap-1.5 text-[11.5px] text-muted sm:flex">
            Rows
            <select
              value={pageSize}
              onChange={(event) => setPageSize(Number(event.target.value))}
              className="h-7 rounded-lg border border-line bg-surface px-1.5 text-[11.5px] font-medium text-ink outline-none focus:border-ink"
            >
              {[25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={safePage <= 1}
              className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-line-strong disabled:opacity-35"
              aria-label="Previous page"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="min-w-[76px] text-center font-mono text-[11px] text-muted">
              {safePage} / {pageCount}
            </span>
            <button
              type="button"
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              disabled={safePage >= pageCount}
              className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-line-strong disabled:opacity-35"
              aria-label="Next page"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
