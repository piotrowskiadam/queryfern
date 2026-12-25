import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Copy,
  Download,
  FolderPlus,
  Globe2,
  ListPlus,
  Pencil,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type { BulkOverviewResponse, KeywordList, KeywordRow, LocationOption } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { useLocations, useRefreshControl } from '../lib/hooks';
import { getMarketPrefs, saveMarketPrefs } from '../lib/recent';
import { formatCompact, formatCost, formatCurrency, formatNumber, formatRelative, kdInfo } from '../lib/format';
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
import { LocationSelect } from '../components/LocationSelect';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { parseBulkInput } from '../lib/keywords';
import { downloadCsv } from '../lib/format';
import { exportKeywordsCsv, summarizeCsv } from '../lib/exportRows';
import { copyKeywordsTable } from '../lib/clipboard';
import { positionBadgeStyle } from '../lib/domains';

const FALLBACK_US: LocationOption = {
  code: 2840,
  name: 'United States',
  iso: 'US',
  languages: [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
  ],
};

/* ------------------------------ modals ------------------------------ */

function AddKeywordsModal({
  open,
  onClose,
  list,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  list: KeywordList;
  onAdded: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const parsed = useMemo(() => parseBulkInput(text, 100), [text]);

  useEffect(() => {
    if (open) setText('');
  }, [open]);

  const mutation = useMutation({
    mutationFn: () => api.addToList(list.id, parsed.keywords),
    onSuccess: (data) => {
      queryClient.setQueryData(['list', list.id], { list: data.list });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      toast(`Added keyword${parsed.keywords.length === 1 ? '' : 's'} to “${list.name}”.`, 'success');
      onAdded();
      onClose();
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : 'Could not add keywords.', 'error'),
  });

  const remaining = 100 - list.keywords.length;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add keywords to this list"
      description={`Paste keywords one per line or comma-separated. ${remaining} slot${remaining === 1 ? '' : 's'} left in “${list.name}”.`}
      size="lg"
      breadcrumb="Keyword list"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!parsed.keywords.length || mutation.isPending} onClick={() => mutation.mutate()}>
            <ListPlus size={16} />
            {mutation.isPending ? 'Adding…' : `Add ${parsed.keywords.length || ''} keyword${parsed.keywords.length === 1 ? '' : 's'}`}
          </button>
        </>
      }
    >
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={8}
        spellCheck={false}
        aria-label="Keywords to add, one per line"
        placeholder={'keyword research\nseo keyword research tool\nhow to do keyword research'}
        className="scroll-thin w-full resize-y rounded-2xl border border-line bg-input-bg px-4 py-3.5 text-[14px] leading-relaxed text-ink outline-none transition placeholder:text-muted-2 focus:border-ink focus:ring-[3px] focus:ring-ink/8"
      />
      <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
        Duplicates are skipped automatically. Adding keywords does not fetch metrics — you choose when to load them.
      </p>
    </Modal>
  );
}

