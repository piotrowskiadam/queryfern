import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock3, Play, RefreshCw, Save, Timer } from 'lucide-react';
import type { AgencyRefreshSchedule, AgencyRefreshScheduleStatus, KeywordList } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { useLocations } from '../lib/hooks';
import { defaultLanguageFor } from '../lib/keywords';
import { formatCost, formatDate, formatNumber, formatRelative } from '../lib/format';
import { Modal } from '../components/Modal';
import { LocationSelect } from '../components/LocationSelect';
import { ErrorPanel } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n/I18nProvider';

function statusBadgeClass(status: AgencyRefreshScheduleStatus): string {
  if (status === 'success') return 'border-good/25 bg-good/10 text-good';
  if (status === 'partial') return 'border-amber/35 bg-amber/10 text-warn-text';
  if (status === 'failed') return 'border-danger-border bg-danger-bg text-danger-text';
  if (status === 'running') return 'border-sky/35 bg-sky/10 text-ink-2';
  return 'border-line bg-surface-2 text-muted';
}

function statusLabelKey(status: AgencyRefreshScheduleStatus): string {
  switch (status) {
    case 'running':
      return 'Running';
    case 'success':
      return 'Success';
    case 'partial':
      return 'Completed with warnings';
    case 'skipped':
      return 'Skipped';
    case 'failed':
      return 'Failed';
    default:
      return 'Not run yet';
  }
}

function scheduleSlotHours(runsPerDay: 1 | 2, startHourUtc: number): number[] {
  return runsPerDay === 2 ? [startHourUtc, (startHourUtc + 12) % 24] : [startHourUtc];
}

