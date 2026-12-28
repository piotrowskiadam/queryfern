import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FileText,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { CreateReportInput, KeywordList, ReportCreateResponse, ReportSectionId } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { useLocations } from '../lib/hooks';
import { getMarketPrefs, saveMarketPrefs } from '../lib/recent';
import { defaultLanguageFor } from '../lib/keywords';
import { formatCost } from '../lib/format';
import { Modal } from '../components/Modal';
import { LocationSelect } from '../components/LocationSelect';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n/I18nProvider';

const SECTION_OPTIONS: Array<{ id: ReportSectionId; label: string; description: string }> = [
  { id: 'summary', label: 'Summary', description: 'KPI cards and tracked-domain snapshot' },
  { id: 'keywords', label: 'Keyword table', description: 'Volume, difficulty, CPC, intent, trend, and SERP features' },
  { id: 'positions', label: 'Organic positions', description: 'Tracked domain positions for the selected keywords' },
  { id: 'notes', label: 'Notes & recommendations', description: 'Your plain-text notes for the client' },
];

function defaultSections(hasTargetDomain: boolean): ReportSectionId[] {
  return hasTargetDomain ? ['summary', 'keywords', 'positions', 'notes'] : ['summary', 'keywords', 'notes'];
}

export function PublishReportButton({ list }: { list: KeywordList }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const locationsQuery = useLocations();
  const locations = locationsQuery.data?.locations || [];
  const prefs = getMarketPrefs();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(`${list.name} — ${t('keyword report')}`);
  const [locCode, setLocCode] = useState(prefs.locationCode);
  const [langCode, setLangCode] = useState(prefs.languageCode);
  const [sections, setSections] = useState<ReportSectionId[]>(() => defaultSections(Boolean(list.targetDomain)));
  const [notes, setNotes] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [password, setPassword] = useState('');
  const [refresh, setRefresh] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<ReportCreateResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const activeLocation = locations.find((entry) => entry.code === locCode) || locations[0];
  const activeLanguage = defaultLanguageFor(activeLocation, langCode);

  useEffect(() => {
    if (!open) return;
    setTitle(`${list.name} — ${t('keyword report')}`);
    setLocCode(prefs.locationCode);
    setLangCode(prefs.languageCode);
    setSections(defaultSections(Boolean(list.targetDomain)));
    setNotes('');
    setExpiresAt('');
    setPassword('');
    setRefresh(false);
    setError(null);
    setCreated(null);
    setCopied(false);
    // Reset only when the dialog opens; prefs/list are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const estimateQuery = useQuery({
    queryKey: ['report-refresh-estimate', list.id, locCode, activeLanguage],
    queryFn: () => api.projectsRefreshEstimate({ location: locCode, language: activeLanguage, listIds: [list.id] }),
    enabled: open && refresh && Boolean(list.keywords.length) && Boolean(activeLocation),
    staleTime: 0,
    retry: false,
  });

  const hasPositions = Boolean(list.targetDomain);
  const selectedCount = useMemo(() => sections.length, [sections]);

  const toggleSection = (id: ReportSectionId) => {
    setSections((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError(t('Enter a report title.'));
      return;
    }
    if (!sections.length) {
      setError(t('Choose at least one section to include.'));
      return;
    }
    if (!list.keywords.length) {
      setError(t('Add keywords to this list before publishing a report.'));
      return;
    }
    let expiryIso: string | null = null;
    if (expiresAt) {
      const date = new Date(expiresAt);
      if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
        setError(t('Report expiry must be a valid future date.'));
        return;
      }
      expiryIso = date.toISOString();
    }
    if (password && password.length < 4) {
      setError(t('Report password must be at least 4 characters, or leave it blank.'));
      return;
    }
    const body: CreateReportInput = {
      projectId: list.id,
      title: title.trim(),
      location: locCode,
      language: activeLanguage,
      sections,
      notes: notes.trim() || undefined,
      expiresAt: expiryIso,
      password: password || null,
      refresh,
    };
    setSubmitting(true);
    try {
      const response = await api.createReport(body);
      saveMarketPrefs({ locationCode: locCode, languageCode: activeLanguage });
      setCreated(response);
      queryClient.invalidateQueries({ queryKey: ['agency-reports'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : t('Could not publish the report.'));
    } finally {
      setSubmitting(false);
    }
  };

  const copyShareUrl = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(created.shareUrl);
      setCopied(true);
      toast(t('Report link copied.'), 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast(t('Could not copy the report link. Select and copy it manually.'), 'error');
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-dark btn-sm" title={t('Publish a read-only report link for this list')}>
        <FileText size={14} /> {t('Publish report')}
      </button>

      <Modal
        open={open}
        onClose={() => {
          if (submitting) return;
          setOpen(false);
        }}
        title={created ? t('Report published') : t('Publish client report')}
        description={
          created
            ? t('Share this read-only link with your client. It works without an account and never exposes credentials, costs, or internal workspace data.')
            : t('Create an immutable read-only snapshot of this keyword list. Clients open a link — no client account is required.')
        }
        breadcrumb={t('Agency reports')}
        size="lg"
        footer={
          created ? (
            <>
              <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">
                {t('Done')}
              </button>
              <button type="button" onClick={() => void copyShareUrl()} className="btn btn-soft">
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('Copied') : t('Copy link')}
              </button>
              <a href={created.shareUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                <ExternalLink size={14} /> {t('Open report')}
              </a>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setOpen(false)} disabled={submitting} className="btn btn-ghost">
                {t('Cancel')}
              </button>
              <button type="submit" form="publish-report-form" disabled={submitting || !list.keywords.length} className="btn btn-primary">
                {submitting ? t('Publishing…') : refresh ? t('Refresh & publish report') : t('Publish report')}
              </button>
            </>
          )
        }
      >
        {created ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-good/25 bg-good/10 px-4 py-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-good/15 text-good">
                <ShieldCheck size={18} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-ink">{created.report.title}</div>
                <div className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                  {created.report.projectName} · {created.report.snapshotVersion === 1 ? t('Snapshot v1') : t('Snapshot v{version}', { version: created.report.snapshotVersion })}
                  {created.report.passwordProtected ? ` · ${t('password protected')}` : ''}
                  {created.report.expiresAt ? ` · ${t('expires')} ${new Date(created.report.expiresAt).toLocaleDateString()}` : ''}
                </div>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="published-report-url">
                {t('Share link')} <span className="font-normal text-muted-2">({t('shown only once')})</span>
              </label>
              <div className="flex items-center gap-2">
                <input id="published-report-url" readOnly value={created.shareUrl} className="input font-mono text-[11px] sm:text-[12px]" onFocus={(event) => event.currentTarget.select()} />
                <button type="button" onClick={() => void copyShareUrl()} className="btn btn-ghost btn-sm shrink-0">
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? t('Copied') : t('Copy')}
                </button>
              </div>
            </div>
            <div className="rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-[11.5px] leading-relaxed text-warn-text">
              {t('Queryfern stores only a hash of this link token. If you lose the link, publish a new report version to generate a new share URL; you can revoke this link at any time from Reports.')}
            </div>
          </div>
        ) : (
          <form id="publish-report-form" onSubmit={submit} className="space-y-5">
            <div>
              <label className="label" htmlFor="report-title">
                {t('Report title')}
              </label>
              <input id="report-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={140} placeholder={t('Client keyword report')} />
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <div className="label">{t('Market for the report')}</div>
                <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-2/50 px-2 py-1.5">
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
                    {activeLocation ? `${activeLocation.name} · ${activeLocation.languages.find((entry) => entry.code === activeLanguage)?.name || activeLanguage}` : t('Loading markets…')}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-2">{t('Metrics and positions are fetched or read from cache for this market.')}</p>
              </div>
              <div className="rounded-2xl border border-line bg-surface-2/50 px-4 py-3">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">{t('Included keywords')}</div>
                <div className="mt-1 font-display text-[26px] font-semibold leading-none text-ink tnum">{list.keywords.length}</div>
                <div className="mt-1 text-[11px] text-muted-2">{t('of')} {list.keywords.length} {t('in this list')}</div>
              </div>
            </div>

            <fieldset>
              <legend className="label">{t('Sections')}</legend>
              <div className="mt-1 grid gap-2 sm:grid-cols-2">
                {SECTION_OPTIONS.map((option) => {
                  const disabled = option.id === 'positions' && !hasPositions;
                  const checked = sections.includes(option.id);
                  return (
                    <label
                      key={option.id}
                      className={`flex items-start gap-3 rounded-2xl border px-3.5 py-3 transition ${
                        disabled ? 'cursor-not-allowed border-line/60 bg-surface-2/30 opacity-55' : 'cursor-pointer border-line bg-surface-2/45 hover:border-line-strong'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 accent-[var(--color-lime)]"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleSection(option.id)}
                      />
                      <span className="min-w-0">
                        <span className="block text-[12.5px] font-semibold text-ink">{t(option.label)}</span>
                        <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                          {disabled ? t('Set a tracked domain on this list to include positions.') : t(option.description)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {!selectedCount ? <p className="mt-1.5 text-[11.5px] text-bad">{t('Choose at least one section.')}</p> : null}
            </fieldset>

            <div>
              <label className="label" htmlFor="report-notes">
                {t('Notes & recommendations')} <span className="font-normal text-muted-2">({t('optional, plain text')})</span>
              </label>
              <textarea
                id="report-notes"
                className="input min-h-[104px] resize-y"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={4000}
                placeholder={t('Add context, priorities, or next steps for the client…')}
              />
              <div className="mt-1 text-right text-[10.5px] text-muted-2">{notes.length}/4000</div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="report-expiry">
                  {t('Expires after')} <span className="font-normal text-muted-2">({t('optional')})</span>
                </label>
                <input
                  id="report-expiry"
                  type="datetime-local"
                  className="input"
                  value={expiresAt}
                  min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)}
                  onChange={(event) => setExpiresAt(event.target.value)}
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-2">{t('Leave empty for a link that stays active until revoked.')}</p>
              </div>
              <div>
                <label className="label" htmlFor="report-password">
                  {t('Password protection')} <span className="font-normal text-muted-2">({t('optional')})</span>
                </label>
                <div className="relative">
                  <LockKeyhole size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-2" />
                  <input
                    id="report-password"
                    type="password"
                    className="input pl-8"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={4}
                    maxLength={200}
                    autoComplete="new-password"
                    placeholder={t('At least 4 characters')}
                  />
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted-2">{t('Recipients enter this once to unlock the report. You can change or remove it later.')}</p>
              </div>
            </div>

            <div className={`rounded-2xl border px-4 py-3.5 ${refresh ? 'border-amber/35 bg-amber/10' : 'border-line bg-surface-2/45'}`}>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[var(--color-lime)]"
                  checked={refresh}
                  onChange={(event) => setRefresh(event.target.checked)}
                />
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                    <RefreshCw size={13} /> {t('Refresh live data before publishing')}
                  </span>
                  <span className="mt-1 block text-[11.5px] leading-relaxed text-muted">
                    {refresh
                      ? t('Queryfern will bypass the cache and fetch fresh keyword overviews and tracked-domain positions from DataForSEO. This is charged to the workspace usage ledger.')
                      : t('Without live refresh, the report uses cached metrics and positions only — no DataForSEO charges. Keywords without cached data are still listed, with empty metrics.')}
                  </span>
                </span>
              </label>
              {refresh ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-amber/25 pt-3 text-[11.5px] text-warn-text">
                  {estimateQuery.isLoading ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber/40 border-t-warn-text" aria-hidden="true" />
                      {t('Calculating estimated cost…')}
                    </>
                  ) : estimateQuery.isError ? (
                    <span>{t('Could not estimate cost. The actual DataForSEO cost will still be recorded in workspace usage.')}</span>
                  ) : estimateQuery.data ? (
                    <span>
                      {t('Estimated DataForSEO cost:')} <strong className="font-semibold">{formatCost(estimateQuery.data.estimate.totalCost)}</strong> ({list.keywords.length} {list.keywords.length === 1 ? t('keyword') : t('keywords')}
                      {hasPositions ? ` + ${t('domain positions')}` : ''}). {t('Actual cost is usually close and recorded after publishing.')}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] leading-relaxed text-danger-text">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {error}
              </div>
            ) : null}
          </form>
        )}
      </Modal>
    </>
  );
}
