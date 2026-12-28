import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  Clock3,
  Eye,
  FileText,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type { ReportMetadata, UpdateReportInput } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { formatDate, formatRelative } from '../lib/format';
import { Modal } from '../components/Modal';
import { Panel } from '../components/Panel';
import { ErrorPanel } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { useAgencyAuth } from './AuthProvider';
import { ReportDocument } from '../components/ReportDocument';
import { useI18n } from '../i18n/I18nProvider';

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError || error instanceof Error ? error.message : fallback;
}

function statusStyle(status: ReportMetadata['status']): string {
  if (status === 'revoked') return 'bg-danger-bg text-danger-text border-danger-border';
  if (status === 'expired') return 'bg-amber/15 text-warn-text border-amber/30';
  return 'bg-good/10 text-good border-good/25';
}

function statusLabel(status: ReportMetadata['status'], t: (source: string) => string): string {
  if (status === 'revoked') return t('Revoked');
  if (status === 'expired') return t('Expired');
  return t('Active');
}

function toLocalDateTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function EditReportModal({
  report,
  open,
  onClose,
}: {
  report: ReportMetadata | null;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [title, setTitle] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [password, setPassword] = useState('');
  const [removePassword, setRemovePassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !report) return;
    setTitle(report.title);
    setExpiresAt(toLocalDateTime(report.expiresAt));
    setPassword('');
    setRemovePassword(false);
    setError(null);
  }, [open, report?.id, report?.title, report?.expiresAt, report?.passwordProtected]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!report) throw new Error(t('Report not selected.'));
      let expiryIso: string | null = null;
      if (expiresAt) {
        const date = new Date(expiresAt);
        if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
          throw new Error(t('Expiry must be a valid future date, or leave it empty for no expiry.'));
        }
        expiryIso = date.toISOString();
      }
      if (!removePassword && password && password.length < 4) {
        throw new Error(t('Report password must be at least 4 characters, or leave it blank to keep the current one.'));
      }
      const body: UpdateReportInput = { title: title.trim(), expiresAt: expiryIso };
      if (removePassword) body.password = null;
      else if (password) body.password = password;
      return api.updateReport(report.id, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agency-reports'] });
      queryClient.invalidateQueries({ queryKey: ['agency-report'] });
      toast(t('Report settings updated.'), 'success');
      onClose();
    },
    onError: (err) => setError(errorText(err, t('Could not update the report.'))),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Edit report settings')}
      description={t('Change the title, expiry, or password. The published keyword data and positions stay immutable.')}
      breadcrumb={t('Agency reports')}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="submit" form="edit-report-form" className="btn btn-primary" disabled={mutation.isPending || !title.trim()}>
            {mutation.isPending ? t('Saving…') : t('Save changes')}
          </button>
        </>
      }
    >
      <form
        id="edit-report-form"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          mutation.mutate();
        }}
      >
        <div>
          <label className="label" htmlFor="edit-report-title">
            {t('Report title')}
          </label>
          <input id="edit-report-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} />
        </div>
        <div>
          <label className="label" htmlFor="edit-report-expiry">
            {t('Expires after')} <span className="font-normal text-muted-2">({t('leave empty for no expiry')})</span>
          </label>
          <input
            id="edit-report-expiry"
            type="datetime-local"
            className="input"
            value={expiresAt}
            min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
            onChange={(event) => setExpiresAt(event.target.value)}
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-2">{t('Extending an expired report’s expiry makes its original link active again unless it was revoked.')}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface-2/45 p-4">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-ink">
            <LockKeyhole size={14} /> {t('Password protection')}
            {report?.passwordProtected ? (
              <span className="rounded-full bg-lime/35 px-2 py-0.5 text-[10px] font-semibold text-ink-2">{t('Currently protected')}</span>
            ) : (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">{t('Not set')}</span>
            )}
          </div>
          {report?.passwordProtected ? (
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] text-ink-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-lime)]" checked={removePassword} onChange={(event) => setRemovePassword(event.target.checked)} />
              {t('Remove password protection')}
            </label>
          ) : null}
          {!removePassword ? (
            <div className="mt-3">
              <label className="label" htmlFor="edit-report-password">
                {report?.passwordProtected ? t('New password (leave blank to keep current)') : t('Set a password')}
              </label>
              <input
                id="edit-report-password"
                type="password"
                className="input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={4}
                maxLength={200}
                autoComplete="new-password"
                placeholder={t('At least 4 characters')}
              />
            </div>
          ) : null}
        </div>
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] leading-relaxed text-danger-text">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {error}
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

