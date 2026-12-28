import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, FileLock2, LockKeyhole, Printer, RefreshCw } from 'lucide-react';
import type { ReportSnapshot } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { LogoMark } from '../components/Logo';
import { ReportDocument } from '../components/ReportDocument';
import { useI18n } from '../i18n/I18nProvider';
import { LocaleSelect } from '../i18n/LocaleSelect';

type PublicState =
  | { kind: 'loading' }
  | { kind: 'unavailable'; message: string }
  | { kind: 'network'; message: string }
  | { kind: 'password'; submitting: boolean; error: string | null }
  | { kind: 'ready'; snapshot: ReportSnapshot };

export function PublicReportPage() {
  const { t } = useI18n();
  const { token = '' } = useParams();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [state, setState] = useState<PublicState>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      const response = await api.publicReport(token);
      if (response.passwordRequired) setState({ kind: 'password', submitting: false, error: null });
      else setState({ kind: 'ready', snapshot: response.snapshot });
    } catch (error) {
      if (error instanceof ApiClientError && (error.status === 404 || error.code === 'REPORT_UNAVAILABLE')) {
        setState({ kind: 'unavailable', message: t('This report link is unavailable. It may have expired or been revoked.') });
      } else {
        setState({ kind: 'network', message: error instanceof Error ? error.message : t('Could not load this report.') });
      }
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (state.kind === 'ready') document.title = `${state.snapshot.title} — ${state.snapshot.branding.agencyName}`;
  }, [state]);

  const unlock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (state.kind !== 'password') return;
    if (!password) {
      setState({ ...state, error: t('Enter the report password.') });
      return;
    }
    setState({ ...state, submitting: true, error: null });
    try {
      const response = await api.unlockPublicReport(token, password);
      if (response.passwordRequired) {
        setState({ kind: 'password', submitting: false, error: t('Incorrect report password.') });
      } else {
        setState({ kind: 'ready', snapshot: response.snapshot });
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        setState({ kind: 'password', submitting: false, error: t('Incorrect report password.') });
      } else if (error instanceof ApiClientError && (error.status === 404 || error.code === 'REPORT_UNAVAILABLE')) {
        setState({ kind: 'unavailable', message: t('This report link is unavailable. It may have expired or been revoked.') });
      } else {
        setState({ kind: 'password', submitting: false, error: error instanceof Error ? error.message : t('Could not unlock this report.') });
      }
    }
  };

  if (state.kind === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 text-[13px] font-medium text-muted shadow-[var(--shadow-card)]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden="true" />
          {t('Loading report…')}
        </div>
      </div>
    );
  }

  if (state.kind === 'unavailable' || state.kind === 'network') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-10">
        <div className="w-full max-w-[480px]">
          <div className="mb-3 flex justify-end"><LocaleSelect compact /></div>
          <div className="mb-5 flex items-center justify-center gap-2.5">
            <LogoMark size={34} />
            <span className="font-display text-[21px] font-semibold tracking-[-0.04em] text-ink">queryfern</span>
          </div>
          <div className="card p-6 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-surface-2 text-muted">
              {state.kind === 'unavailable' ? <FileLock2 size={22} /> : <AlertTriangle size={22} className="text-bad" />}
            </span>
            <h1 className="font-display mt-4 text-[24px] font-semibold tracking-[-0.03em] text-ink">
              {state.kind === 'unavailable' ? t('Report unavailable') : t('Could not load report')}
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{state.message}</p>
            {state.kind === 'network' ? (
              <button type="button" onClick={() => void load()} className="btn btn-dark btn-sm mt-5">
                <RefreshCw size={14} /> {t('Try again')}
              </button>
            ) : (
              <p className="mt-4 text-[11.5px] leading-relaxed text-muted-2">{t('Ask the agency that shared this link for a new report link.')}</p>
            )}
          </div>
          <p className="mt-4 text-center text-[11px] text-muted-2">{t('Read-only client report · no account required')}</p>
        </div>
      </div>
    );
  }

  if (state.kind === 'password') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-10">
        <div className="w-full max-w-[440px]">
          <div className="mb-3 flex justify-end"><LocaleSelect compact /></div>
          <div className="mb-5 flex items-center justify-center gap-2.5">
            <LogoMark size={34} />
            <span className="font-display text-[21px] font-semibold tracking-[-0.04em] text-ink">queryfern</span>
          </div>
          <div className="card p-6 sm:p-7">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              <LockKeyhole size={13} className="text-ink-3" /> {t('Protected report')}
            </div>
            <h1 className="font-display mt-3 text-[28px] font-semibold leading-tight tracking-[-0.035em] text-ink">{t('Enter report password')}</h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{t('This client report is password protected. Enter the password shared with you by the agency.')}</p>
            <form onSubmit={unlock} className="mt-5 space-y-4">
              <div>
                <label className="label" htmlFor="public-report-password">
                  {t('Password')}
                </label>
                <div className="relative">
                  <input
                    id="public-report-password"
                    type={showPassword ? 'text' : 'password'}
                    className="input pr-10"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="off"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="focus-ring absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                    aria-label={showPassword ? t('Hide password') : t('Show password')}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              {state.error ? (
                <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] leading-relaxed text-danger-text">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {state.error}
                </div>
              ) : null}
              <button type="submit" disabled={state.submitting} className="btn btn-primary h-11 w-full">
                {state.submitting ? t('Unlocking…') : t('View report')}
              </button>
            </form>
          </div>
          <p className="mt-4 text-center text-[11px] text-muted-2">{t('Read-only client report · no account required')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper px-3 py-4 sm:px-6 sm:py-8 print:bg-white print:p-0">
      <div className="report-no-print mx-auto mb-4 flex max-w-[1120px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <LogoMark size={30} />
          <span className="font-display text-[19px] font-semibold tracking-[-0.04em] text-ink">queryfern</span>
          <span className="rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.1em] text-muted">
            {t('Client report')}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <LocaleSelect compact />
          <button type="button" onClick={() => window.print()} className="btn btn-dark btn-sm">
            <Printer size={14} /> {t('Print / Save as PDF')}
          </button>
        </div>
      </div>
      <ReportDocument snapshot={state.snapshot} />
      <p className="report-no-print mx-auto mt-4 max-w-[1120px] text-center text-[11px] leading-relaxed text-muted-2">
        {t('Read-only snapshot shared via Queryfern · no account required · ask the agency for a new link if this one expires or is revoked.')}
      </p>
    </div>
  );
}
