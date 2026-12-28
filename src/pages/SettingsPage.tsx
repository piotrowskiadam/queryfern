import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Unplug,
  Wallet,
} from 'lucide-react';
import { api, ApiClientError } from '../lib/api';
import { useAccount, useStatus } from '../lib/hooks';
import { Hint, Panel } from '../components/Panel';
import { ErrorPanel } from '../components/StateBlocks';
import { AppearancePanel } from '../components/AppearancePanel';
import { useToast } from '../components/Toast';
import { formatCost, formatCurrency, formatDate, formatRelative } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

const DATA_MAP: Array<[string, string]> = [
  ['Search volume', 'Keyword Overview → keyword_info.search_volume — 12-month average monthly searches from Google Ads, for the selected market.'],
  ['Keyword Difficulty', 'Keyword Overview → keyword_properties.keyword_difficulty — DataForSEO’s 0–100 ranking-difficulty score for the top 10 organic results.'],
  ['CPC & paid competition', 'Keyword Overview → keyword_info.cpc, competition, low/high top-of-page bid — Google Ads estimates in USD.'],
  ['Search intent', 'Keyword Overview → search_intent_info — DataForSEO’s in-house informational / commercial / transactional / navigational model.'],
  ['Traffic potential', 'Ranked Keywords → metrics.organic.etv for the #1 page, limited to its top-10 ranking keywords. An ETV-based estimate of the traffic you could win at #1.'],
  ['Core keyword', 'Keyword Overview → keyword_properties.core_keyword — DataForSEO’s synonym-cluster core keyword, grouping closely related queries under one broader concept.'],
  ['Global volume & by country', 'Clickstream Global Search Volume → worldwide clickstream estimate with country distribution. Loaded on demand (~$0.18) and cached for 30 days.'],
  ['Matching terms', 'DataForSEO Labs → Keyword Suggestions. Terms match = broad word match; Phrase match = exact phrase; highly similar synonyms are collapsed.'],
  ['Related terms', 'DataForSEO Labs → Related Keywords, with selectable graph depth 1–3.'],
  ['Search suggestions', 'Google Ads → Keywords For Keywords (top 100 by volume), enriched with DataForSEO Labs → Bulk Keyword Difficulty and Search Intent. Not Google autocomplete.'],
  ['Keyword ideas preview', 'Top five results from the currently selected Matching terms query (Terms match by default).'],
  ['SERP overview', 'Live Google Organic SERP Advanced (top 10, desktop) + resolved publisher redirects + Backlinks bulk ranks and backlink counts. Estimated traffic applies this query’s volume to DataForSEO’s CTR curve; traffic value multiplies by CPC.'],
  ['Keyword lists', 'Stored locally by Queryfern in .data/lists.json — not synced to DataForSEO.'],
];