function PreviewReportModal({ reportId, onClose }: { reportId: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const detailQuery = useQuery({
    queryKey: ['agency-report', reportId],
    queryFn: () => api.agencyReport(reportId!),
    enabled: Boolean(reportId),
    retry: false,
  });
  return (
    <Modal
      open={Boolean(reportId)}
      onClose={onClose}
      title={detailQuery.data?.report.title || t('Report preview')}
      description={t('This is the exact read-only snapshot recipients see on the public report link.')}
      breadcrumb={t('Agency reports')}
      size="xl"
      footer={
        <button type="button" className="btn btn-dark" onClick={onClose}>
          {t('Close preview')}
        </button>
      }
    >
      {detailQuery.isLoading ? (
        <div className="space-y-3">
          <div className="skeleton h-9 w-64 rounded-xl" />
          <div className="skeleton h-24 w-full rounded-2xl" />
          <div className="skeleton h-56 w-full rounded-2xl" />
        </div>
      ) : detailQuery.isError || !detailQuery.data ? (
        <ErrorPanel error={detailQuery.error || new Error(t('Report not found.'))} onRetry={() => void detailQuery.refetch()} title={t('Could not load report preview')} />
      ) : (
        <div className="rounded-2xl bg-paper p-3 sm:p-5">
          <ReportDocument snapshot={detailQuery.data.snapshot} />
        </div>
      )}
    </Modal>
  );
}

export function AgencyReportsPage() {
  const { t } = useI18n();
  const { me, role } = useAgencyAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isAdmin = role === 'admin';
  const reportsQuery = useQuery({
    queryKey: ['agency-reports'],
    queryFn: () => api.agencyReports(),
    staleTime: 10_000,
  });
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [editReport, setEditReport] = useState<ReportMetadata | null>(null);

  const revokeMutation = useMutation({
    mutationFn: (id: string) => api.revokeReport(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agency-reports'] });
      queryClient.invalidateQueries({ queryKey: ['agency-report'] });
      toast(t('Report link revoked.'), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not revoke the report.')), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteReport(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agency-reports'] });
      toast(t('Report deleted.'), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not delete the report.')), 'error'),
  });

  const reports = reportsQuery.data?.reports || [];
  const activeCount = reports.filter((report) => report.status === 'active').length;
  const totalViews = reports.reduce((sum, report) => sum + report.viewCount, 0);

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">{t('Agency reports')}</div>
          <h1 className="font-display mt-2 text-[36px] font-semibold leading-[1.02] tracking-[-0.04em] text-ink sm:text-[44px]">{t('Client reports')}</h1>
          <p className="mt-3 max-w-[720px] text-[14px] leading-relaxed text-muted">
            {t('Publish immutable, read-only snapshots from any keyword list and share them as links. Clients never need an account and never see DataForSEO credentials, costs, or your workspace data.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/lists" className="btn btn-primary btn-sm">
            <Plus size={14} /> {t('Publish from a list')}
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
          <div className="mt-1.5 text-[11px] text-muted-2">{activeCount} {activeCount === 1 ? t('active link') : t('active links')}</div>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted"><Eye size={13} /> {t('Report views')}</div>
          <div className="mt-2 font-display text-[29px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{totalViews}</div>
          <div className="mt-1.5 text-[11px] text-muted-2">{t('Tracked without storing raw IP addresses')}</div>
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted"><Users size={13} /> {t('Your role')}</div>
          <div className="mt-2 font-display text-[29px] font-semibold capitalize leading-none tracking-[-0.03em] text-ink">{role || 'editor'}</div>
          <div className="mt-1.5 text-[11px] text-muted-2">
            {isAdmin ? t('You can manage and delete any workspace report.') : t('You can manage reports you published.')}
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-line bg-surface-2/55 px-4 py-3 text-[12px] leading-relaxed text-muted">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-ink-3" />
        <span>
          {t('Share links contain a secret token that is shown')} <strong className="font-semibold text-ink">{t('only once')}</strong> {t('when you publish. Queryfern stores only its hash. To replace a lost link, publish a new report version from the keyword list; you can revoke or delete old links here.')}
        </span>
      </div>

      <div className="mt-6">
        {reportsQuery.isLoading && !reports.length ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="skeleton h-[104px] w-full rounded-2xl" />
            ))}
          </div>
        ) : reportsQuery.isError ? (
          <ErrorPanel error={reportsQuery.error} onRetry={() => void reportsQuery.refetch()} title={t('Could not load client reports')} />
        ) : reports.length === 0 ? (
          <Panel title={t('No reports published yet')} subtitle={t('Open a keyword list and choose Publish report to create your first read-only client link.')}>
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface-2/40 px-6 py-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-contrast text-lime">
                <FileText size={22} />
              </span>
              <h3 className="font-display mt-4 text-[19px] font-semibold text-ink">{t('Turn research into a client-ready report')}</h3>
              <p className="mt-1.5 max-w-[520px] text-[12.5px] leading-relaxed text-muted">
                {t('Choose a keyword list, pick a market and sections, optionally add notes, expiry, and a password, then publish an immutable snapshot.')}
              </p>
              <Link to="/lists" className="btn btn-primary btn-sm mt-5">
                <Plus size={14} /> {t('Open keyword lists')}
              </Link>
            </div>
          </Panel>
        ) : (
          <div className="space-y-2.5">
            {reports.map((report) => {
              const canManage = isAdmin || report.createdBy?.id === me?.user.id;
              return (
                <div key={report.id} className="rounded-2xl border border-line bg-surface px-4 py-4 shadow-[var(--shadow-card)] sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink">{report.title}</h3>
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${statusStyle(report.status)}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" /> {statusLabel(report.status, t)}
                        </span>
                        {report.passwordProtected ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[10.5px] font-medium text-muted">
                            <LockKeyhole size={11} /> {t('Password')}
                          </span>
                        ) : null}
                        {report.supersedesReportId ? (
                          <span className="rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[10.5px] font-medium text-muted">{t('New version')}</span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted">
                        <span className="font-medium text-ink-2">{report.projectName}</span>
                        <span className="text-muted-2">·</span>
                        <span>{t('Snapshot v{version}', { version: report.snapshotVersion })}</span>
                        <span className="text-muted-2">·</span>
                        <span>{t('Published')} {formatRelative(report.publishedAt || report.createdAt)}</span>
                        {report.createdBy ? (
                          <>
                            <span className="text-muted-2">·</span>
                            <span>{t('by')} {report.createdBy.name}</span>
                          </>
                        ) : null}
                        <span className="text-muted-2">·</span>
                        <span className="font-mono text-[10.5px]" title={t('Last 6 characters of the share token')}>
                          {t('link')} ••••••{report.tokenHint}
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-muted">
                        <span className="inline-flex items-center gap-1.5 font-medium text-ink-2">
                          <Eye size={13} /> {report.viewCount} {report.viewCount === 1 ? t('view') : t('views')}
                          {report.lastViewedAt ? <span className="font-normal text-muted-2">· {t('last')} {formatRelative(report.lastViewedAt)}</span> : null}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 size={13} />
                          {report.expiresAt ? `${t('Expires')} ${formatDate(report.expiresAt, { time: true })}` : t('No expiry')}
                        </span>
                        {report.revokedAt ? (
                          <span className="inline-flex items-center gap-1.5 text-bad">{t('Revoked')} {formatDate(report.revokedAt, { time: true })}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => setPreviewId(report.id)} className="btn btn-ghost btn-xs">
                        <Eye size={12} /> {t('Preview')}
                      </button>
                      {canManage && report.status !== 'revoked' ? (
                        <button type="button" onClick={() => setEditReport(report)} className="btn btn-ghost btn-xs">
                          <Pencil size={12} /> {t('Edit')}
                        </button>
                      ) : null}
                      {canManage && report.status === 'active' ? (
                        <button
                          type="button"
                          disabled={revokeMutation.isPending}
                          onClick={() => {
                            if (window.confirm(t('Revoke “{title}”?\n\nThe link stops working immediately for everyone who has it. This cannot be undone.', { title: report.title }))) {
                              revokeMutation.mutate(report.id);
                            }
                          }}
                          className="btn btn-ghost btn-xs"
                        >
                          <Ban size={12} /> {t('Revoke')}
                        </button>
                      ) : null}
                      {isAdmin ? (
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            if (window.confirm(t('Delete “{title}” permanently?\n\nIts view history is deleted too. This cannot be undone.', { title: report.title }))) {
                              deleteMutation.mutate(report.id);
                            }
                          }}
                          className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger-hover hover:text-bad disabled:opacity-35"
                          title={t('Delete report')}
                          aria-label={t('Delete {title}', { title: report.title })}
                        >
                          <Trash2 size={13} />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PreviewReportModal reportId={previewId} onClose={() => setPreviewId(null)} />
      <EditReportModal report={editReport} open={Boolean(editReport)} onClose={() => setEditReport(null)} />
    </div>
  );
}
