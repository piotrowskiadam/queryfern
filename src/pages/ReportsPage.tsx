import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock3, FileText, FolderKanban, Plus, Printer, RefreshCw, Trash2 } from 'lucide-react';
import type { LocalReportMetadata } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { formatDate, formatRelative } from '../lib/format';
import { Panel } from '../components/Panel';
import { ErrorPanel } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n/I18nProvider';

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError || error instanceof Error ? error.message : fallback;
}

export function ReportsPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const reportsQuery = useQuery({
    queryKey: ['local-reports'],
    queryFn: () => api.localReports(),
    staleTime: 10_000,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteLocalReport(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['local-reports'] });
      toast(t('Report deleted.'), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not delete the report.')), 'error'),
  });

  const reports = reportsQuery.data?.reports || [];
  const refreshedCount = reports.filter((report) => report.refreshed).length;

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">{t('Reports')}</div>
          <h1 className="font-display mt-2 text-[36px] font-semibold leading-[1.02] tracking-[-0.04em] text-ink sm:text-[44px]">{t('Client-ready reports')}</h1>
          <p className="mt-3 max-w-[720px] text-[14px] leading-relaxed text-muted">
            {t('Create report snapshots from your keyword lists, review them in one clean view, and print or save them as PDFs to send to clients.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/lists" className="btn btn-primary btn-sm">
            <Plus size={14} /> {t('Create from a list')}
          </Link>
          <button type="button" onClick={() => void reportsQuery.refetch()} disabled={reportsQuery.isFetching} className="btn btn-ghost btn-sm">
            <RefreshCw size={14} className={reportsQuery.isFetching ? 'animate-spin' : ''} /> {t('Refresh')}
          </button>
        </div>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted"><FileText size={13} /> {t('Reports')}</div>
          <div className="mt-2 font-display text-[29px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{reports.length}</div>
          <div className="mt-1.5 text-[11px] text-muted-2">{t('Saved snapshots')}</div>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted"><RefreshCw size={13} /> {t('Refreshed live')}</div>
          <div className="mt-2 font-display text-[29px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{refreshedCount}</div>
          <div className="mt-1.5 text-[11px] text-muted-2">{t('Others use cached metrics — no DataForSEO charges')}</div>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted"><Printer size={13} /> {t('PDF export')}</div>
          <div className="mt-2 font-display text-[22px] font-semibold leading-none tracking-[-0.03em] text-ink">{t('Print / Save as PDF')}</div>
          <div className="mt-2 text-[11px] text-muted-2">{t('Open a report and use the print button to download a client-ready PDF.')}</div>
        </div>
      </div>

      <div className="mt-6">
        {reportsQuery.isLoading && !reports.length ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="skeleton h-[104px] w-full rounded-2xl" />
            ))}
          </div>
        ) : reportsQuery.isError ? (
          <ErrorPanel error={reportsQuery.error} onRetry={() => void reportsQuery.refetch()} title={t('Could not load reports')} />
        ) : reports.length === 0 ? (
          <Panel title={t('No reports yet')} subtitle={t('Open a keyword list and choose Create report to build your first snapshot.')}>
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface-2/40 px-6 py-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-contrast text-lime">
                <FileText size={22} />
              </span>
              <h3 className="font-display mt-4 text-[19px] font-semibold text-ink">{t('Turn keyword research into a polished report')}</h3>
              <p className="mt-1.5 max-w-[520px] text-[12.5px] leading-relaxed text-muted">
                {t('Choose a keyword list, pick a market and sections, optionally add notes, then review the report and save it as a PDF for your client.')}
              </p>
              <Link to="/lists" className="btn btn-primary btn-sm mt-5">
                <FolderKanban size={14} /> {t('Open keyword lists')}
              </Link>
            </div>
          </Panel>
        ) : (
          <div className="space-y-2.5">
            {reports.map((report) => (
              <ReportRow
                key={report.id}
                report={report}
                deleting={deleteMutation.isPending}
                onDelete={() => {
                  if (window.confirm(t('Delete “{title}” permanently?\n\nThis removes the local report snapshot from Queryfern. It cannot be undone.', { title: report.title }))) {
                    deleteMutation.mutate(report.id);
                  }
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ReportRow({ report, deleting, onDelete }: { report: LocalReportMetadata; deleting: boolean; onDelete: () => void }) {
  const { t } = useI18n();
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-4 shadow-[var(--shadow-card)] sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink">{report.title}</h3>
            <span className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[10.5px] font-medium text-muted">
              {t('Snapshot v{version}', { version: report.snapshotVersion })}
            </span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${report.refreshed ? 'border-amber/30 bg-amber/10 text-warn-text' : 'border-good/25 bg-good/10 text-good'}`}>
              {report.refreshed ? t('Refreshed live') : t('Cached snapshot')}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted">
            <span className="font-medium text-ink-2">{report.projectName}</span>
            <span className="text-muted-2">·</span>
            <span>{report.keywordCount} {report.keywordCount === 1 ? t('keyword') : t('keywords')}</span>
            <span className="text-muted-2">·</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={13} /> {t('Created')} {formatRelative(report.createdAt)}</span>
            {report.dataAsOf ? (
              <>
                <span className="text-muted-2">·</span>
                <span>{t('Data as of')} {formatDate(report.dataAsOf, { time: true })}</span>
              </>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link to={`/reports/${report.id}`} className="btn btn-primary btn-xs">
            <FileText size={12} /> {t('Open report')}
          </Link>
          <button
            type="button"
            disabled={deleting}
            onClick={onDelete}
            className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger-hover hover:text-bad disabled:opacity-35"
            title={t('Delete report')}
            aria-label={t('Delete {title}', { title: report.title })}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
