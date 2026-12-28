import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  Columns3,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { KeywordRow } from '../../shared/types';
import { Sparkline } from './Sparkline';
import { IntentBadge } from './IntentBadge';
import { SerpFeatureChips } from './SerpFeatureChips';
import { formatCompact, formatNumber, kdInfo } from '../lib/format';
import {
  clampColumnWidth,
  DEFAULT_COLUMN_WIDTHS,
  defaultKeywordTableLayout,
  KEYWORD_COLUMN_LABELS,
  loadKeywordTableLayout,
  moveKeywordColumn,
  saveKeywordTableLayout,
  type KeywordColumnId,
  type KeywordTableLayout,
} from '../lib/tableLayout';
import { useI18n } from '../i18n/I18nProvider';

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
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [layout, setLayout] = useState<KeywordTableLayout>(() => loadKeywordTableLayout());
  const [columnsOpen, setColumnsOpen] = useState(false);
  const columnsMenuRef = useRef<HTMLDivElement>(null);
  const resizeRef = useRef<{ id: KeywordColumnId; startX: number; startWidth: number } | null>(null);
  const customizable = !compact;
  const hasExtra = Boolean(extraColumn);

  const availableColumns = useMemo<KeywordColumnId[]>(() => {
    const columns: KeywordColumnId[] = ['keyword'];
    if (hasExtra) columns.push('extra');
    columns.push('intent', 'volume', 'kd', 'cpc', 'competition', 'trend');
    if (!hideFeatures) columns.push('serpFeatures');
    columns.push('actions');
    return columns;
  }, [hasExtra, hideFeatures]);

  const orderedColumns = useMemo<KeywordColumnId[]>(() => {
    const availableSet = new Set(availableColumns);
    const ordered = layout.order.filter((column) => availableSet.has(column));
    for (const column of availableColumns) {
      if (!ordered.includes(column)) ordered.push(column);
    }
    return ordered;
  }, [layout.order, availableColumns]);

  useEffect(() => {
    const timer = window.setTimeout(() => saveKeywordTableLayout(layout), 120);
    return () => window.clearTimeout(timer);
  }, [layout]);

  useEffect(() => {
    if (!columnsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (columnsMenuRef.current && !columnsMenuRef.current.contains(event.target as Node)) {
        setColumnsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setColumnsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [columnsOpen]);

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

  const widthFor = (id: KeywordColumnId): number => layout.widths[id] ?? DEFAULT_COLUMN_WIDTHS[id];
  const columnLabel = (id: KeywordColumnId): string =>
    id === 'extra' ? extraColumn?.header || t(KEYWORD_COLUMN_LABELS.extra) : t(KEYWORD_COLUMN_LABELS[id]);

  const setColumnWidth = (id: KeywordColumnId, width: number) => {
    setLayout((previous) => ({
      ...previous,
      widths: { ...previous.widths, [id]: clampColumnWidth(id, width) },
    }));
  };

  const startResize = (id: KeywordColumnId, event: React.PointerEvent<HTMLElement>) => {
    if (!customizable) return;
    event.preventDefault();
    event.stopPropagation();
    const startWidth = widthFor(id);
    resizeRef.current = { id, startX: event.clientX, startWidth };
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (moveEvent: PointerEvent) => {
      const current = resizeRef.current;
      if (!current) return;
      setColumnWidth(current.id, current.startWidth + (moveEvent.clientX - current.startX));
    };
    const onUp = () => {
      resizeRef.current = null;
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const onResizeKeyDown = (id: KeywordColumnId, event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setColumnWidth(id, widthFor(id) + (event.key === 'ArrowRight' ? 16 : -16));
  };

  const moveColumn = (id: KeywordColumnId, direction: -1 | 1) => {
    setLayout((previous) => ({
      ...previous,
      order: moveKeywordColumn(previous.order, availableColumns, id, direction),
    }));
  };

  const resetLayout = () => {
    setLayout(defaultKeywordTableLayout());
  };

  const selectColWidth = selectable ? 38 : 18;
  const tableWidth = selectColWidth + orderedColumns.reduce((sum, id) => sum + widthFor(id), 0);

  if (!rows.length) {
    return <>{emptyState || <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center text-[13px] text-muted">{t('No keywords to show.')}</div>}</>;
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

  const headerCell = (id: KeywordColumnId) => {
    switch (id) {
      case 'keyword':
        return <SortHeader label={t('Keyword')} sortKey="keyword" />;
      case 'extra':
        return (
          <span className="inline-flex items-center text-[11.5px] font-semibold text-muted" title={extraColumn?.headerTitle}>
            {columnLabel(id)}
          </span>
        );
      case 'intent':
        return <SortHeader label={t('Intent')} sortKey="intent" />;
      case 'volume':
        return <SortHeader label={t('Volume')} sortKey="volume" align="right" title={t('Average monthly searches (last 12 months)')} />;
      case 'kd':
        return <SortHeader label={t('KD')} sortKey="kd" align="right" title={t('Keyword Difficulty, 0–100')} />;
      case 'cpc':
        return <SortHeader label={t('CPC')} sortKey="cpc" align="right" title={t('Average cost per click, USD')} />;
      case 'competition':
        return <SortHeader label={t('Comp.')} sortKey="competition" align="right" title={t('Paid search competition (0–1)')} />;
      case 'trend':
        return <SortHeader label={t('Trend')} sortKey="trend" title={t('12-month volume trend and year-over-year change')} />;
      case 'serpFeatures':
        return <span className="text-[11.5px] font-semibold text-muted">{t('SERP features')}</span>;
      case 'actions':
        return <span className="block text-right text-[11.5px] font-semibold text-muted">{t('Actions')}</span>;
      default:
        return null;
    }
  };

  const headerClass = (id: KeywordColumnId): string => {
    switch (id) {
      case 'keyword':
        return 'px-2.5 py-3 text-left';
      case 'extra':
        return 'whitespace-nowrap px-2.5 py-3 text-left';
      case 'intent':
        return 'px-2.5 py-3 text-left';
      case 'volume':
        return 'whitespace-nowrap px-2.5 py-3 text-right';
      case 'kd':
        return 'whitespace-nowrap px-2 py-3 text-right';
      case 'cpc':
        return 'whitespace-nowrap px-2.5 py-3 text-right';
      case 'competition':
        return 'whitespace-nowrap px-2.5 py-3 text-right';
      case 'trend':
        return 'px-2.5 py-3 text-left';
      case 'serpFeatures':
        return 'px-2.5 py-3 text-left';
      case 'actions':
        return 'whitespace-nowrap py-3 pl-2 pr-2 text-right';
      default:
        return 'px-2.5 py-3';
    }
  };

  return (
    <div>
      {customizable ? (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="text-[10.5px] text-muted-2">{t('Keyword text wraps in full. Drag column edges to resize.')}</span>
          <div ref={columnsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setColumnsOpen((value) => !value)}
              aria-haspopup="dialog"
              aria-expanded={columnsOpen}
              className="focus-ring inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[11px] font-medium text-muted transition hover:border-ink/25 hover:text-ink"
            >
              <Columns3 size={12} /> Columns
            </button>
            {columnsOpen ? (
              <div
                role="dialog"
                aria-label={t('Column settings')}
                className="absolute right-0 top-full z-40 mt-1.5 w-[252px] rounded-2xl border border-line bg-surface p-2.5 shadow-[var(--shadow-pop)]"
              >
                <div className="flex items-center justify-between px-1.5 pb-2">
                  <span className="text-[11.5px] font-semibold text-ink">{t('Column order')}</span>
                  <button
                    type="button"
                    onClick={resetLayout}
                    className="focus-ring inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted transition hover:bg-surface-2 hover:text-ink"
                    title={t('Reset column order and widths')}
                  >
                    <RotateCcw size={11} /> Reset
                  </button>
                </div>
                <div className="space-y-0.5">
                  {orderedColumns.map((id, index) => (
                    <div key={id} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[12px] text-ink-2 hover:bg-surface-2">
                      <span className="truncate">{columnLabel(id)}</span>
                      <span className="flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={t('Move {column} column up', { column: columnLabel(id) })}
                          title={t('Move up')}
                          disabled={index === 0}
                          onClick={() => moveColumn(id, -1)}
                          className="focus-ring grid h-6 w-6 place-items-center rounded-md text-muted transition hover:bg-surface hover:text-ink disabled:opacity-30"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          aria-label={t('Move {column} column down', { column: columnLabel(id) })}
                          title={t('Move down')}
                          disabled={index === orderedColumns.length - 1}
                          onClick={() => moveColumn(id, 1)}
                          className="focus-ring grid h-6 w-6 place-items-center rounded-md text-muted transition hover:bg-surface hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 border-t border-line/70 px-1.5 pt-2 text-[10.5px] leading-relaxed text-muted-2">
                  {t('Drag the edge of any column header to change its width.')}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="scroll-thin overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="text-left" style={{ width: tableWidth, minWidth: tableWidth, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: selectColWidth }} />
            {orderedColumns.map((id) => (
              <col key={id} style={{ width: widthFor(id) }} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-line bg-surface-2/75 text-[11.5px]">
              {selectable ? (
                <th className="w-[38px] py-3 pl-3 pr-1">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={t('Select all keywords on this page')}
                    checked={allPageSelected}
                    onChange={(event) => onTogglePage?.(pageRows, event.target.checked)}
                    className="h-3.5 w-3.5 cursor-pointer rounded border-line-strong accent-[var(--color-lime)]"
                  />
                </th>
              ) : (
                <th className="w-[18px]" />
              )}
              {orderedColumns.map((id) => (
                <th
                  key={id}
                  className={`relative border-r border-line/50 last:border-r-0 ${headerClass(id)}`}
                >
                  {headerCell(id)}
                  {customizable ? (
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={t('Resize {column} column', { column: columnLabel(id) })}
                      title={t('Drag to resize column')}
                      tabIndex={0}
                      onPointerDown={(event) => startResize(id, event)}
                      onKeyDown={(event) => onResizeKeyDown(id, event)}
                      className="group/resize absolute -right-1 top-0 z-10 flex h-full w-2 cursor-col-resize touch-none items-center justify-center focus:outline-none"
                    >
                      <span className="h-5 w-px rounded-full bg-line-strong/80 opacity-0 transition group-hover/resize:opacity-100 group-focus/resize:opacity-100" />
                    </span>
                  ) : null}
                </th>
              ))}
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
                  {orderedColumns.map((id) => {
                    switch (id) {
                      case 'keyword':
                        return (
                          <td key={id} className="whitespace-normal px-2.5 py-3 align-top">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onOpen(row);
                              }}
                              className="focus-ring block w-full whitespace-normal break-words rounded text-left text-[13.5px] font-semibold tracking-[-0.01em] text-ink decoration-line-strong underline-offset-4 transition [overflow-wrap:anywhere] group-hover:underline"
                              title={row.keyword}
                            >
                              {row.keyword}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-muted-2">
                              {isQuestion(row.keyword) ? (
                                <span className="inline-flex items-center gap-0.5" title={t('Question keyword')}>
                                  <CircleHelp size={10.5} /> question
                                </span>
                              ) : null}
                              {showCachedDot && cached ? (
                                <span className="inline-flex items-center gap-1" title={t('Served from local cache — no API charge')}>
                                  <span className="h-1.5 w-1.5 rounded-full bg-good" /> cached
                                </span>
                              ) : null}
                              {row.coreKeyword && row.coreKeyword !== row.keyword ? (
                                <span className="break-words [overflow-wrap:anywhere]" title={`Core keyword: ${row.coreKeyword}`}>
                                  core: {row.coreKeyword}
                                </span>
                              ) : null}
                            </div>
                          </td>
                        );
                      case 'extra':
                        return (
                          <td key={id} className="whitespace-nowrap px-2.5 py-3 align-top" onClick={(event) => event.stopPropagation()}>
                            {extraColumn?.render(row)}
                          </td>
                        );
                      case 'intent':
                        return (
                          <td key={id} className="whitespace-nowrap px-2.5 py-3 align-top">
                            <IntentBadge intent={row.intent} size="sm" />
                          </td>
                        );
                      case 'volume':
                        return (
                          <td key={id} className="whitespace-nowrap px-2.5 py-3 text-right align-top" title={row.volume !== null ? `${formatNumber(row.volume)} searches / month` : undefined}>
                            <span className="text-[13.5px] font-semibold text-ink tnum">{formatCompact(row.volume)}</span>
                          </td>
                        );
                      case 'kd':
                        return (
                          <td key={id} className="whitespace-nowrap px-2 py-3 text-right align-top">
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
                        );
                      case 'cpc':
                        return (
                          <td key={id} className="whitespace-nowrap px-2.5 py-3 text-right align-top">
                            <span className="text-[13px] font-medium text-ink tnum">{row.cpc === null ? '—' : `$${row.cpc.toFixed(2)}`}</span>
                          </td>
                        );
                      case 'competition':
                        return (
                          <td key={id} className="whitespace-nowrap px-2.5 py-3 text-right align-top">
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
                        );
                      case 'trend':
                        return (
                          <td key={id} className="px-2.5 py-3 align-top">
                            <div
                              className="flex flex-wrap items-center gap-1.5"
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
                        );
                      case 'serpFeatures':
                        return (
                          <td key={id} className="px-2 py-3 align-top">
                            <SerpFeatureChips features={row.serpFeatures} size="sm" />
                          </td>
                        );
                      case 'actions':
                        return (
                          <td key={id} className="whitespace-nowrap py-3 pl-2 pr-2 text-right align-top" onClick={(event) => event.stopPropagation()}>
                            <div className="inline-flex items-center gap-1">
                              {onAdd ? (
                                <button
                                  type="button"
                                  onClick={() => onAdd(row)}
                                  className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-lime hover:text-on-accent"
                                  title={t('Add to keyword list')}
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
                                  title={t('Remove from list')}
                                  aria-label={`Remove ${row.keyword} from list`}
                                >
                                  <X size={15} strokeWidth={2.2} />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => onOpen(row)}
                                className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-lime hover:text-on-accent"
                                title={t('Open keyword overview')}
                                aria-label={`Explore ${row.keyword}`}
                              >
                                <ArrowUpRight size={15} strokeWidth={2.2} />
                              </button>
                            </div>
                          </td>
                        );
                      default:
                        return null;
                    }
                  })}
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
              aria-label={t('Previous page')}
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
              aria-label={t('Next page')}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