export function SettingsPage() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const statusQuery = useStatus();
  const status = statusQuery.data;
  const configured = Boolean(status?.auth.configured);
  const accountQuery = useAccount(configured);
  const account = accountQuery.data?.account;

  const [method, setMethod] = useState<'key' | 'login'>('key');
  const [apiKey, setApiKey] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);
  const [cap, setCap] = useState('');
  const [ttl, setTtl] = useState('168');
  const [prefError, setPrefError] = useState<string | null>(null);

  useEffect(() => {
    if (!status) return;
    setCap(status.settings.budgetCap > 0 ? String(status.settings.budgetCap) : '');
    setTtl(String(status.settings.cacheTtlHours));
  }, [status?.settings.budgetCap, status?.settings.cacheTtlHours]);

  // Usage, cache counts, and balance should be fresh when opening this page.
  useEffect(() => {
    statusQuery.refetch();
    if (configured) accountQuery.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshBalance = useMutation({
    mutationFn: () => api.account(true),
    onSuccess: (data) => {
      queryClient.setQueryData(['account'], { account: data.account });
      toast(t('Balance refreshed from DataForSEO.'), 'success');
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : t('Could not refresh the balance.'), 'error'),
  });

  const saveCredentials = useMutation({
    mutationFn: () => (method === 'key' ? api.saveCredentials({ apiKey }) : api.saveCredentials({ login, password })),
    onSuccess: (data) => {
      queryClient.setQueryData(['account'], { account: data.account });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      setApiKey('');
      setLogin('');
      setPassword('');
      setCredError(null);
      setShowSecret(false);
      toast(t('Connected to DataForSEO as {login}.', { login: data.account.loginMasked }), 'success');
    },
    onError: (error) => {
      setCredError(error instanceof ApiClientError ? error.message : t('Could not save credentials.'));
    },
  });

  const disconnect = useMutation({
    mutationFn: () => api.disconnectCredentials(),
    onSuccess: (data) => {
      queryClient.removeQueries({ queryKey: ['account'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      if (data.status.auth.configured) {
        toast(t('Saved key removed. Queryfern is now using the environment credentials.'), 'success');
      } else {
        toast(t('Saved DataForSEO key disconnected.'), 'success');
      }
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : t('Could not disconnect the key.'), 'error'),
  });

  const savePreferences = useMutation({
    mutationFn: () => {
      const capNumber = cap.trim() === '' ? 0 : Number(cap);
      const ttlNumber = ttl.trim() === '' ? 168 : Number(ttl);
      if (!Number.isFinite(capNumber) || capNumber < 0) throw new Error(t('Budget cap must be $0 or a positive amount.'));
      if (!Number.isFinite(ttlNumber) || ttlNumber < 1 || ttlNumber > 720) throw new Error(t('Cache lifetime must be between 1 and 720 hours.'));
      return api.updatePreferences({ budgetCap: capNumber, cacheTtlHours: Math.round(ttlNumber) });
    },
    onSuccess: () => {
      setPrefError(null);
      queryClient.invalidateQueries({ queryKey: ['status'] });
      toast(t('Spending and cache preferences saved.'), 'success');
    },
    onError: (error) => {
      const message = error instanceof ApiClientError || error instanceof Error ? error.message : t('Could not save preferences.');
      setPrefError(message);
    },
  });

  const clearCache = useMutation({
    mutationFn: () => api.clearCache(),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['status'] });
      toast(t('Cleared {count} cached responses.', { count: data.removed }), 'success');
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : t('Could not clear the cache.'), 'error'),
  });

  const submitCredentials = (event: React.FormEvent) => {
    event.preventDefault();
    setCredError(null);
    if (method === 'key' && !apiKey.trim()) {
      setCredError(t('Paste your Base64 DataForSEO API key.'));
      return;
    }
    if (method === 'login' && (!login.trim() || !password)) {
      setCredError(t('Enter both your API login and password.'));
      return;
    }
    saveCredentials.mutate();
  };

  const confirmClearCache = () => {
    if (!status) return;
    const ok = window.confirm(t('Clear {count} cached API responses?\n\nFuture requests for the same data will be fetched live from DataForSEO and charged again. Saved keyword lists and recent searches are not affected.', { count: status.cache.entries }));
    if (ok) clearCache.mutate();
  };

  if (statusQuery.isLoading || !status) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="skeleton h-4 w-20" />
        <div className="skeleton mt-3 h-10 w-96 rounded-xl" />
        <div className="skeleton mt-3 h-4 w-[520px]" />
        <div className="card mt-8 h-64 p-6">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton mt-6 h-28 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (statusQuery.isError) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-8 sm:px-6 lg:px-8">
        <ErrorPanel error={statusQuery.error} onRetry={() => statusQuery.refetch()} title={t('Could not load settings')} />
      </div>
    );
  }

  const sourceLabel = status.auth.source === 'settings' ? t('Saved in Queryfern') : status.auth.source === 'env' ? t('Environment variables') : t('Not connected');

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="eyebrow">{t('Settings')}</div>
      <h1 className="font-display mt-2 text-[36px] font-semibold leading-[1.02] tracking-[-0.04em] text-ink sm:text-[44px]">{t('Appearance, connection & usage')}</h1>
      <p className="mt-3 max-w-[680px] text-[14px] leading-relaxed text-muted">
        {t('Personalize how Queryfern looks, connect DataForSEO, set spending guardrails, and see exactly how each keyword-research metric is sourced.')}
      </p>

      <div className="mt-8 space-y-5">
        <AppearancePanel />

        {/* Connection */}
        <Panel
          title={t('DataForSEO connection')}
          subtitle={t('Credentials stay on the Queryfern server and are sent only to DataForSEO over HTTPS. They are never returned to the browser.')}
          action={
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold ${configured ? 'border-good/25 bg-good/10 text-good' : 'border-amber/35 bg-amber/10 text-warn-text'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${configured ? 'bg-good' : 'bg-amber'}`} />
              {configured ? t('Connected') : t('Not connected')}
            </span>
          }
        >
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div>
              {configured ? (
                <div className="rounded-2xl border border-line bg-surface-2/60 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-contrast text-lime">
                        <BadgeCheck size={19} strokeWidth={1.9} />
                      </span>
                      <div>
                        <div className="text-[13.5px] font-semibold text-ink">{status.auth.loginMasked}</div>
                        <div className="mt-0.5 text-[11.5px] text-muted">Source: {sourceLabel}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => refreshBalance.mutate()}
                      disabled={refreshBalance.isPending}
                      className="focus-ring grid h-8 w-8 place-items-center rounded-full border border-line bg-surface text-muted transition hover:text-ink disabled:opacity-40"
                      title={t('Refresh balance from DataForSEO')}
                      aria-label={t('Refresh balance')}
                    >
                      <RefreshCw size={13} className={refreshBalance.isPending ? 'animate-spin' : ''} />
                    </button>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-muted">
                        <Wallet size={12} /> Account balance
                      </div>
                      <div className="mt-1.5 font-display text-[27px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">
                        {accountQuery.isLoading ? '•••' : account ? formatCurrency(account.balance, { cents: true }) : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
                      <div className="text-[10.5px] font-medium text-muted">{t('Total deposited')}</div>
                      <div className="mt-1.5 text-[21px] font-semibold leading-none tracking-[-0.02em] text-ink tnum">
                        {accountQuery.isLoading ? '•••' : account ? formatCurrency(account.totalDeposited, { cents: false }) : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
                      <div className="text-[10.5px] font-medium text-muted">{t('Daily request cap')}</div>
                      <div className="mt-1 text-[15px] font-semibold text-ink tnum">{account?.dailyLimit != null ? account.dailyLimit.toLocaleString() : '—'}</div>
                    </div>
                    <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
                      <div className="text-[10.5px] font-medium text-muted">{t('Account spend today')}</div>
                      <div className="mt-1 text-[15px] font-semibold text-ink tnum">{account?.dailyUsed != null ? formatCurrency(account.dailyUsed, { cents: true }) : '—'}</div>
                    </div>
                  </div>
                  {account ? (
                    <p className="mt-3 text-[11px] leading-relaxed text-muted-2">
                      Balance refreshed {formatRelative(account.fetchedAt)}. Daily spend includes every DataForSEO request on this account, not only Queryfern&apos;s.
                    </p>
                  ) : accountQuery.isError ? (
                    <p className="mt-3 text-[11.5px] text-bad">Could not refresh the account balance. {accountQuery.error instanceof Error ? accountQuery.error.message : ''}</p>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-col rounded-2xl border border-amber/30 bg-amber/10 p-5">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber/20 text-warn-text">
                    <KeyRound size={18} strokeWidth={1.9} />
                  </span>
                  <h3 className="mt-3.5 font-display text-[19px] font-semibold text-ink">{t('No DataForSEO key connected')}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-warn-text">
                    {t('Paste your API key to start fetching keyword overviews, ideas, SERPs, and global volume. You can find your credentials at app.dataforseo.com/api-access.')}
                  </p>
                </div>
              )}
              {status.auth.source === 'env' ? (
                <p className="mt-3 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">
                  {t('Queryfern is using DATAFORSEO_API_KEY (or login/password) from its environment. Saving a key below overrides the environment value until you disconnect it.')}
                </p>
              ) : null}
              {status.auth.source === 'settings' ? (
                <button
                  type="button"
                  onClick={() => disconnect.mutate()}
                  disabled={disconnect.isPending}
                  className="btn btn-ghost btn-sm mt-3 text-bad hover:border-bad/30 hover:bg-danger-hover"
                >
                  <Unplug size={14} /> {disconnect.isPending ? t('Disconnecting…') : t('Disconnect saved key')}
                </button>
              ) : null}
            </div>

            <form onSubmit={submitCredentials} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13.5px] font-semibold text-ink">{configured ? t('Use different credentials') : t('Connect your account')}</h3>
                <div className="inline-flex rounded-full border border-line bg-surface-2 p-0.5" role="tablist" aria-label={t('Credential method')}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === 'key'}
                    onClick={() => {
                      setMethod('key');
                      setCredError(null);
                    }}
                    className={`focus-ring rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${method === 'key' ? 'bg-contrast text-contrast-text' : 'text-muted hover:text-ink'}`}
                  >
                    API key
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={method === 'login'}
                    onClick={() => {
                      setMethod('login');
                      setCredError(null);
                    }}
                    className={`focus-ring rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${method === 'login' ? 'bg-contrast text-contrast-text' : 'text-muted hover:text-ink'}`}
                  >
                    {t('Login + password')}
                  </button>
                </div>
              </div>

              {method === 'key' ? (
                <div className="mt-4">
                  <label className="label" htmlFor="dfs-api-key">
                    {t('DataForSEO API key (Base64)')}
                  </label>
                  <div className="relative">
                    <input
                      id="dfs-api-key"
                      type={showSecret ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(event) => setApiKey(event.target.value)}
                      placeholder={t('Paste your Base64-encoded login:password key')}
                      autoComplete="off"
                      spellCheck={false}
                      className="input pr-10 font-mono text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((value) => !value)}
                      className="focus-ring absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                      aria-label={showSecret ? t('Hide key') : t('Show key')}
                    >
                      {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                    {t("On DataForSEO's API access page, your key is")} <span className="font-mono text-[10.5px]">Base64(login:password)</span>. {t('You can paste either that Base64 string or the raw')} <span className="font-mono text-[10.5px]">login:password</span> {t('pair.')}
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="label" htmlFor="dfs-login">
                      {t('API login')}
                    </label>
                    <input
                      id="dfs-login"
                      value={login}
                      onChange={(event) => setLogin(event.target.value)}
                      placeholder={t('you@example.com')}
                      autoComplete="off"
                      spellCheck={false}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="dfs-password">
                      {t('API password')}
                    </label>
                    <div className="relative">
                      <input
                        id="dfs-password"
                        type={showSecret ? 'text' : 'password'}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder={t('Your DataForSEO API password')}
                        autoComplete="off"
                        className="input pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSecret((value) => !value)}
                        className="focus-ring absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                        aria-label={showSecret ? t('Hide password') : t('Show password')}
                      >
                        {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {credError ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] leading-relaxed text-danger-text">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" />
                  <span>{credError}</span>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button type="submit" disabled={saveCredentials.isPending} className="btn btn-dark btn-sm">
                  <ShieldCheck size={14} />
                  {saveCredentials.isPending ? t('Testing connection…') : t('Test & save key')}
                </button>
                <a href="https://app.dataforseo.com/api-access" target="_blank" rel="noopener noreferrer" className="focus-ring rounded text-[12px] font-semibold text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink">
                  Open DataForSEO API access ↗
                </a>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-2">
                {t("Queryfern tests the credential against DataForSEO's account endpoint before saving it. Nothing is stored if the test fails.")}
              </p>
            </form>
          </div>
        </Panel>

        {/* Usage & spending */}
        <Panel
          title={t('Usage & spending controls')}
          subtitle={t('Every live DataForSEO request Queryfern makes is logged with the actual cost DataForSEO reports. Balance comes from your DataForSEO account.')}
          action={
            configured ? (
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
                <Wallet size={13} /> {account ? formatCurrency(account.balance, { cents: true }) : '—'} balance
              </span>
            ) : null
          }
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11.5px] font-medium text-muted">{t('Tracked spend today')}</div>
              <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatCost(status.usage.today)}</div>
              <div className="mt-2 text-[11px] text-muted-2">{t('Reset at 00:00 UTC')}</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11.5px] font-medium text-muted">{t('Tracked spend this month')}</div>
              <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatCost(status.usage.month)}</div>
              <div className="mt-2 text-[11px] text-muted-2">{status.usage.monthCalls} live request{status.usage.monthCalls === 1 ? '' : 's'} this month</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11.5px] font-medium text-muted">{t('Tracked spend all time')}</div>
              <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatCost(status.usage.total)}</div>
              <div className="mt-2 text-[11px] text-muted-2">{status.usage.calls} request{status.usage.calls === 1 ? '' : 's'} recorded</div>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
              <div className="text-[11.5px] font-medium text-muted">{t('Local cache')}</div>
              <div className="mt-2 font-display text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{status.cache.entries}</div>
              <div className="mt-2 text-[11px] text-muted-2">responses · {(status.cache.bytes / 1024 / 1024).toFixed(2)} MB</div>
            </div>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <h3 className="text-[13.5px] font-semibold text-ink">{t('Spending guardrails')}</h3>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{t('The monthly cap blocks new live requests once tracked spend for the current UTC month reaches it. Cached responses remain available.')}</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="budget-cap">
                    {t('Monthly budget cap (USD)')}
                  </label>
                  <input
                    id="budget-cap"
                    type="number"
                    min={0}
                    step={0.5}
                    value={cap}
                    onChange={(event) => setCap(event.target.value)}
                    placeholder={t('No cap')}
                    className="input input-sm tnum"
                  />
                  <p className="mt-1.5 text-[10.5px] text-muted-2">{t('Leave empty or 0 for no cap.')}</p>
                </div>
                <div>
                  <label className="label" htmlFor="cache-ttl">
                    {t('Cache lifetime (hours)')}
                  </label>
                  <input
                    id="cache-ttl"
                    type="number"
                    min={1}
                    max={720}
                    step={1}
                    value={ttl}
                    onChange={(event) => setTtl(event.target.value)}
                    className="input input-sm tnum"
                  />
                  <p className="mt-1.5 text-[10.5px] text-muted-2">{t('Keyword data & ideas: 1–720 h. SERP: max 12 h.')}</p>
                </div>
              </div>
              {prefError ? (
                <p className="mt-3 flex items-start gap-1.5 text-[12px] text-bad">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {prefError}
                </p>
              ) : null}
              <div className="mt-3.5 flex flex-wrap gap-2.5">
                <button type="button" onClick={() => savePreferences.mutate()} disabled={savePreferences.isPending} className="btn btn-dark btn-sm">
                  <Save size={14} /> {savePreferences.isPending ? t('Saving…') : t('Save preferences')}
                </button>
                <button type="button" onClick={confirmClearCache} disabled={clearCache.isPending || status.cache.entries === 0} className="btn btn-ghost btn-sm">
                  <Database size={14} /> {clearCache.isPending ? t('Clearing…') : t('Clear local cache')}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface-2/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[13.5px] font-semibold text-ink">{t('Recent live requests')}</h3>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-2">last {Math.min(status.usage.recent.length, 10)}</span>
              </div>
              {status.usage.recent.length === 0 ? (
                <div className="flex flex-col items-center rounded-xl border border-dashed border-line px-4 py-8 text-center">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl bg-surface text-muted">
                    <CheckCircle2 size={18} />
                  </span>
                  <p className="mt-3 text-[12.5px] font-medium text-ink">{t('No live requests yet')}</p>
                  <p className="mt-1 max-w-[280px] text-[11.5px] leading-relaxed text-muted">{t('Search for a keyword and Queryfern will log each DataForSEO request and its exact cost here.')}</p>
                </div>
              ) : (
                <div className="scroll-thin mt-3 max-h-[264px] overflow-y-auto rounded-xl border border-line bg-surface">
                  <table className="w-full text-left text-[11.5px]">
                    <thead className="sticky top-0 border-b border-line bg-surface-2 text-[10.5px] font-semibold text-muted">
                      <tr>
                        <th className="px-3 py-2">{t('Request')}</th>
                        <th className="px-3 py-2 text-right">{t('Cost')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {status.usage.recent.slice(0, 10).map((entry, index) => (
                        <tr key={`${entry.ts}-${index}`} className="border-b border-line/60 last:border-b-0" title={`${entry.endpoint} · ${formatDate(entry.ts, { time: true })}`}>
                          <td className="px-3 py-2.5">
                            <div className="max-w-[230px] truncate font-medium text-ink">{entry.label}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted-2">
                              <span>{formatRelative(entry.ts)}</span>
                              <span>·</span>
                              <span className="truncate font-mono text-[9.5px]">{entry.endpoint.replace('/v3/', '')}</span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-[11px] font-medium text-ink tnum">${entry.cost < 0.01 ? entry.cost.toFixed(4) : entry.cost.toFixed(3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-2.5 text-[10.5px] leading-relaxed text-muted-2">
                {t('Only requests made through Queryfern appear here. Cached responses cost $0 and are not added to the ledger.')}
              </p>
            </div>
          </div>
        </Panel>

        {/* Metric mapping */}
        <Panel
          title={t('How metrics map to DataForSEO')}
          subtitle={t('Queryfern is an independent workspace powered by DataForSEO. Here is exactly which DataForSEO field powers each keyword-research metric.')}
        >
          <div className="overflow-hidden rounded-2xl border border-line">
            <div className="hidden grid-cols-[190px_minmax(0,1fr)] gap-4 border-b border-line bg-surface-2/70 px-4 py-3 text-[11.5px] font-semibold text-muted sm:grid">
              <span>{t('Metric')}</span>
              <span>{t('DataForSEO source & notes')}</span>
            </div>
            <dl className="divide-y divide-line/80">
              {DATA_MAP.map(([label, description]) => (
                <div key={label} className="grid gap-1.5 px-4 py-3.5 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-[12.5px] font-semibold text-ink">{t(label)}</dt>
                  <dd className="text-[12px] leading-relaxed text-muted">{t(description)}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-2">
            <span>{t('Data is cached locally under')} <span className="font-mono text-[10.5px]">.data/cache</span>; {t('credentials under')} <span className="font-mono text-[10.5px]">.data/settings.json</span>.</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={12} /> DataForSEO API v3 · Queryfern {status.version}
              <Hint text={t('API costs and balances are controlled by DataForSEO and may change. Queryfern displays the actual cost returned by each DataForSEO response.')} />
            </span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
