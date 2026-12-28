import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, Folder, FolderPlus, Plus, RefreshCw, Search, Target, Trash2 } from 'lucide-react';
import { api, ApiClientError } from '../lib/api';
import { useLists } from '../lib/hooks';
import { formatRelative } from '../lib/format';
import { CreateListModal } from '../components/CreateListModal';
import { Favicon } from '../components/Favicon';
import { RefreshAllProjectsModal } from '../components/RefreshAllProjectsModal';
import { ErrorPanel } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n/I18nProvider';

const FOLDER_COLORS = ['#d8f45b', '#ffe0a8', '#c8e7ff', '#ffd1c4', '#e7dcff', '#cdeee9'];

export function ListsPage() {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const listsQuery = useLists();
  const lists = listsQuery.data?.lists || [];
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [refreshAllOpen, setRefreshAllOpen] = useState(searchParams.get('refresh') === 'all');
  const [refreshSelectedOpen, setRefreshSelectedOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') setCreateOpen(true);
    if (searchParams.get('refresh') === 'all') setRefreshAllOpen(true);
  }, [searchParams]);

  // Drop selections that no longer exist (for example after deleting a list).
  useEffect(() => {
    setSelectedIds((previous) => {
      if (previous.size === 0) return previous;
      const existing = new Set(lists.map((list) => list.id));
      const next = new Set(Array.from(previous).filter((id) => existing.has(id)));
      return next.size === previous.size ? previous : next;
    });
  }, [lists]);

  const selectedListIds = Array.from(selectedIds);
  const allSelected = lists.length > 0 && lists.every((list) => selectedIds.has(list.id));
  const someSelected = lists.some((list) => selectedIds.has(list.id));

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected && !allSelected;
  }, [someSelected, allSelected]);

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleAllSelected = (checked: boolean) => {
    setSelectedIds(checked ? new Set(lists.map((list) => list.id)) : new Set());
  };

  const closeRefreshAll = () => {
    setRefreshAllOpen(false);
    if (searchParams.has('refresh')) {
      const next = new URLSearchParams(searchParams);
      next.delete('refresh');
      setSearchParams(next, { replace: true });
    }
  };

  const closeCreate = () => {
    setCreateOpen(false);
    if (searchParams.has('new')) {
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteList(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      toast(t('Keyword list deleted.'), 'success');
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : t('Could not delete the list.'), 'error'),
  });

  const confirmDelete = (id: string, name: string, count: number) => {
    const ok = window.confirm(t('Delete “{name}”?\n\nThis removes the list and its {count} saved keyword(s) from Queryfern. Cached metrics stay in the local cache.', { name, count }));
    if (ok) deleteMutation.mutate(id);
  };

  const totalKeywords = lists.reduce((sum, list) => sum + list.keywordCount, 0);

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">{t('Keyword lists')}</div>
          <h1 className="font-display mt-2 text-[36px] font-semibold leading-[1.02] tracking-[-0.04em] text-ink sm:text-[46px]">{t('Keep the keywords worth acting on.')}</h1>
          <p className="mt-3 max-w-[600px] text-[14px] leading-relaxed text-muted">
            {t('Group keywords around a project, client, or content sprint. Lists are stored locally in Queryfern; metrics load automatically from cache and refresh on demand.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedListIds.length > 0 ? (
            <button
              type="button"
              onClick={() => setRefreshSelectedOpen(true)}
              className="btn btn-primary"
              title={t('Fetch fresh keyword metrics and domain positions for {count} selected lists', { count: selectedListIds.length })}
            >
              <RefreshCw size={15} /> {t('Refresh selected')}
              <span key={selectedListIds.length} className="animate-pop-badge rounded-full bg-black/10 px-1.5 py-0.5 font-mono text-[10px] leading-none">{selectedListIds.length}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setRefreshAllOpen(true)}
            className="btn btn-ghost"
            title={t('Fetch fresh keyword metrics and domain positions for every list')}
          >
            <RefreshCw size={15} /> {t('Refresh all projects')}
          </button>
          <Link to="/" className="btn btn-ghost">
            <Search size={15} /> {t('Explore a keyword')}
          </Link>
          <button type="button" onClick={() => setCreateOpen(true)} className="btn btn-primary">
            <Plus size={16} strokeWidth={2.4} /> {t('New list')}
          </button>
        </div>
      </div>

      {lists.length > 0 ? (
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] text-muted">
          <span>
            <span className="font-semibold text-ink tnum">{lists.length}</span> {lists.length === 1 ? t('list') : t('lists')}
          </span>
          <span className="text-muted-2">·</span>
          <span>
            <span className="font-semibold text-ink tnum">{totalKeywords}</span> {totalKeywords === 1 ? t('saved keyword') : t('saved keywords')}
          </span>
          <span className="text-muted-2">·</span>
          <span>{t('Up to 100 keywords per list')}</span>
        </div>
      ) : null}

      <div className="mt-6">
        {listsQuery.isLoading ? (
          <div className="card divide-y divide-line overflow-hidden">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-center gap-4 px-5 py-5">
                <div className="skeleton h-11 w-11 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-44" />
                  <div className="skeleton h-3 w-72" />
                </div>
                <div className="skeleton h-4 w-16" />
              </div>
            ))}
          </div>
        ) : listsQuery.isError ? (
          <ErrorPanel error={listsQuery.error} onRetry={() => listsQuery.refetch()} title={t('Could not load your keyword lists')} />
        ) : lists.length === 0 ? (
          <div className="card relative overflow-hidden px-6 py-14 text-center sm:py-20">
            <div className="dot-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:radial-gradient(circle_at_center,black,transparent_72%)]" aria-hidden="true" />
            <div className="relative mx-auto max-w-[480px]">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-[20px] bg-contrast text-lime shadow-[0_18px_40px_-18px_rgba(14,27,26,0.5)]">
                <FolderPlus size={24} strokeWidth={1.9} />
              </span>
              <h2 className="font-display mt-5 text-[26px] font-semibold tracking-[-0.03em] text-ink">{t('No keyword lists yet')}</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                {t('Start with a name, then add keywords from any ideas table or the bulk overview. You can also paste a list of seed keywords to begin.')}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <button type="button" onClick={() => setCreateOpen(true)} className="btn btn-primary">
                  <Plus size={16} /> {t('Create your first list')}
                </button>
                <Link to="/" className="btn btn-ghost">
                  <Search size={15} /> {t('Explore a keyword')}
                </Link>
              </div>
              <div className="mt-8 grid gap-2 text-left">
                {[
                  ['Save from any table', 'Tick keywords in Matching terms, Related terms, Search suggestions, or the bulk overview, then choose “Add to list”.'],
                  ['Open a ready comparison table', 'Opening a list shows its keyword metrics automatically — cached data is free, and only new keywords are fetched.'],
                  ['Export when ready', 'Download the saved keywords or the full metrics table as CSV.'],
                ].map(([title, text]) => (
                  <div key={title} className="flex items-start gap-3 rounded-xl border border-line/80 bg-surface/80 px-3.5 py-3">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lime text-on-accent">
                      <ArrowRight size={11} strokeWidth={2.6} />
                    </span>
                    <p className="text-[12px] leading-relaxed text-muted">
                      <span className="font-semibold text-ink">{t(title)}.</span> {t(text)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_110px_110px_92px] items-center gap-4 border-b border-line bg-surface-2/70 px-5 py-3 text-[11.5px] font-semibold text-muted md:grid">
              <span className="flex items-center gap-3">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label={t('Select all lists')}
                  checked={allSelected}
                  onChange={(event) => toggleAllSelected(event.target.checked)}
                  className="h-3.5 w-3.5 cursor-pointer rounded border-line-strong accent-[var(--color-lime)]"
                />
                {t('List')}
              </span>
              <span>{t('Saved keywords')}</span>
              <span>{t('Keywords')}</span>
              <span>{t('Updated')}</span>
              <span className="text-right">{t('Actions')}</span>
            </div>
            <div className="divide-y divide-line/80">
              {lists.map((list, index) => (
                <div
                  key={list.id}
                  className="group grid grid-cols-1 gap-3 px-5 py-4 transition hover:bg-row-hover md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_110px_110px_92px] md:items-center md:gap-4"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <input
                      type="checkbox"
                      aria-label={t('Select {name}', { name: list.name })}
                      checked={selectedIds.has(list.id)}
                      onChange={(event) => toggleSelected(list.id, event.target.checked)}
                      className="h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-[var(--color-lime)]"
                    />
                    {list.targetDomain ? (
                      <Favicon domain={list.targetDomain} size={44} className="rounded-2xl shadow-[0_2px_8px_-2px_rgba(14,27,26,0.18)]" />
                    ) : (
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-[#0e1b1a]" style={{ background: FOLDER_COLORS[index % FOLDER_COLORS.length] }}>
                        <Folder size={19} strokeWidth={1.9} />
                      </span>
                    )}
                    <div className="min-w-0">
                      <Link to={`/lists/${list.id}`} className="focus-ring block truncate rounded font-display text-[18px] font-semibold leading-tight tracking-[-0.02em] text-ink decoration-line-strong underline-offset-4 hover:underline">
                        {list.name}
                      </Link>
                      <p className="mt-1 line-clamp-1 text-[12px] text-muted">{list.description || t('No description')}</p>
                      {list.targetDomain ? (
                        <span className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full border border-lime-2/60 bg-lime/20 px-2 py-0.5 text-[10.5px] font-semibold text-ink-2">
                          <Target size={10} strokeWidth={2.2} className="shrink-0" />
                          {t('Tracking')} <span className="truncate font-mono font-medium">{list.targetDomain}</span>
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-wrap gap-1.5">
                    {list.preview.length ? (
                      <>
                        {list.preview.slice(0, 3).map((keyword) => (
                          <span key={keyword} className="max-w-full break-words rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-muted [overflow-wrap:anywhere]" title={keyword}>
                            {keyword}
                          </span>
                        ))}
                        {list.keywordCount > 3 ? (
                          <span className="rounded-lg px-1.5 py-1 font-mono text-[10.5px] text-muted-2">+{list.keywordCount - 3}</span>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-[12px] italic text-muted-2">{t('No keywords yet')}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink tnum md:block">
                    <span className="font-mono text-[10px] font-medium text-muted-2 md:hidden">{t('KEYWORDS')}</span>
                    {list.keywordCount}
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] text-muted md:block">
                    <span className="font-mono text-[10px] font-medium text-muted-2 md:hidden">{t('UPDATED')}</span>
                    {formatRelative(list.updatedAt)}
                  </div>
                  <div className="flex items-center gap-1.5 md:justify-end">
                    <Link
                      to={`/lists/${list.id}`}
                      className="focus-ring inline-flex h-8 items-center gap-1 rounded-full bg-contrast px-3 text-[12px] font-semibold text-contrast-text transition hover:bg-contrast-2"
                    >
                      {t('Open')} <ArrowUpRight size={13} />
                    </Link>
                    <button
                      type="button"
                      onClick={() => confirmDelete(list.id, list.name, list.keywordCount)}
                      disabled={deleteMutation.isPending}
                      className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger-hover hover:text-bad disabled:opacity-40"
                      title={t('Delete {name}', { name: list.name })}
                      aria-label={t('Delete {name}', { name: list.name })}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <CreateListModal open={createOpen} onClose={closeCreate} />
      <RefreshAllProjectsModal open={refreshAllOpen} onClose={closeRefreshAll} />
      <RefreshAllProjectsModal
        open={refreshSelectedOpen && selectedListIds.length > 0}
        onClose={() => setRefreshSelectedOpen(false)}
        listIds={selectedListIds}
      />
    </div>
  );
}