function ProjectScheduleModal({ list, open, onClose }: { list: KeywordList; open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const locationsQuery = useLocations();
  const locations = locationsQuery.data?.locations || [];

  const scheduleQuery = useQuery({
    queryKey: ['project-schedule', list.id],
    queryFn: () => api.projectRefreshSchedule(list.id),
    enabled: open,
    staleTime: 5_000,
    refetchInterval: (query) => (query.state.data?.schedule.lastStatus === 'running' ? 3_000 : 15_000),
  });
  const schedule = scheduleQuery.data?.schedule;

  const [enabled, setEnabled] = useState(false);
  const [runsPerDay, setRunsPerDay] = useState<1 | 2>(1);
  const [startHourUtc, setStartHourUtc] = useState(3);
  const [includeSerp, setIncludeSerp] = useState(true);
  const [locCode, setLocCode] = useState(2840);
  const [langCode, setLangCode] = useState('en');
  const [error, setError] = useState<string | null>(null);
  const initialized = useRef(false);

  const applySchedule = (next: AgencyRefreshSchedule) => {
    setEnabled(next.enabled);
    setRunsPerDay(next.runsPerDay);
    setStartHourUtc(next.startHourUtc);
    setIncludeSerp(next.includeSerp);
    setLocCode(next.locationCode);
    setLangCode(next.languageCode);
  };

  useEffect(() => {
    if (!open) {
      initialized.current = false;
      return;
    }
    if (schedule && !initialized.current) {
      initialized.current = true;
      applySchedule(schedule);
    }
  }, [open, schedule]);

  const activeLocation = locations.find((entry) => entry.code === locCode) || locations[0];
  const activeLanguage = defaultLanguageFor(activeLocation, langCode);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.updateProjectRefreshSchedule(list.id, {
        enabled,
        runsPerDay,
        startHourUtc,
        includeSerp,
        locationCode: locCode,
        languageCode: activeLanguage,
      }),
    onSuccess: (data) => {
      setError(null);
      applySchedule(data.schedule);
      queryClient.setQueryData(['project-schedule', list.id], data);
      queryClient.invalidateQueries({ queryKey: ['project-schedule', list.id] });
      toast(t('Scheduled refresh settings saved.'), 'success');
    },
    onError: (err) => setError(err instanceof ApiClientError || err instanceof Error ? err.message : t('Could not save the schedule.')),
  });

  const runNowMutation = useMutation({
    mutationFn: () => api.runProjectRefreshScheduleNow(list.id),
    onSuccess: () => {
      toast(t('Scheduled refresh started. It runs in the background; this status card updates automatically.'), 'info');
      queryClient.invalidateQueries({ queryKey: ['project-schedule', list.id] });
    },
    onError: (err) => toast(err instanceof ApiClientError || err instanceof Error ? err.message : t('Could not start the scheduled refresh.'), 'error'),
  });

  const slotHours = useMemo(() => scheduleSlotHours(runsPerDay, startHourUtc), [runsPerDay, startHourUtc]);
  const slotLabel = slotHours.map((hour) => `${String(hour).padStart(2, '0')}:00 UTC`).join(' · ');
  const running = schedule?.lastStatus === 'running' || runNowMutation.isPending;
  const summary = schedule?.lastSummary || null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Scheduled refresh')}
      description={t('Automatically refresh keywords in “{project}”, its tracked-domain positions, and optional SERP snapshots on a daily or twice-daily UTC schedule.', { project: list.name })}
      breadcrumb={t('Keyword list')}
      size="xl"
      footer={
        <button type="button" className="btn btn-dark" onClick={onClose}>
          {t('Close')}
        </button>
      }
    >
      {scheduleQuery.isLoading && !schedule ? (
        <div className="space-y-3">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton h-24 w-full rounded-2xl" />
        </div>
      ) : scheduleQuery.isError ? (
        <ErrorPanel error={scheduleQuery.error} onRetry={() => void scheduleQuery.refetch()} title={t('Could not load the refresh schedule')} />
      ) : schedule ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold ${enabled ? 'border-good/25 bg-good/10 text-good' : 'border-line bg-surface-2 text-muted'}`}>
              <CalendarClock size={13} /> {enabled ? t('Enabled') : t('Disabled')}
            </span>
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-start">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 rounded-2xl border border-line bg-surface-2/55 px-4 py-3.5">
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-ink">{t('Enable scheduled refresh')}</div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                  {t('Runs in the Agency server process (no external cron needed). If the server is offline at a scheduled time, the next check runs after it starts.')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={t('Enable scheduled refresh')}
                onClick={() => setEnabled((value) => !value)}
                className={`focus-ring relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition ${
                  enabled ? 'border-contrast bg-contrast' : 'border-line-strong bg-surface'
                }`}
              >
                <span
                  className={`absolute left-0 top-0.5 h-[18px] w-[18px] rounded-full shadow-sm transition-transform ${
                    enabled ? 'translate-x-[22px] bg-lime' : 'translate-x-0.5 bg-line-strong'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="project-schedule-runs">
                  {t('Runs per day')}
                </label>
                <select
                  id="project-schedule-runs"
                  className="input"
                  value={runsPerDay}
                  onChange={(event) => setRunsPerDay(Number(event.target.value) === 2 ? 2 : 1)}
                >
                  <option value={1}>{t('Once a day')}</option>
                  <option value={2}>{t('Twice a day (every 12 hours)')}</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="project-schedule-hour">
                  {t('First run hour (UTC)')}
                </label>
                <select
                  id="project-schedule-hour"
                  className="input"
                  value={startHourUtc}
                  onChange={(event) => setStartHourUtc(Math.min(23, Math.max(0, Number(event.target.value))))}
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <option key={hour} value={hour}>
                      {String(hour).padStart(2, '0')}:00 UTC
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-2">
                  {t('Schedule times: {times}', { times: slotLabel })}
                </p>
              </div>
            </div>

            <div>
              <div className="label">{t('Market for scheduled refresh')}</div>
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-2/50 px-2 py-1.5">
                <LocationSelect
                  locations={locations}
                  locationCode={locCode}
                  languageCode={activeLanguage}
                  onSelect={(nextLoc, nextLang) => {
                    setLocCode(nextLoc);
                    setLangCode(nextLang);
                  }}
                  align="left"
                  size="sm"
                />
                <span className="text-[11.5px] text-muted">
                  {activeLocation
                    ? `${activeLocation.name} · ${activeLocation.languages.find((entry) => entry.code === activeLanguage)?.name || activeLanguage}`
                    : t('Loading markets…')}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-2">
                {t('Only keywords in this project are refreshed for the selected market.')}
              </p>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface-2/45 px-4 py-3">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--color-lime)]"
                checked={includeSerp}
                onChange={(event) => setIncludeSerp(event.target.checked)}
              />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-ink">{t('Also refresh SERP snapshots')}</span>
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">
                  {t('Fetches one fast top-10 Google SERP preview per unique keyword (not the slow full report with resolved links/backlinks, which stays on-demand).')}
                </span>
              </span>
            </label>

            <div className="flex items-start gap-2.5 rounded-2xl border border-amber/35 bg-amber/10 px-4 py-3 text-[11.5px] leading-relaxed text-warn-text">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                {t('Scheduled runs spend DataForSEO credit every time. The workspace monthly budget cap is enforced: if the cap is already reached the run is skipped, and remaining requests stop when it is hit mid-run. Exact cost is recorded in usage and shown after each run.')}
              </span>
            </div>

            {error ? (
              <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] leading-relaxed text-danger-text">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {error}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="btn btn-dark btn-sm">
                <Save size={14} /> {saveMutation.isPending ? t('Saving…') : t('Save schedule')}
              </button>
              <button
                type="button"
                disabled={running || runNowMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      t('Run the scheduled refresh for “{project}” now?\n\nThis refreshes all keywords in this project, its tracked positions, and SERP snapshots for the selected market from DataForSEO and charges the workspace account.', { project: list.name }),
                    )
                  ) {
                    runNowMutation.mutate();
                  }
                }}
                className="btn btn-ghost btn-sm"
              >
                {running ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />} {t('Run now')}
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-line bg-surface-2/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-ink">{t('Last scheduled run')}</div>
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold ${statusBadgeClass(schedule.lastStatus)}`}>
                {schedule.lastStatus === 'running' ? <RefreshCw size={11} className="animate-spin" /> : <CheckCircle2 size={11} />}
                {t(statusLabelKey(schedule.lastStatus))}
              </span>
            </div>

            <div className="grid gap-2 text-[11.5px] text-muted">
              <div className="flex items-center gap-2">
                <Clock3 size={13} className="shrink-0 text-ink-3" />
                <span>
                  {t('Last attempt:')} <span className="font-medium text-ink-2">{schedule.lastRunAt ? formatDate(schedule.lastRunAt, { time: true }) : t('Never run yet')}</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Timer size={13} className="shrink-0 text-ink-3" />
                <span>
                  {t('Next run:')}{' '}
                  <span className="font-medium text-ink-2">
                    {schedule.nextRunAt
                      ? `${formatDate(schedule.nextRunAt, { time: true })} (${new Date(schedule.nextRunAt).toISOString().slice(11, 16)} UTC)`
                      : t('Disabled')}
                  </span>
                </span>
              </div>
            </div>

            {schedule.lastMessage ? (
              <p className={`rounded-xl border px-3 py-2.5 text-[11.5px] leading-relaxed ${schedule.lastStatus === 'failed' ? 'border-danger-border bg-danger-bg text-danger-text' : schedule.lastStatus === 'skipped' ? 'border-line bg-surface text-muted' : 'border-line bg-surface text-ink-2'}`}>
                {schedule.lastMessage}
              </p>
            ) : null}

            {summary ? (
              <div className="space-y-3 border-t border-line/80 pt-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
                    <div className="text-[10.5px] font-medium text-muted">{t('Keyword overviews')}</div>
                    <div className="mt-1 font-display text-[21px] font-semibold leading-none text-ink tnum">
                      {formatNumber(summary.overviewFetched)}
                      <span className="ml-1 font-sans text-[11px] font-normal text-muted-2">/ {formatNumber(summary.uniqueKeywords)}</span>
                    </div>
                    {summary.overviewMissing > 0 ? <div className="mt-1 text-[10.5px] text-warn-text">{t('{count} missing', { count: summary.overviewMissing })}</div> : null}
                  </div>
                  <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
                    <div className="text-[10.5px] font-medium text-muted">{t('Domain positions')}</div>
                    <div className="mt-1 font-display text-[21px] font-semibold leading-none text-ink tnum">
                      {formatNumber(summary.positionsFound)}
                      <span className="ml-1 font-sans text-[11px] font-normal text-muted-2">/ {formatNumber(summary.positionsChecked)}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
                    <div className="text-[10.5px] font-medium text-muted">{t('SERP snapshots')}</div>
                    <div className="mt-1 font-display text-[21px] font-semibold leading-none text-ink tnum">
                      {formatNumber(summary.serpFetched)}
                      {summary.serpFailed > 0 ? <span className="ml-1 font-sans text-[11px] font-normal text-bad">({summary.serpFailed} {t('failed')})</span> : null}
                    </div>
                  </div>
                  <div className="rounded-xl border border-line bg-contrast px-3 py-2.5 text-contrast-text">
                    <div className="text-[10.5px] font-medium text-white/55">{t('Actual API cost')}</div>
                    <div className="mt-1 font-display text-[21px] font-semibold leading-none text-lime tnum">{formatCost(summary.cost.total)}</div>
                  </div>
                </div>
                <p className="text-[10.5px] leading-relaxed text-muted-2">
                  {t('Market: {market} · finished {time} · took {duration}s', {
                    market: `${summary.market.locationName} (${summary.market.languageName})`,
                    time: formatRelative(summary.refreshedAt),
                    duration: (summary.durationMs / 1000).toFixed(1),
                  })}
                </p>
                {summary.warnings.length ? (
                  <ul className="space-y-1 rounded-xl border border-amber/30 bg-amber/10 px-3 py-2 text-[11px] leading-relaxed text-warn-text">
                    {summary.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                ) : null}
                {summary.failures.length ? (
                  <div className="rounded-xl border border-danger-border bg-danger-bg px-3 py-2 text-[11px] leading-relaxed text-danger-text">
                    <div className="font-semibold">{t('{count} failed steps', { count: summary.failures.length })}</div>
                    <ul className="mt-1 space-y-1">
                      {summary.failures.slice(0, 5).map((failure, index) => (
                        <li key={index}>
                          <span className="font-medium">{failure.scope}:</span> {failure.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-[11.5px] leading-relaxed text-muted-2">
                {t('No scheduled run has completed yet. Enable the schedule or use Run now to test it.')}
              </p>
            )}
          </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

export function ProjectScheduleButton({ list }: { list: KeywordList }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-ghost btn-sm"
        title={t('Schedule automatic refresh for this project')}
      >
        <CalendarClock size={14} /> {t('Schedule')}
      </button>
      <ProjectScheduleModal list={list} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
