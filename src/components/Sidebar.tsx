import React, { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { ChevronRight, Clock3, FileText, Folder, Plus, RefreshCw, Search, Settings, Sparkles, Wallet, X } from 'lucide-react';
import { Logo } from './Logo';
import { Favicon } from './Favicon';
import { useAccount, useLists, useStatus } from '../lib/hooks';
import { useRecentSearches } from '../lib/recent';
import { formatCurrency } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

export function Sidebar({
  open,
  onClose,
  accountEnabled = true,
  showReports = false,
  reportsLabel = 'Client reports',
  brandLogoUrl = null,
  brandName = '',
}: {
  open: boolean;
  onClose: () => void;
  /** Admins can view the DataForSEO account balance; editors only see the connection state. */
  accountEnabled?: boolean;
  /** Show the reports navigation entry. */
  showReports?: boolean;
  /** Navigation label for reports (Agency: "Client reports", Freelancer: "Reports"). */
  reportsLabel?: string;
  /** Optional workspace/agency logo replacing the Queryfern brand mark in the sidebar corner. */
  brandLogoUrl?: string | null;
  /** Accessible name for the brand logo. */
  brandName?: string;
}) {
  const { t } = useI18n();
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    setLogoFailed(false);
  }, [brandLogoUrl]);
  const location = useLocation();
  const statusQuery = useStatus();
  const status = statusQuery.data;
  const configured = Boolean(status?.auth.configured);
  const accountQuery = useAccount(configured && accountEnabled);
  const listsQuery = useLists();
  const lists = listsQuery.data?.lists || [];
  const recent = useRecentSearches();

  const search = location.search;
  const isKeywordView = location.pathname === '/' && new URLSearchParams(search).has('q');
  const isExplore = location.pathname === '/' && !isKeywordView;

  return (
    <>
      {open ? <div className="animate-fade-in fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] lg:hidden" onClick={onClose} aria-hidden="true" /> : null}
      <aside
        className={`sidebar-noise fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col text-contrast-text transition-transform duration-300 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label={t('Primary navigation')}
      >
        <div className="flex items-center justify-between px-5 pb-5 pt-5">
          <Link to="/" onClick={onClose} className="focus-ring rounded-xl">
            {brandLogoUrl && !logoFailed ? (
              <img
                src={brandLogoUrl}
                alt={brandName || t('Agency logo')}
                className="h-10 max-w-[190px] object-contain object-left"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <Logo dark />
            )}
          </Link>
          <button onClick={onClose} className="focus-ring grid h-8 w-8 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white lg:hidden" aria-label={t('Close navigation')}>
            <X size={18} />
          </button>
        </div>

        <div className="scroll-thin flex-1 overflow-y-auto px-3.5 pb-4">
          <nav className="space-y-1" aria-label={t('Workspace')}>
            <Link
              to="/"
              onClick={onClose}
              className={`focus-ring group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition ${
                isExplore ? 'bg-white/[0.09] text-white' : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span className={`grid h-7 w-7 place-items-center rounded-lg transition ${isExplore ? 'bg-lime text-on-accent' : 'bg-white/[0.07] text-white/75 group-hover:text-white'}`}>
                <Search size={15} strokeWidth={2.2} />
              </span>
              {t('Keyword research')}
            </Link>
            {showReports ? (
              <Link
                to="/reports"
                onClick={onClose}
                className={`focus-ring group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition ${
                  location.pathname === '/reports' || location.pathname.startsWith('/reports/')
                    ? 'bg-white/[0.09] text-white'
                    : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span
                  className={`grid h-7 w-7 place-items-center rounded-lg transition ${
                    location.pathname === '/reports' || location.pathname.startsWith('/reports/')
                      ? 'bg-lime text-on-accent'
                      : 'bg-white/[0.07] text-white/75 group-hover:text-white'
                  }`}
                >
                  <FileText size={15} strokeWidth={2.1} />
                </span>
                {t(reportsLabel)}
              </Link>
            ) : null}
          </nav>

          <div className="mt-6 flex items-center justify-between px-3">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">{t('Keyword lists')}</span>
            <div className="flex items-center gap-0.5">
              <Link
                to="/lists?refresh=all"
                onClick={onClose}
                className="focus-ring grid h-6 w-6 place-items-center rounded-md text-white/50 transition hover:bg-white/10 hover:text-lime"
                aria-label={t('Refresh all projects')}
                title={t('Refresh all projects')}
              >
                <RefreshCw size={13} strokeWidth={2.2} />
              </Link>
              <Link
                to="/lists?new=1"
                onClick={onClose}
                className="focus-ring grid h-6 w-6 place-items-center rounded-md text-white/50 transition hover:bg-white/10 hover:text-lime"
                aria-label={t('Create a new keyword list')}
                title={t('New keyword list')}
              >
                <Plus size={14} strokeWidth={2.2} />
              </Link>
            </div>
          </div>
          {lists.length > 0 ? (
            <Link
              to="/lists"
              onClick={onClose}
              className={`focus-ring mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition ${
                location.pathname === '/lists'
                  ? 'bg-white/[0.09] text-white'
                  : 'text-white/70 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              {t('All lists')} <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] leading-none text-white/55">{lists.length}</span>
              <ChevronRight size={13} className="ml-auto text-white/35" />
            </Link>
          ) : null}
          <div className="mt-1 space-y-0.5">
            {lists.slice(0, 5).map((list) => {
              const active = location.pathname === `/lists/${list.id}`;
              return (
                <Link
                  key={list.id}
                  to={`/lists/${list.id}`}
                  onClick={onClose}
                  className={`focus-ring group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] transition ${
                    active ? 'bg-white/[0.09] text-white' : 'text-white/65 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  {list.targetDomain ? (
                    <Favicon
                      domain={list.targetDomain}
                      size={18}
                      className={`rounded-[5px] ${active ? 'ring-2 ring-lime/60' : 'opacity-90 group-hover:opacity-100'}`}
                    />
                  ) : (
                    <Folder size={14} strokeWidth={2} className={active ? 'text-lime' : 'text-white/40 group-hover:text-white/70'} />
                  )}
                  <span className="min-w-0 flex-1 truncate">{list.name}</span>
                  <span className="font-mono text-[10px] text-white/35">{list.keywordCount}</span>
                </Link>
              );
            })}
            {lists.length === 0 ? (
              <p className="px-3 pb-1 pt-1 text-[12px] leading-relaxed text-white/40">
                {t('Save keywords from any table to organize your research.')}
              </p>
            ) : null}
          </div>

          {recent.length > 0 ? (
            <>
              <div className="mt-6 flex items-center justify-between px-3">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-white/40">{t('Recent searches')}</span>
              </div>
              <div className="mt-2 space-y-0.5">
                {recent.slice(0, 5).map((entry) => {
                  const params = new URLSearchParams({
                    q: entry.keyword,
                    loc: String(entry.locationCode),
                    lang: entry.languageCode,
                  });
                  return (
                    <Link
                      key={`${entry.keyword}|${entry.locationCode}|${entry.languageCode}`}
                      to={`/?${params.toString()}`}
                      onClick={onClose}
                      className="focus-ring group flex items-start gap-2.5 rounded-xl px-3 py-2 text-[12.5px] text-white/60 transition hover:bg-white/[0.05] hover:text-white"
                    >
                      <Clock3 size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-white/35 group-hover:text-lime/80" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words font-medium text-white/80 [overflow-wrap:anywhere] group-hover:text-white">{entry.keyword}</span>
                        <span className="mt-0.5 block truncate text-[10.5px] text-white/35">{entry.locationName}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>

        <div className="px-3.5 pb-4">
          <div className="rounded-2xl border border-white/[0.09] bg-white/[0.055] p-3.5 backdrop-blur-sm">
            {configured ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime opacity-50" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-lime" />
                  </span>
                  <span className="text-[12px] font-semibold text-white">{t('DataForSEO connected')}</span>
                </div>
                {accountEnabled ? (
                  <div className="mt-2.5 flex items-end justify-between gap-2">
                    <div>
                      <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/40">{t('Account balance')}</div>
                      <div className="mt-0.5 font-display text-[24px] font-semibold leading-none tracking-[-0.03em] text-white tnum">
                        {accountQuery.data ? formatCurrency(accountQuery.data.account.balance, { cents: true }) : accountQuery.isLoading ? '•••' : '—'}
                      </div>
                    </div>
                    <Wallet size={18} className="mb-1 text-lime/75" strokeWidth={1.9} />
                  </div>
                ) : null}
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5 text-[10.5px] text-white/45">
                  <span className="truncate">{status?.auth.loginMasked}</span>
                  <span className="shrink-0 font-mono">{status ? formatCurrency(status.usage.today, { cents: true }) : '$0.00'} {t('today')}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-amber" />
                  <span className="text-[12px] font-semibold text-white">{t('API key needed')}</span>
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-white/50">{t('Connect DataForSEO to unlock live keyword, SERP, and volume data.')}</p>
              </>
            )}
            <Link
              to="/settings"
              onClick={onClose}
              className="focus-ring mt-3 flex h-8 items-center justify-between rounded-lg bg-white/[0.07] px-2.5 text-[11.5px] font-medium text-white/75 transition hover:bg-white/[0.12] hover:text-white"
            >
              <span className="inline-flex items-center gap-1.5">
                <Settings size={13} strokeWidth={2} /> {t('Settings & usage')}
              </span>
              <ChevronRight size={13} />
            </Link>
          </div>
          {isKeywordView ? (
            <div className="mt-2.5 flex items-center gap-1.5 px-2 text-[10px] text-white/30">
              <Sparkles size={11} /> {t('Powered by DataForSEO')}
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}
