import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { Building2, LogOut, Menu, Settings2 } from 'lucide-react';
import { Sidebar } from '../components/Sidebar';
import { SearchBar } from '../components/SearchBar';
import { useStatus } from '../lib/hooks';
import { useAgencyAuth } from './AuthProvider';
import { useI18n } from '../i18n/I18nProvider';

export function AgencyAppShell() {
  const { t } = useI18n();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);
  const statusQuery = useStatus();
  const configured = Boolean(statusQuery.data?.auth.configured);
  const { me, role, logout } = useAgencyAuth();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const isHome = location.pathname === '/';
  const hasQuery = searchParams.has('q');
  const showSearch = !isHome || hasQuery;
  const pageLabel = location.pathname.startsWith('/lists/')
    ? t('Keyword lists')
    : location.pathname === '/lists'
      ? t('Keyword lists')
      : location.pathname === '/reports'
        ? t('Client reports')
        : location.pathname === '/settings'
          ? t('Settings')
          : t('Workspace');

  return (
    <div className="min-h-screen bg-paper">
      <Sidebar
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        accountEnabled={role === 'admin'}
        showReports
        brandLogoUrl={me?.workspace.logoUrl}
        brandName={me?.workspace.agencyName || me?.workspace.name || 'Agency logo'}
      />
      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/88 backdrop-blur-md">
          <div className="flex h-[64px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="focus-ring grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-line-strong lg:hidden"
              aria-label={t('Open navigation')}
            >
              <Menu size={18} />
            </button>
            {showSearch ? (
              <div className="min-w-0 flex-1">
                <SearchBar variant="compact" />
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-muted">
                <span className="hidden font-medium text-ink sm:inline">{isHome ? me?.workspace.agencyName || me?.workspace.name || t('Workspace') : 'Queryfern Agency'}</span>
                {!isHome ? (
                  <>
                    <span className="hidden text-muted-2 sm:inline">/</span>
                    <span className="hidden sm:inline">{pageLabel}</span>
                  </>
                ) : null}
                <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] font-medium text-muted md:inline-flex">
                  <Building2 size={11} /> {me?.workspace.name} · {role}
                </span>
                <span className="font-display text-[17px] font-semibold text-ink sm:hidden">{isHome ? t('Workspace') : pageLabel}</span>
              </div>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {!showSearch ? (
                <span className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-muted md:inline-flex">
                  <span className={`h-1.5 w-1.5 rounded-full ${configured ? 'bg-good' : 'bg-amber'}`} />
                  {configured ? t('DataForSEO connected') : t('API key needed')}
                </span>
              ) : null}
              <Link
                to="/settings"
                className="focus-ring hidden h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[12px] font-medium text-ink-2 transition hover:border-line-strong sm:inline-flex"
              >
                <Settings2 size={15} strokeWidth={1.9} />
                {t('Settings')}
              </Link>
              <div className="hidden items-center gap-2 border-l border-line pl-2 sm:flex">
                <div className="text-right leading-tight">
                  <div className="max-w-[140px] truncate text-[11.5px] font-semibold text-ink">{me?.user.name || me?.user.email}</div>
                  <div className="text-[10px] capitalize text-muted">{t(role === 'admin' ? 'Admin' : 'Editor')}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="focus-ring grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-muted transition hover:border-line-strong hover:text-ink"
                  title={t('Sign out')}
                  aria-label={t('Sign out')}
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>
          </div>
        </header>
        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