function EditListModal({
  open,
  onClose,
  list,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  list: KeywordList;
  onSaved?: (list: KeywordList) => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState(list.name);
  const [description, setDescription] = useState(list.description);
  const [targetDomain, setTargetDomain] = useState(list.targetDomain || '');

  useEffect(() => {
    if (open) {
      setName(list.name);
      setDescription(list.description);
      setTargetDomain(list.targetDomain || '');
    }
  }, [open, list.name, list.description, list.targetDomain]);

  const mutation = useMutation({
    mutationFn: () => api.updateList(list.id, { name, description, targetDomain: targetDomain.trim() }),
    onSuccess: (data) => {
      queryClient.setQueryData(['list', list.id], { list: data.list });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      toast('List details updated.', 'success');
      onSaved?.(data.list);
      onClose();
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : 'Could not update the list.', 'error'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit list details"
      breadcrumb="Keyword list"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!name.trim() || mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="edit-list-name">
            List name
          </label>
          <input id="edit-list-name" className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="edit-list-description">
            Description <span className="font-normal text-muted-2">(optional)</span>
          </label>
          <input id="edit-list-description" className="input" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} placeholder="What is this list for?" />
        </div>
        <div>
          <label className="label" htmlFor="edit-list-domain">
            Tracked domain <span className="font-normal text-muted-2">(optional)</span>
          </label>
          <input
            id="edit-list-domain"
            className="input"
            value={targetDomain}
            onChange={(event) => setTargetDomain(event.target.value)}
            placeholder="https://yourdomain.com/"
            spellCheck={false}
            autoComplete="off"
          />
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Enter a domain or full URL. Queryfern checks this domain&apos;s organic positions for the list (subdomains included) and highlights its results in SERP overview. Leave empty to stop tracking.
          </p>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------ page -------------------------------- */

export function ListDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const listQuery = useQuery({
    queryKey: ['list', id],
    queryFn: () => api.list(id),
    enabled: Boolean(id),
    retry: false,
  });
  const list = listQuery.data?.list;

  const locationsQuery = useLocations();
  const locations = locationsQuery.data?.locations || [FALLBACK_US];
  const prefs = getMarketPrefs();
  const [locCode, setLocCode] = useState(prefs.locationCode);
  const [langCode, setLangCode] = useState(prefs.languageCode);
  const activeLocation = locations.find((entry) => entry.code === locCode) || locations[0] || FALLBACK_US;
  const activeLanguage = activeLocation.languages.some((entry) => entry.code === langCode)
    ? langCode
    : activeLocation.languages.find((entry) => entry.code === 'en')?.code || activeLocation.languages[0]?.code || 'en';
  const locationName = activeLocation.name;

  const [metricsLoaded, setMetricsLoaded] = useState(false);
  const refreshCtl = useRefreshControl();
  const positionsRefresh = useRefreshControl();
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);
  const [filters, setFilters] = useState<KeywordFiltersState>(DEFAULT_KEYWORD_FILTERS);
  const [sort, setSort] = useState<KeywordSortState>({ key: 'volume', dir: 'desc' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const keywords = list?.keywords || [];
  const keywordsKey = keywords.join('\n');

  useEffect(() => {
    setMetricsLoaded(false);
    setFilters(DEFAULT_KEYWORD_FILTERS);
    setSort({ key: 'volume', dir: 'desc' });
    setSelected(new Set());
  }, [id]);

  const metricsQ = useQuery({
    queryKey: ['list-metrics', id, keywordsKey, locCode, activeLanguage, refreshCtl.nonce],
    queryFn: async () => {
      const force = refreshCtl.consumeForce();
      return api.bulkOverview({ keywords, location: locCode, language: activeLanguage, refresh: force });
    },
    enabled: metricsLoaded && keywords.length > 0,
    placeholderData: (previousData, previousQuery) => {
      const key = previousQuery?.queryKey as unknown[] | undefined;
      if (key && key[1] === id && key[3] === keywordsKey && key[4] === locCode && key[5] === activeLanguage) return previousData;
      return undefined;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  const targetDomain = list?.targetDomain || null;
  const positionsQ = useQuery({
    queryKey: ['list-positions', id, targetDomain || '', keywordsKey, locCode, activeLanguage, positionsRefresh.nonce],
    queryFn: async () => {
      const force = positionsRefresh.consumeForce();
      return api.listPositions(id, { location: locCode, language: activeLanguage, refresh: force });
    },
    enabled: metricsLoaded && Boolean(targetDomain) && keywords.length > 0,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const data: BulkOverviewResponse | undefined = metricsQ.data;
  const rows: KeywordRow[] = data?.rows || [];
  const positionsByKeyword = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const item of positionsQ.data?.items || []) map.set(item.keyword.toLowerCase(), item.position);
    return map;
  }, [positionsQ.data]);
  const filtered = useFilteredRows(rows, filters);
  const featureOptions = useMemo(() => collectFeatureOptions(rows), [rows]);
  const selectedVisible = useMemo(() => filtered.filter((row) => selected.has(row.keyword)), [filtered, selected]);
  const summary = useMemo(() => summarizeCsv(rows), [rows]);
  const cheapest = useMemo(() => {
    const withKd = rows.filter((row) => row.kd !== null);
    if (!withKd.length) return null;
    return [...withKd].sort((a, b) => (a.kd ?? 100) - (b.kd ?? 100) || (b.volume ?? 0) - (a.volume ?? 0))[0];
  }, [rows]);

  const changeMarket = (nextLoc: number, nextLang: string) => {
    saveMarketPrefs({ locationCode: nextLoc, languageCode: nextLang });
    setLocCode(nextLoc);
    setLangCode(nextLang);
    setMetricsLoaded(false);
    setFilters(DEFAULT_KEYWORD_FILTERS);
    setSort({ key: 'volume', dir: 'desc' });
    setSelected(new Set());
  };

  const removeMutation = useMutation({
    mutationFn: (keyword: string) => api.removeFromList(id, [keyword]),
    onSuccess: (result, keyword) => {
      queryClient.setQueryData(['list', id], { list: result.list });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      setSelected((current) => {
        const next = new Set(current);
        next.delete(keyword);
        return next;
      });
      toast(`Removed “${keyword}” from the list.`, 'success');
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : 'Could not remove the keyword.', 'error'),
  });

  const updateDomainMutation = useMutation({
    mutationFn: (value: string | null) => api.updateList(id, { targetDomain: value }),
    onSuccess: (result) => {
      queryClient.setQueryData(['list', id], { list: result.list });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      setMetricsLoaded(false);
      setFilters(DEFAULT_KEYWORD_FILTERS);
      setSort({ key: 'volume', dir: 'desc' });
      setSelected(new Set());
      setDomainInput('');
      setDomainError(null);
      toast(
        result.list.targetDomain
          ? `Now tracking ${result.list.targetDomain} on “${result.list.name}”. Load metrics to see positions.`
          : 'Domain tracking stopped for this list.',
        'success',
      );
    },
    onError: (error) => {
      const message = error instanceof ApiClientError ? error.message : 'Could not save the tracked domain.';
      setDomainError(message);
      toast(message, 'error');
    },
  });

  const handleSaveDomain = (event: React.FormEvent) => {
    event.preventDefault();
    if (!domainInput.trim()) return;
    setDomainError(null);
    updateDomainMutation.mutate(domainInput.trim());
  };

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteList(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      toast('Keyword list deleted.', 'success');
      navigate('/lists');
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : 'Could not delete the list.', 'error'),
  });

  const confirmDelete = () => {
    if (!list) return;
    const ok = window.confirm(`Delete “${list.name}”?\n\nThis removes the list and its ${list.keywords.length} saved keyword${list.keywords.length === 1 ? '' : 's'} from Queryfern. Cached metrics stay in the local cache.`);
    if (ok) deleteMutation.mutate();
  };

  const keywordParams = (keyword: string, includeTarget = true) => {
    const params = new URLSearchParams({ q: keyword, loc: String(locCode), lang: activeLanguage });
    if (includeTarget && targetDomain) params.set('target', targetDomain);
    return params;
  };

  const openKeyword = (row: KeywordRow) => {
    navigate(`/?${keywordParams(row.keyword).toString()}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExport = () => {
    if (!list) return;
    if (metricsLoaded && data && (selectedVisible.length || filtered.length)) {
      const exportRows = selectedVisible.length ? selectedVisible : filtered;
      exportKeywordsCsv(exportRows, `${list.name}-metrics-${locCode}`);
      toast(`Exported ${exportRows.length} keyword${exportRows.length === 1 ? '' : 's'} with metrics to CSV.`, 'success');
    } else {
      downloadCsv(`${list.name}-keywords`, ['Keyword'], keywords.map((keyword) => [keyword]));
      toast(`Exported ${keywords.length} saved keyword${keywords.length === 1 ? '' : 's'} to CSV.`, 'success');
    }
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

  const refreshMetrics = () => {
    const maxCost = keywords.length * 0.01212 + (targetDomain ? 0.01212 : 0);
    const ok = window.confirm(
      `Refresh metrics${targetDomain ? ` and ${targetDomain} positions` : ''} for all ${keywords.length} keywords live from DataForSEO?\n\nCached data is free; uncached keywords cost about $0.012 each${targetDomain ? ', plus about $0.012 for the domain-position check' : ''} (up to ${formatCost(maxCost)}).`,
    );
    if (!ok) return;
    refreshCtl.refresh();
    if (targetDomain) positionsRefresh.refresh();
  };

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

  if (listQuery.isLoading) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="skeleton h-4 w-28" />
        <div className="skeleton mt-5 h-10 w-80 rounded-xl" />
        <div className="skeleton mt-3 h-4 w-[420px]" />
        <div className="mt-8 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="skeleton h-10 w-full rounded-full" />
          ))}
        </div>
      </div>
    );
  }

  if (listQuery.isError || !list) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-8 sm:px-6 lg:px-8">
        <Link to="/lists" className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-[12.5px] font-semibold text-muted transition hover:text-ink">
          <ArrowLeft size={14} /> All keyword lists
        </Link>
        <div className="mt-5">
          <ErrorPanel error={listQuery.error || new Error('Keyword list not found.')} title="Could not open this keyword list" />
        </div>
        <Link to="/lists" className="btn btn-dark btn-sm mt-5">
          Back to lists
        </Link>
      </div>
    );
  }

  const estimatedCost = keywords.length * 0.01212 + (targetDomain ? 0.01212 : 0);
  const isInitialMetricsLoading = metricsLoaded && metricsQ.isLoading && !data;
  const metricsErrorWithoutData = metricsLoaded && metricsQ.isError && !data;
  const emptyTableState =
    rows.length === 0 ? (
      <div className="rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
        <h3 className="font-display text-[18px] font-semibold text-ink">No metrics returned</h3>
        <p className="mt-1.5 text-[12.5px] text-muted">DataForSEO did not return overview metrics for these keywords in {locationName}.</p>
        <button type="button" className="btn btn-ghost btn-sm mt-4" onClick={() => setMetricsLoaded(false)}>
          Back to saved keywords
        </button>
      </div>
    ) : (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
        <h3 className="font-display text-[18px] font-semibold text-ink">No keywords match these filters</h3>
        <p className="mt-1.5 text-[12.5px] text-muted">Reset the filters to see all {formatNumber(rows.length)} keywords in this list.</p>
        <button type="button" onClick={() => setFilters(DEFAULT_KEYWORD_FILTERS)} className="btn btn-dark btn-sm mt-4">
          Clear all filters
        </button>
      </div>
    );

  const positionColumn = targetDomain
    ? {
        header: 'Position',
        headerTitle: `Your position: organic position of ${targetDomain} in the top 100 (subdomains included)`,
        render: (row: KeywordRow) => {
          if (positionsQ.isLoading && !positionsQ.data) {
            return <span className="skeleton inline-block h-5 w-9 rounded-md align-middle" />;
          }
          if (positionsQ.isError && !positionsQ.data) {
            return (
              <span className="text-[12px] font-semibold text-muted-2" title="Could not check positions for this keyword">
                ?
              </span>
            );
          }
          const position = positionsByKeyword.get(row.keyword.toLowerCase()) ?? null;
          const style = positionBadgeStyle(position);
          if (position === null) {
            return (
              <span
                className="inline-flex h-6 min-w-[34px] items-center justify-center rounded-lg px-2 text-[12px] font-semibold"
                style={{ color: style.color, background: style.background }}
                title={`${targetDomain}: not in the top 100 organic results`}
              >
                —
              </span>
            );
          }
          return (
            <span
              className="inline-flex h-6 min-w-[34px] items-center justify-center rounded-lg px-2 text-[12px] font-bold tnum"
              style={{ color: style.color, background: style.background }}
              title={`${targetDomain}: organic position #${position} · ${style.label}`}
            >
              #{position}
            </span>
          );
        },
      }
    : undefined;

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link to="/lists" className="focus-ring inline-flex items-center gap-1.5 rounded-lg text-[12.5px] font-semibold text-muted transition hover:text-ink">
        <ArrowLeft size={14} /> All keyword lists
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="eyebrow">Keyword list</div>
          <h1 className="font-display mt-2 break-words text-[34px] font-semibold leading-[1.03] tracking-[-0.04em] text-ink sm:text-[42px]">{list.name}</h1>
          {list.description ? <p className="mt-2 max-w-[680px] text-[13.5px] leading-relaxed text-muted">{list.description}</p> : null}
          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-muted">
            <span>
              <span className="font-semibold text-ink tnum">{list.keywords.length}</span> keyword{list.keywords.length === 1 ? '' : 's'}
            </span>
            <span className="text-muted-2">·</span>
            <span>Updated {formatRelative(list.updatedAt)}</span>
            <span className="text-muted-2">·</span>
            <span>Stored locally in Queryfern</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setEditOpen(true)} className="btn btn-ghost btn-sm">
            <Pencil size={14} /> Edit
          </button>
          <button type="button" onClick={confirmDelete} disabled={deleteMutation.isPending} className="btn btn-ghost btn-sm text-bad hover:border-bad/30 hover:bg-danger-hover">
            <Trash2 size={14} /> Delete
          </button>
          <button type="button" onClick={handleExport} disabled={!keywords.length} className="btn btn-ghost btn-sm">
            <Download size={14} /> Export CSV
          </button>
          <button type="button" onClick={() => setAddOpen(true)} disabled={list.keywords.length >= 100} className="btn btn-primary btn-sm" title={list.keywords.length >= 100 ? 'Lists can hold up to 100 keywords' : 'Add keywords to this list'}>
            <Plus size={15} strokeWidth={2.4} /> Add keywords
          </button>
        </div>
      </div>

      {targetDomain ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-lime/55 text-ink">
              <Target size={15} strokeWidth={2.1} />
            </span>
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-ink">
                Domain tracking active: <span className="font-mono text-[11.5px] font-medium">{targetDomain}</span>
              </div>
              <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                Loading metrics adds a “Your position” column for the top 100 organic results (subdomains included), and matches are highlighted in SERP overview.
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => setEditOpen(true)} className="btn btn-ghost btn-xs">
              <Pencil size={12} /> Change
            </button>
            <button type="button" onClick={() => updateDomainMutation.mutate(null)} disabled={updateDomainMutation.isPending} className="btn btn-ghost btn-xs text-muted hover:text-bad">
              <X size={12} /> Stop tracking
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSaveDomain} className="mt-5 rounded-2xl border border-line bg-surface px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-[260px] flex-1 items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-contrast text-lime">
                <Globe2 size={17} strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink">Track your domain on this list</div>
                <p className="mt-0.5 max-w-[580px] text-[11.5px] leading-relaxed text-muted">
                  Add the domain you want to monitor. Loading metrics also checks its organic position for every keyword (about $0.012 extra), adds a “Your position” column, and highlights matches in SERP overview.
                </p>
              </div>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <input
                value={domainInput}
                onChange={(event) => {
                  setDomainInput(event.target.value);
                  if (domainError) setDomainError(null);
                }}
                placeholder="https://yourdomain.com/"
                aria-label="Domain to track"
                spellCheck={false}
                autoComplete="off"
                className="input input-sm w-full sm:w-[230px]"
              />
              <button type="submit" disabled={!domainInput.trim() || updateDomainMutation.isPending} className="btn btn-dark btn-sm shrink-0">
                <Target size={14} /> {updateDomainMutation.isPending ? 'Saving…' : 'Save domain'}
              </button>
            </div>
          </div>
          {domainError ? <p className="mt-2 text-[12px] font-medium text-bad">{domainError}</p> : null}
        </form>
      )}

      <div className="mt-5 space-y-5">
        {keywords.length === 0 ? (
          <div className="card relative overflow-hidden px-6 py-14 text-center">
            <div className="dot-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(circle_at_center,black,transparent_72%)]" aria-hidden="true" />
            <div className="relative mx-auto max-w-[440px]">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-[20px] bg-contrast text-lime">
                <ListPlus size={24} strokeWidth={1.9} />
              </span>
              <h2 className="font-display mt-5 text-[25px] font-semibold tracking-[-0.03em] text-ink">This list is empty</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Add keywords manually, or open any keyword and add it from the Matching terms, Related terms, Search suggestions, or SERP tables.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button type="button" onClick={() => setAddOpen(true)} className="btn btn-primary btn-sm">
                  <Plus size={15} /> Add keywords
                </button>
                <Link to="/" className="btn btn-ghost btn-sm">
                  Explore a keyword
                </Link>
              </div>
            </div>
          </div>
        ) : !metricsLoaded ? (
          <>
            <section className="card overflow-hidden">
              <header className="flex flex-wrap items-center justify-between gap-2 px-5 pb-1 pt-5 sm:px-6 sm:pt-6">
                <div>
                  <h2 className="font-display text-[19px] font-semibold leading-tight text-ink">Saved keywords</h2>
                  <p className="mt-1 text-[12.5px] text-muted">Click a keyword to open its full overview, or remove it with ×. No API calls are made on this screen.</p>
                </div>
              </header>
              <div className="flex flex-wrap gap-2 px-5 pb-6 pt-4 sm:px-6">
                {keywords.map((keyword) => (
                  <span key={keyword} className="group inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-surface py-1 pl-3 pr-1 text-[12.5px] font-medium text-ink-2 transition hover:border-ink/25 hover:bg-elevated">
                    <Link to={`/?${keywordParams(keyword).toString()}`} className="focus-ring max-w-full break-words rounded py-0.5 decoration-line-strong underline-offset-4 [overflow-wrap:anywhere] hover:underline" title={keyword}>
                      {keyword}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeMutation.mutate(keyword)}
                      disabled={removeMutation.isPending}
                      className="focus-ring grid h-6 w-6 place-items-center rounded-full text-muted-2 transition hover:bg-danger-hover hover:text-bad disabled:opacity-40"
                      aria-label={`Remove ${keyword} from list`}
                      title="Remove from list"
                    >
                      <X size={12} strokeWidth={2.2} />
                    </button>
                  </span>
                ))}
              </div>
            </section>

            <section className="card relative overflow-hidden bg-contrast p-5 text-contrast-text sm:p-6">
              <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-lime/15 blur-3xl" aria-hidden="true" />
              <div className="relative flex flex-wrap items-center justify-between gap-5">
                <div className="flex min-w-0 items-start gap-4">
                  <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-2xl bg-lime text-on-accent sm:grid">
                    <BarChart3 size={20} strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-[22px] font-semibold tracking-[-0.025em] text-white">Turn these into a comparison table</h2>
                    <p className="mt-1.5 max-w-[600px] text-[12.5px] leading-relaxed text-white/60">
                      Fetch overview metrics for all {keywords.length} keyword{keywords.length === 1 ? '' : 's'} in {locationName} with one DataForSEO Labs request
                      {targetDomain ? (
                        <>
                          , plus the current organic position of <span className="font-medium text-white/85">{targetDomain}</span> for each keyword
                        </>
                      ) : null}
                      . Cached keywords are free; uncached keywords cost about $0.012 each{targetDomain ? ', and the domain-position check is about $0.012' : ''} — up to {formatCost(estimatedCost)} for this list.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-white/45">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Metrics are cached locally after loading
                      </span>
                      {targetDomain ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Your domain: {targetDomain} · organic top 100
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Switch markets risk-free: nothing loads until you ask
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:items-end">
                  <div className="flex h-10 items-center justify-between gap-2 rounded-full border border-white/12 bg-white/[0.07] pl-2 pr-1 sm:justify-start">
                    <span className="pl-2 font-mono text-[9.5px] uppercase tracking-[0.1em] text-white/40">Market</span>
                    <div className="rounded-full bg-elevated text-ink">
                      <LocationSelect locations={locations} locationCode={locCode} languageCode={activeLanguage} onSelect={changeMarket} size="sm" align="right" />
                    </div>
                  </div>
                  <button type="button" onClick={() => setMetricsLoaded(true)} className="btn btn-primary h-11 px-5">
                    <BarChart3 size={16} />
                    Load metrics{targetDomain ? ' & positions' : ''} · {keywords.length} keyword{keywords.length === 1 ? '' : 's'}
                  </button>
                  <span className="text-center text-[10.5px] text-white/40 sm:text-right">Up to {formatCost(estimatedCost)} if nothing is cached</span>
                </div>
              </div>
            </section>
          </>
        ) : isInitialMetricsLoading ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-[12.5px] text-muted">
              <span className="inline-flex items-center gap-2.5">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" />
                Fetching overview metrics for {keywords.length} keyword{keywords.length === 1 ? '' : 's'} in {locationName}…
              </span>
              <button type="button" onClick={() => setMetricsLoaded(false)} className="focus-ring rounded-lg text-[12px] font-semibold text-ink underline decoration-line-strong underline-offset-4">
                Cancel view
              </button>
            </div>
            <TableSkeleton rows={8} />
          </div>
        ) : metricsErrorWithoutData ? (
          <div className="space-y-4">
            <ErrorPanel error={metricsQ.error} onRetry={() => metricsQ.refetch()} title="Could not load metrics for this list" />
            <button type="button" onClick={() => setMetricsLoaded(false)} className="btn btn-ghost btn-sm">
              Back to saved keywords
            </button>
          </div>
        ) : data ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[12.5px] font-medium text-muted">Metrics for</span>
                <span className="inline-flex h-9 items-center rounded-full border border-line bg-surface pl-2 pr-1">
                  <LocationSelect locations={locations} locationCode={locCode} languageCode={activeLanguage} onSelect={changeMarket} size="sm" align="left" />
                </span>
                <CostChip cached={data.liveCount === 0} cost={data.cost} cachedAtLabel={data.liveCount === 0 ? 'from local cache' : undefined} loading={metricsQ.isFetching && Boolean(data)} />
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setMetricsLoaded(false)} className="btn btn-ghost btn-sm">
                  Saved keyword view
                </button>
                <button type="button" onClick={refreshMetrics} disabled={metricsQ.isFetching} className="btn btn-ghost btn-sm">
                  <RefreshCw size={14} className={metricsQ.isFetching ? 'animate-spin' : ''} /> Refresh metrics
                </button>
              </div>
            </div>

            {targetDomain ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-lime/[0.08] px-4 py-2.5 text-[12px] text-muted">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <Target size={14} strokeWidth={2.1} className="text-ink-3" /> Your domain{' '}
                  <span className="font-mono text-[11.5px] font-medium">{targetDomain}</span>
                </span>
                {positionsQ.isLoading && !positionsQ.data ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden="true" />
                    Checking organic positions for {keywords.length} keyword{keywords.length === 1 ? '' : 's'}…
                  </span>
                ) : positionsQ.isError && !positionsQ.data ? (
                  <>
                    <span className="text-bad">
                      Could not check positions: {positionsQ.error instanceof Error ? positionsQ.error.message : 'unknown error'}
                    </span>
                    <button type="button" onClick={() => positionsQ.refetch()} className="btn btn-ghost btn-xs">
                      <RefreshCw size={12} /> Try again
                    </button>
                  </>
                ) : positionsQ.data ? (
                  <>
                    <span>
                      <span className="font-semibold text-ink">{positionsQ.data.foundCount}</span> of {positionsQ.data.totalCount} keyword
                      {positionsQ.data.totalCount === 1 ? '' : 's'} in the top 100 · organic, subdomains included
                    </span>
                    <CostChip
                      cached={positionsQ.data.cached}
                      cost={positionsQ.data.cost}
                      cachedAtLabel={positionsQ.data.cached ? formatRelative(positionsQ.data.cachedAt) : undefined}
                      loading={positionsQ.isFetching && Boolean(positionsQ.data)}
                    />
                    <button
                      type="button"
                      onClick={() => positionsQ.refetch()}
                      disabled={positionsQ.isFetching}
                      className="focus-ring grid h-7 w-7 place-items-center rounded-full border border-line bg-surface text-muted transition hover:text-ink disabled:opacity-40"
                      title="Re-check domain positions (uses cache unless empty)"
                      aria-label="Re-check domain positions"
                    >
                      <RefreshCw size={12} className={positionsQ.isFetching ? 'animate-spin' : ''} />
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}

            {data.missing.length > 0 ? (
              <div className="rounded-2xl border border-amber/35 bg-amber/10 px-4 py-3 text-[12.5px] leading-relaxed text-warn-text">
                <span className="font-semibold">No data returned for {data.missing.length} keyword{data.missing.length === 1 ? '' : 's'}:</span>{' '}
                {data.missing.slice(0, 8).map((keyword) => `“${keyword}”`).join(', ')}
                {data.missing.length > 8 ? ` and ${data.missing.length - 8} more` : ''}.
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="card flex min-h-[128px] flex-col p-5">
                <div className="text-[12px] font-medium text-muted">Combined monthly volume</div>
                <div className="mt-3 font-display text-[32px] font-semibold leading-none tracking-[-0.04em] text-ink tnum" title={formatNumber(summary.totalVolume)}>
                  {formatCompact(summary.totalVolume)}
                </div>
                <div className="mt-auto pt-3 text-[11.5px] text-muted">Sum across {rows.length} keyword{rows.length === 1 ? '' : 's'} in {data.location.name}</div>
              </div>
              <div className="card flex min-h-[128px] flex-col p-5">
                <div className="text-[12px] font-medium text-muted">Median keyword difficulty</div>
                <div className="mt-3 flex items-baseline gap-2.5">
                  <span className="font-display text-[32px] font-semibold leading-none tracking-[-0.04em] text-ink tnum">{summary.medianKd === null ? '—' : Math.round(summary.medianKd)}</span>
                  {summary.medianKd !== null ? (
                    <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: kdInfo(summary.medianKd).color, background: kdInfo(summary.medianKd).soft }}>
                      {kdInfo(summary.medianKd).label}
                    </span>
                  ) : null}
                </div>
                <div className="mt-auto pt-3 text-[11.5px] text-muted">Half of these keywords are easier, half harder</div>
              </div>
              <div className="card flex min-h-[128px] flex-col p-5">
                <div className="text-[12px] font-medium text-muted">Average CPC</div>
                <div className="mt-3 font-display text-[32px] font-semibold leading-none tracking-[-0.04em] text-ink tnum">
                  {summary.avgCpc === null ? '—' : formatCurrency(summary.avgCpc, { cents: true })}
                </div>
                <div className="mt-auto pt-3 text-[11.5px] text-muted">Mean paid cost per click across keywords with CPC data</div>
              </div>
              <div className="card flex min-h-[128px] flex-col p-5">
                <div className="text-[12px] font-medium text-muted">Easiest keyword in this list</div>
                {cheapest ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openKeyword(cheapest)}
                      className="focus-ring mt-3 line-clamp-1 rounded text-left font-display text-[21px] font-semibold leading-tight tracking-[-0.03em] text-ink decoration-line-strong underline-offset-4 hover:underline"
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
              labels={{ search: 'Search in this list', volume: 'Min volume', kd: 'Max KD' }}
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
                    title="Copy Keyword and Search volume as a table (no header row) for Sheets, Excel, or Docs"
                  >
                    <Copy size={13} /> Copy as table
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const ok = window.confirm(`Remove ${selectedVisible.length} selected keyword${selectedVisible.length === 1 ? '' : 's'} from “${list.name}”?\n\nThey stay in your other lists and cached metrics remain in the local cache.`);
                      if (!ok) return;
                      const removing = selectedVisible.map((row) => row.keyword);
                      api.removeFromList(id, removing)
                        .then((result) => {
                          queryClient.setQueryData(['list', id], { list: result.list });
                          queryClient.invalidateQueries({ queryKey: ['lists'] });
                          queryClient.invalidateQueries({ queryKey: ['status'] });
                          queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
                          setSelected(new Set());
                          toast(`Removed ${removing.length} keyword${removing.length === 1 ? '' : 's'} from the list.`, 'success');
                        })
                        .catch((error) => toast(error instanceof ApiClientError ? error.message : 'Could not remove selected keywords.', 'error'));
                    }}
                    className="btn btn-xs border border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.14]"
                  >
                    <Trash2 size={13} /> Remove from list
                  </button>
                </div>
              </div>
            ) : null}

            {metricsQ.isFetching && data ? (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2 text-[11.5px] text-muted">
                <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-sky" /> Refreshing list metrics…
              </div>
            ) : null}

            <KeywordTable
              rows={filtered}
              extraColumn={positionColumn}
              selected={selected}
              onToggleSelect={toggleSelect}
              onTogglePage={togglePage}
              onOpen={openKeyword}
              onRemove={(row) => removeMutation.mutate(row.keyword)}
              sort={sort}
              onSortChange={setSort}
              emptyState={emptyTableState}
              showCachedDot
              rowNoun="keywords"
            />

            <p className="px-1 text-[11px] leading-relaxed text-muted-2">
              {data.liveCount > 0
                ? `${data.liveCount} keyword${data.liveCount === 1 ? '' : 's'} fetched live${data.cachedCount ? `, ${data.cachedCount} served from cache` : ''}. `
                : `All ${data.cachedCount} keyword${data.cachedCount === 1 ? '' : 's'} served from local cache. `}
              Removing a keyword changes the list immediately; remaining cached metrics reload for free. Adding keywords returns you to the saved view so you can load metrics again on purpose.
              {targetDomain ? ` Positions show where ${targetDomain} ranks organically in the top 100 for each keyword (subdomains included) and are checked against DataForSEO's SERP Competitors index.` : ''}
            </p>
          </>
        ) : null}
      </div>

      <AddKeywordsModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        list={list}
        onAdded={() => {
          setMetricsLoaded(false);
          setFilters(DEFAULT_KEYWORD_FILTERS);
          setSort({ key: 'volume', dir: 'desc' });
          setSelected(new Set());
        }}
      />
      <EditListModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        list={list}
        onSaved={(updated) => {
          if (updated.targetDomain !== targetDomain) {
            setMetricsLoaded(false);
            setFilters(DEFAULT_KEYWORD_FILTERS);
            setSort({ key: 'volume', dir: 'desc' });
            setSelected(new Set());
          }
        }}
      />
    </div>
  );
}
