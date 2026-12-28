import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Printer, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { LogoMark } from '../components/Logo';
import { ReportDocument } from '../components/ReportDocument';
import { LocaleSelect } from '../i18n/LocaleSelect';
import { useI18n } from '../i18n/I18nProvider';

export function LocalReportPage() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  const detailQuery = useQuery({
    queryKey: ['local-report', id],
    queryFn: () => api.localReport(id),
    enabled: Boolean(id),
    retry: false,
  });

  const snapshot = detailQuery.data?.snapshot;

  useEffect(() => {
    if (snapshot) {
      document.title = `${snapshot.title} — ${snapshot.branding.agencyName}`;
      return () => {
        document.title = 'Queryfern — Keyword research';
      };
    }
  }, [snapshot]);

  if (detailQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 text-[13px] font-medium text-muted shadow-[var(--shadow-card)]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-ink" aria-hidden="true" />
          {t('Loading report…')}
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !snapshot) {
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
              <AlertTriangle size={22} className="text-bad" />
            </span>
            <h1 className="font-display mt-4 text-[24px] font-semibold tracking-[-0.03em] text-ink">{t('Could not load report')}</h1>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              {detailQuery.error instanceof Error ? detailQuery.error.message : t('Report not found.')}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => void detailQuery.refetch()} className="btn btn-dark btn-sm">
                <RefreshCw size={14} /> {t('Try again')}
              </button>
              <Link to="/reports" className="btn btn-ghost btn-sm">
                <ArrowLeft size={14} /> {t('Back to reports')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper px-3 py-4 sm:px-6 sm:py-8 print:bg-white print:p-0">
      <div className="report-no-print mx-auto mb-4 flex max-w-[1120px] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/reports" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} /> {t('Reports')}
          </Link>
          <div className="flex items-center gap-2.5">
            <LogoMark size={30} />
            <span className="font-display text-[19px] font-semibold tracking-[-0.04em] text-ink">queryfern</span>
            <span className="rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.1em] text-muted">
              {t('Local report')}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LocaleSelect compact />
          <button type="button" onClick={() => window.print()} className="btn btn-dark btn-sm">
            <Printer size={14} /> {t('Print / Save as PDF')}
          </button>
        </div>
      </div>
      <ReportDocument snapshot={snapshot} />
      <p className="report-no-print mx-auto mt-4 max-w-[1120px] text-center text-[11px] leading-relaxed text-muted-2">
        {t('Local report snapshot stored by Queryfern · use Print / Save as PDF to send it to a client.')}
      </p>
    </div>
  );
}
