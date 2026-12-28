import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ExplorePage } from '../pages/ExplorePage';
import { ListsPage } from '../pages/ListsPage';
import { ErrorPanel } from '../components/StateBlocks';
import { useAgencyAuth } from './AuthProvider';
import { ChangePasswordPage, LoginPage, SetupPage } from './AuthPages';
import { AgencyAppShell } from './AgencyAppShell';
import { AgencySettingsPage } from './AgencySettingsPage';
import { AgencyListDetailPage } from './AgencyListDetailPage';
import { AgencyReportsPage } from './AgencyReportsPage';
import { PublicReportPage } from './PublicReportPage';
import { useI18n } from '../i18n/I18nProvider';

export function AgencyApp() {
  const { t } = useI18n();
  const location = useLocation();
  const { me, loading, needsSetup, bootError, refresh } = useAgencyAuth();

  // Public client report links never require a session or workspace shell.
  if (location.pathname.startsWith('/r/')) {
    return (
      <Routes>
        <Route path="/r/:token" element={<PublicReportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 text-[13px] font-medium text-muted shadow-[var(--shadow-card)]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden="true" />
          {t('Loading Queryfern Agency…')}
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="w-full max-w-[520px]">
          <div className="card p-6">
            <div className="flex items-start gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-3.5 text-[13px] text-danger-text">
              <AlertTriangle size={17} className="mt-0.5 shrink-0 text-bad" />
              <div>
                <div className="font-semibold">{t('Could not connect to Queryfern Agency')}</div>
                <p className="mt-1 text-[12px] leading-relaxed">{bootError}</p>
              </div>
            </div>
            <div className="mt-5 flex justify-center">
              <button type="button" onClick={() => void refresh()} className="btn btn-dark btn-sm">
                <RefreshCw size={14} /> {t('Try again')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!me) {
    return needsSetup ? <SetupPage /> : <LoginPage />;
  }

  if (me.mustChangePassword) {
    return <ChangePasswordPage />;
  }

  return (
    <Routes>
      <Route element={<AgencyAppShell />}>
        <Route index element={<ExplorePage />} />
        <Route path="lists" element={<ListsPage />} />
        <Route path="lists/:id" element={<AgencyListDetailPage />} />
        <Route path="reports" element={<AgencyReportsPage />} />
        <Route path="settings" element={<AgencySettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
