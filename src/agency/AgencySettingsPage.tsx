import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wallet,
  Unplug,
} from 'lucide-react';
import type { AgencyMember, AgencyRole } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { useAccount, useStatus } from '../lib/hooks';
import { AppearancePanel } from '../components/AppearancePanel';
import { Panel } from '../components/Panel';
import { ErrorPanel } from '../components/StateBlocks';
import { useToast } from '../components/Toast';
import { formatCost, formatCurrency, formatRelative } from '../lib/format';
import { useAgencyAuth } from './AuthProvider';
import { useI18n } from '../i18n/I18nProvider';

function errorText(error: unknown, fallback: string): string {
  return error instanceof ApiClientError || error instanceof Error ? error.message : fallback;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';
}

export function AgencySettingsPage() {
  const { t } = useI18n();
  const { me, role, logout, refresh } = useAgencyAuth();
  const isAdmin = role === 'admin';
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const statusQuery = useStatus();
  const status = statusQuery.data;
  const configured = Boolean(status?.auth.configured);

  const workspaceQuery = useQuery({
    queryKey: ['agency-workspace'],
    queryFn: api.agencyWorkspace,
    enabled: isAdmin,
    staleTime: 10_000,
  });
  const membersQuery = useQuery({
    queryKey: ['agency-members'],
    queryFn: api.agencyMembers,
    enabled: isAdmin,
    staleTime: 10_000,
  });
  const accountQuery = useAccount(isAdmin && configured);

  const workspace = workspaceQuery.data?.workspace;

  /* ------------------------------ workspace ------------------------------ */
  const [name, setName] = useState('');
  const [agencyName, setAgencyName] = useState('');
  const [cap, setCap] = useState('');
  const [ttl, setTtl] = useState('168');
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace) return;
    setName(workspace.name);
    setAgencyName(workspace.agencyName || '');
    setCap(workspace.budgetCap > 0 ? String(workspace.budgetCap) : '');
    setTtl(String(workspace.cacheTtlHours));
  }, [workspace?.id, workspace?.name, workspace?.agencyName, workspace?.budgetCap, workspace?.cacheTtlHours]);

  const [logoError, setLogoError] = useState<string | null>(null);
  const uploadLogo = useMutation({
    mutationFn: (dataUrl: string) => api.uploadAgencyLogo(dataUrl),
    onSuccess: async () => {
      setLogoError(null);
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      await refresh();
      toast(t('Agency logo updated.'), 'success');
    },
    onError: (error) => setLogoError(errorText(error, t('Could not upload the logo.'))),
  });
  const removeLogo = useMutation({
    mutationFn: () => api.deleteAgencyLogo(),
    onSuccess: async () => {
      setLogoError(null);
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      await refresh();
      toast(t('Agency logo removed.'), 'success');
    },
    onError: (error) => setLogoError(errorText(error, t('Could not remove the logo.'))),
  });

  const handleLogoFile = (file: File | null) => {
    setLogoError(null);
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoError(t('Upload a PNG, JPEG or WebP image.'));
      return;
    }
    if (file.size > 1024 * 1024) {
      setLogoError(t('Logo images must be 1 MB or smaller.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setLogoError(t('Could not read the image file.'));
    reader.onload = () => {
      if (typeof reader.result === 'string') uploadLogo.mutate(reader.result);
      else setLogoError(t('Could not read the image file.'));
    };
    reader.readAsDataURL(file);
  };

  const saveWorkspace = useMutation({
    mutationFn: () => {
      const capNumber = cap.trim() === '' ? 0 : Number(cap);
      const ttlNumber = ttl.trim() === '' ? 168 : Number(ttl);
      if (!Number.isFinite(capNumber) || capNumber < 0) throw new Error(t('Budget cap must be $0 or a positive amount.'));
      if (!Number.isFinite(ttlNumber) || ttlNumber < 1 || ttlNumber > 720) throw new Error(t('Cache lifetime must be between 1 and 720 hours.'));
      return api.updateAgencyWorkspace({
        name,
        agencyName,
        budgetCap: capNumber,
        cacheTtlHours: Math.round(ttlNumber),
      });
    },
    onSuccess: () => {
      setWorkspaceError(null);
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      toast(t('Workspace settings saved.'), 'success');
    },
    onError: (error) => setWorkspaceError(errorText(error, t('Could not save workspace settings.'))),
  });

  /* ----------------------------- credentials ----------------------------- */
  const [method, setMethod] = useState<'key' | 'login'>('key');
  const [apiKey, setApiKey] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);

  const saveCredentials = useMutation({
    mutationFn: () => (method === 'key' ? api.saveAgencyCredentials({ apiKey }) : api.saveAgencyCredentials({ login, password })),
    onSuccess: () => {
      setApiKey('');
      setLogin('');
      setPassword('');
      setShowSecret(false);
      setCredError(null);
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      queryClient.invalidateQueries({ queryKey: ['account'] });
      toast(t('DataForSEO credentials saved for this workspace.'), 'success');
    },
    onError: (error) => setCredError(errorText(error, t('Could not save credentials.'))),
  });

  const disconnect = useMutation({
    mutationFn: () => api.disconnectAgencyCredentials(),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['account'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      toast(t('DataForSEO credentials disconnected.'), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not disconnect credentials.')), 'error'),
  });

  const refreshBalance = useMutation({
    mutationFn: () => api.account(true),
    onSuccess: (data) => {
      queryClient.setQueryData(['account'], { account: data.account });
      toast(t('Balance refreshed from DataForSEO.'), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not refresh the balance.')), 'error'),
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

  /* -------------------------------- team --------------------------------- */
  const [addOpen, setAddOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AgencyRole>('editor');
  const [newPassword, setNewPassword] = useState('');
  const [teamError, setTeamError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ email: string; password: string; action: 'created' | 'reset' } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const revealSecret = (value: { email: string; password: string; action: 'created' | 'reset' }) => {
    setRevealed(value);
    setCopiedSecret(false);
  };

  const copySecret = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.password);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 1600);
    } catch {
      toast(t('Could not copy the temporary password.'), 'error');
    }
  };

  const createMember = useMutation({
    mutationFn: () =>
      api.createAgencyMember({
        email: newEmail.trim(),
        name: newName.trim(),
        role: newRole,
        password: newPassword.trim() || undefined,
      }),
    onSuccess: (data) => {
      setAddOpen(false);
      setNewEmail('');
      setNewName('');
      setNewRole('editor');
      setNewPassword('');
      setTeamError(null);
      queryClient.invalidateQueries({ queryKey: ['agency-members'] });
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      if (data.temporaryPassword) {
        revealSecret({ email: data.user.email, password: data.temporaryPassword, action: 'created' });
      } else {
        toast(t('User {email} created.', { email: data.user.email }), 'success');
      }
    },
    onError: (error) => setTeamError(errorText(error, t('Could not create the user.'))),
  });

  const resetPassword = useMutation({
    mutationFn: (member: AgencyMember) => api.resetAgencyMemberPassword(member.id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['agency-members'] });
      if (data.temporaryPassword) {
        revealSecret({ email: data.user.email, password: data.temporaryPassword, action: 'reset' });
      }
      toast(t('Password reset for {email}.', { email: data.user.email }), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not reset the password.')), 'error'),
  });

  const updateMember = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { role?: AgencyRole; disabled?: boolean } }) =>
      api.updateAgencyMember(id, patch),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['agency-members'] });
      toast(t('Updated {email}.', { email: data.user.email }), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not update the user.')), 'error'),
  });

  const deleteMember = useMutation({
    mutationFn: (member: AgencyMember) => api.deleteAgencyMember(member.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agency-members'] });
      queryClient.invalidateQueries({ queryKey: ['agency-workspace'] });
      toast(t('User deleted.'), 'success');
    },
    onError: (error) => toast(errorText(error, t('Could not delete the user.')), 'error'),
  });

  const submitNewMember = (event: React.FormEvent) => {
    event.preventDefault();
    setTeamError(null);
    if (!newEmail.trim() || !newName.trim()) {
      setTeamError(t('Enter an email and name.'));
      return;
    }
    if (newPassword.trim() && newPassword.trim().length < 12) {
      setTeamError(t('Temporary password must be at least 12 characters, or leave it blank to generate one.'));
      return;
    }
    createMember.mutate();
  };

  /* ------------------------------- account ------------------------------- */
  const [currentPassword, setCurrentPassword] = useState('');
  const [newOwnPassword, setNewOwnPassword] = useState('');
  const [confirmOwnPassword, setConfirmOwnPassword] = useState('');
  const [accountError, setAccountError] = useState<string | null>(null);

  const changeOwnPassword = useMutation({
    mutationFn: () => api.changePassword({ currentPassword, newPassword: newOwnPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewOwnPassword('');
      setConfirmOwnPassword('');
      setAccountError(null);
      toast(t('Password changed.'), 'success');
    },
    onError: (error) => setAccountError(errorText(error, t('Could not change the password.'))),
  });

  const submitOwnPassword = (event: React.FormEvent) => {
    event.preventDefault();
    setAccountError(null);
    if (!currentPassword) {
      setAccountError(t('Enter your current password.'));
      return;
    }
    if (newOwnPassword.length < 12) {
      setAccountError(t('New password must be at least 12 characters.'));
      return;
    }
    if (newOwnPassword !== confirmOwnPassword) {
      setAccountError(t('New passwords do not match.'));
      return;
    }
    changeOwnPassword.mutate();
  };

  const members = membersQuery.data?.members || [];
  const connected = Boolean(workspaceQuery.data?.auth.configured ?? configured);
  const loginMasked = workspaceQuery.data?.auth.loginMasked ?? status?.auth.loginMasked ?? null;
  const account = accountQuery.data?.account;

  if (isAdmin && workspaceQuery.isLoading && !workspace) {
    return (
      <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="skeleton h-4 w-24" />
        <div className="skeleton mt-3 h-11 w-96 rounded-xl" />
        <div className="card mt-8 h-64 p-6">
          <div className="skeleton h-5 w-48" />
          <div className="skeleton mt-6 h-24 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isAdmin && workspaceQuery.isError) {
    return (
      <div className="mx-auto max-w-[900px] px-4 py-8 sm:px-6 lg:px-8">
        <ErrorPanel error={workspaceQuery.error} onRetry={() => workspaceQuery.refetch()} title={t('Could not load workspace settings')} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1180px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">{t('Agency settings')}</div>
          <h1 className="font-display mt-2 text-[36px] font-semibold leading-[1.02] tracking-[-0.04em] text-ink sm:text-[44px]">
            {isAdmin ? t('Workspace, team & usage') : t('Settings & account')}
          </h1>
          <p className="mt-3 max-w-[680px] text-[14px] leading-relaxed text-muted">
            {isAdmin
              ? t('Manage your workspace, DataForSEO credentials, teammates, spending guardrails, and appearance.')
              : t('Signed in to {workspace} as an editor. Manage your appearance and account password here; an admin manages credentials and team access.', { workspace: me?.workspace.name || t('your workspace') })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-muted">
            <Building2 size={13} /> {me?.workspace.name} · {role}
          </span>
          <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm">
            <LogOut size={14} /> {t('Sign out')}
          </button>
        </div>
      </div>

      <div className="mt-8 space-y-5">
        <AppearancePanel />

        {isAdmin && workspace ? (
          <>
            <Panel
              title={t('Workspace & branding')}
              subtitle={t('These details identify your workspace and client-facing reports, and set the default DataForSEO spending and cache guardrails.')}
              action={
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted">
                  <Building2 size={13} /> {workspaceQuery.data?.memberCount ?? members.length} {(workspaceQuery.data?.memberCount ?? members.length) === 1 ? t('member') : t('members')}
                </span>
              }
            >
              <div className="mb-5 rounded-2xl border border-line bg-surface-2/45 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-surface p-2">
                      {workspace.logoUrl ? (
                        <img src={workspace.logoUrl} alt={t('Agency logo')} className="h-full w-full object-contain" />
                      ) : (
                        <Building2 size={24} className="text-muted-2" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-ink">{t('Agency logo')}</div>
                      <p className="mt-1 max-w-[420px] text-[11px] leading-relaxed text-muted-2">
                        {t('PNG, JPEG or WebP, up to 1 MB. Shown in the sidebar and on client reports.')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="agency-logo-upload"
                      className={`btn btn-ghost btn-sm cursor-pointer ${uploadLogo.isPending ? 'pointer-events-none opacity-50' : ''}`}
                    >
                      <Upload size={14} /> {uploadLogo.isPending ? t('Uploading…') : workspace.hasLogo ? t('Replace logo') : t('Upload logo')}
                    </label>
                    <input
                      id="agency-logo-upload"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={uploadLogo.isPending}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0] || null;
                        event.currentTarget.value = '';
                        handleLogoFile(file);
                      }}
                    />
                    {workspace.hasLogo ? (
                      <button
                        type="button"
                        onClick={() => removeLogo.mutate()}
                        disabled={removeLogo.isPending || uploadLogo.isPending}
                        className="btn btn-ghost btn-sm text-bad hover:border-bad/30 hover:bg-danger-hover"
                      >
                        <Trash2 size={14} /> {removeLogo.isPending ? t('Removing…') : t('Remove logo')}
                      </button>
                    ) : null}
                  </div>
                </div>
                {logoError ? (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] text-danger-text">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {logoError}
                  </div>
                ) : null}
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  saveWorkspace.mutate();
                }}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div>
                  <label className="label" htmlFor="agency-workspace-name">{t('Workspace name')}</label>
                  <input id="agency-workspace-name" className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
                </div>
                <div>
                  <label className="label" htmlFor="agency-brand-name">{t('Agency / brand name')} <span className="font-normal text-muted-2">({t('optional, for reports')})</span></label>
                  <input id="agency-brand-name" className="input" value={agencyName} onChange={(event) => setAgencyName(event.target.value)} maxLength={120} placeholder={t('Example SEO Studio')} />
                </div>
                <div>
                  <label className="label" htmlFor="agency-budget-cap">{t('Monthly budget cap (USD)')}</label>
                  <input id="agency-budget-cap" className="input" value={cap} onChange={(event) => setCap(event.target.value)} placeholder={t('0 = no cap')} inputMode="decimal" />
                  <p className="mt-1.5 text-[11px] text-muted-2">{t('Blocks new live requests once tracked workspace spend reaches this cap.')}</p>
                </div>
                <div>
                  <label className="label" htmlFor="agency-cache-ttl">{t('Cache lifetime (hours)')}</label>
                  <input id="agency-cache-ttl" className="input" value={ttl} onChange={(event) => setTtl(event.target.value)} inputMode="numeric" />
                  <p className="mt-1.5 text-[11px] text-muted-2">{t('Between 1 and 720 hours. Cached responses are always free.')}</p>
                </div>
                {workspaceError ? (
                  <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] text-danger-text sm:col-span-2">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {workspaceError}
                  </div>
                ) : null}
                <div className="sm:col-span-2">
                  <button type="submit" disabled={saveWorkspace.isPending} className="btn btn-dark btn-sm">
                    <Save size={14} /> {saveWorkspace.isPending ? t('Saving…') : t('Save workspace settings')}
                  </button>
                </div>
              </form>
            </Panel>

            <Panel
              title={t('DataForSEO connection')}
              subtitle={t('Credentials are encrypted on the server with AES-256-GCM and are never returned to any browser. Only admins can view or change them.')}
              action={
                <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold ${connected ? 'border-good/25 bg-good/10 text-good' : 'border-amber/35 bg-amber/10 text-warn-text'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-good' : 'bg-amber'}`} />
                  {connected ? t('Connected') : t('Not connected')}
                </span>
              }
            >
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
                <div>
                  {connected ? (
                    <div className="rounded-2xl border border-line bg-surface-2/60 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-contrast text-lime">
                            <BadgeCheck size={19} strokeWidth={1.9} />
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[13.5px] font-semibold text-ink">{loginMasked || 'Connected'}</div>
                            <div className="mt-0.5 text-[11.5px] text-muted">{t('Workspace credentials · encrypted at rest')}</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => refreshBalance.mutate()}
                          disabled={refreshBalance.isPending}
                          className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted transition hover:text-ink disabled:opacity-40"
                          title={t('Refresh balance from DataForSEO')}
                          aria-label={t('Refresh balance')}
                        >
                          <RefreshCw size={13} className={refreshBalance.isPending ? 'animate-spin' : ''} />
                        </button>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
                          <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-muted"><Wallet size={12} /> {t('Account balance')}</div>
                          <div className="mt-1.5 font-display text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">
                            {accountQuery.isLoading ? '•••' : account ? formatCurrency(account.balance, { cents: true }) : '—'}
                          </div>
                        </div>
                        <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
                          <div className="text-[10.5px] font-medium text-muted">{t('Account spend today')}</div>
                          <div className="mt-1.5 text-[20px] font-semibold leading-none tracking-[-0.02em] text-ink tnum">
                            {account?.dailyUsed != null ? formatCurrency(account.dailyUsed, { cents: true }) : '—'}
                          </div>
                        </div>
                      </div>
                      {accountQuery.isError ? (
                        <p className="mt-3 text-[11.5px] text-bad">Could not refresh the account balance. {errorText(accountQuery.error, '')}</p>
                      ) : account ? (
                        <p className="mt-3 text-[11px] leading-relaxed text-muted-2">Balance refreshed {formatRelative(account.fetchedAt)}.</p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => disconnect.mutate()}
                        disabled={disconnect.isPending}
                        className="btn btn-ghost btn-sm mt-4 text-bad hover:border-bad/30 hover:bg-danger-hover"
                      >
                        <Unplug size={14} /> {disconnect.isPending ? t('Disconnecting…') : t('Disconnect workspace key')}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col rounded-2xl border border-amber/30 bg-amber/10 p-5">
                      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber/20 text-warn-text">
                        <KeyRound size={18} strokeWidth={1.9} />
                      </span>
                      <h3 className="mt-3.5 font-display text-[19px] font-semibold text-ink">{t('No DataForSEO key connected')}</h3>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-warn-text">
                        {t('Add a workspace API key so editors can fetch keyword overviews, ideas, SERPs, and positions. Get credentials at app.dataforseo.com/api-access.')}
                      </p>
                    </div>
                  )}
                </div>

                <form onSubmit={submitCredentials} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold text-ink">{connected ? t('Replace workspace credentials') : t('Connect workspace account')}</h3>
                    <div className="inline-flex rounded-full border border-line bg-surface-2 p-0.5" role="tablist" aria-label={t('Credential method')}>
                      {(['key', 'login'] as const).map((option) => (
                        <button
                          key={option}
                          type="button"
                          role="tab"
                          aria-selected={method === option}
                          onClick={() => {
                            setMethod(option);
                            setCredError(null);
                          }}
                          className={`focus-ring rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${method === option ? 'bg-contrast text-contrast-text' : 'text-muted hover:text-ink'}`}
                        >
                          {option === 'key' ? t('API key') : t('Login + password')}
                        </button>
                      ))}
                    </div>
                  </div>
                  {method === 'key' ? (
                    <div className="mt-4">
                      <label className="label" htmlFor="agency-dfs-key">{t('DataForSEO API key (Base64)')}</label>
                      <div className="relative">
                        <input id="agency-dfs-key" type={showSecret ? 'text' : 'password'} value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={t('Paste Base64 or login:password')} autoComplete="off" spellCheck={false} className="input pr-10 font-mono text-[12px]" />
                        <button type="button" onClick={() => setShowSecret((value) => !value)} className="focus-ring absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink" aria-label={showSecret ? t('Hide key') : t('Show key')}>
                          {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div>
                        <label className="label" htmlFor="agency-dfs-login">{t('API login')}</label>
                        <input id="agency-dfs-login" className="input" value={login} onChange={(event) => setLogin(event.target.value)} placeholder={t('you@example.com')} autoComplete="off" spellCheck={false} />
                      </div>
                      <div>
                        <label className="label" htmlFor="agency-dfs-password">{t('API password')}</label>
                        <input id="agency-dfs-password" type={showSecret ? 'text' : 'password'} className="input" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t('Your DataForSEO API password')} autoComplete="off" />
                      </div>
                    </div>
                  )}
                  {credError ? (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] text-danger-text">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {credError}
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    <button type="submit" disabled={saveCredentials.isPending} className="btn btn-dark btn-sm">
                      <ShieldCheck size={14} /> {saveCredentials.isPending ? t('Testing connection…') : t('Test & save key')}
                    </button>
                    <a href="https://app.dataforseo.com/api-access" target="_blank" rel="noopener noreferrer" className="focus-ring rounded text-[12px] font-semibold text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink">
                      {t('Open API access ↗')}
                    </a>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-muted-2">{t('Queryfern tests the credential before saving it. The key is encrypted on the server and never returned to the browser.')}</p>
                </form>
              </div>
            </Panel>

            <Panel
              title={t('Team')}
              subtitle={t('Admins create editor and admin accounts with temporary passwords. Users must choose their own password on first sign-in.')}
              action={
                <button type="button" onClick={() => setAddOpen((value) => !value)} className="btn btn-primary btn-sm">
                  <UserPlus size={14} /> {addOpen ? t('Close form') : t('Add user')}
                </button>
              }
            >
              {revealed ? (
                <div className="mb-4 rounded-2xl border border-lime/50 bg-lime/15 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-ink">
                        {revealed.action === 'created' ? t('Temporary password created') : t('Temporary password reset')} {t('for')} {revealed.email}
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                        {t('Share this password with the user through a secure channel. It is shown once and must be changed at first sign-in.')}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <code className="rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-[14px] font-semibold text-ink">{revealed.password}</code>
                        <button type="button" onClick={() => void copySecret()} className="btn btn-ghost btn-xs">
                          {copiedSecret ? <Check size={13} /> : <Copy size={13} />} {copiedSecret ? t('Copied') : t('Copy password')}
                        </button>
                      </div>
                    </div>
                    <button type="button" onClick={() => setRevealed(null)} className="btn btn-ghost btn-xs">{t('Dismiss')}</button>
                  </div>
                </div>
              ) : null}

              {addOpen ? (
                <form onSubmit={submitNewMember} className="mb-5 rounded-2xl border border-line bg-surface-2/55 p-4">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-ink"><UserPlus size={15} /> {t('Add a user')}</div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label" htmlFor="new-member-email">{t('Email')}</label>
                      <input id="new-member-email" type="email" className="input" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder={t('editor@agency.com')} autoComplete="off" />
                    </div>
                    <div>
                      <label className="label" htmlFor="new-member-name">{t('Name')}</label>
                      <input id="new-member-name" className="input" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={t('Editor Name')} maxLength={80} autoComplete="off" />
                    </div>
                    <div>
                      <label className="label" htmlFor="new-member-role">{t('Role')}</label>
                      <select id="new-member-role" className="input" value={newRole} onChange={(event) => setNewRole(event.target.value as AgencyRole)}>
                        <option value="editor">{t('Editor — research, lists, reports')}</option>
                        <option value="admin">{t('Admin — also manages workspace & team')}</option>
                      </select>
                    </div>
                    <div>
                      <label className="label" htmlFor="new-member-password">{t('Temporary password')} <span className="font-normal text-muted-2">({t('leave blank to generate')})</span></label>
                      <input id="new-member-password" type="text" className="input font-mono text-[12px]" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder={t('Generated automatically')} autoComplete="off" spellCheck={false} />
                    </div>
                  </div>
                  {teamError ? (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] text-danger-text">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {teamError}
                    </div>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button type="submit" disabled={createMember.isPending} className="btn btn-primary btn-sm">
                      <UserPlus size={14} /> {createMember.isPending ? t('Creating…') : t('Create user')}
                    </button>
                    <button type="button" onClick={() => { setAddOpen(false); setTeamError(null); }} className="btn btn-ghost btn-sm">{t('Cancel')}</button>
                  </div>
                </form>
              ) : null}

              {membersQuery.isLoading && !members.length ? (
                <div className="space-y-2">
                  {[0, 1].map((index) => <div key={index} className="skeleton h-16 w-full rounded-2xl" />)}
                </div>
              ) : membersQuery.isError ? (
                <ErrorPanel error={membersQuery.error} onRetry={() => membersQuery.refetch()} title={t('Could not load team members')} />
              ) : (
                <div className="divide-y divide-line/80 overflow-hidden rounded-2xl border border-line">
                  {members.map((member) => {
                    const isSelf = member.id === me?.user.id;
                    return (
                      <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-[13px] font-bold ${member.disabled ? 'bg-surface-2 text-muted-2' : member.role === 'admin' ? 'bg-contrast text-lime' : 'bg-lime/35 text-ink'}`}>
                            {initials(member.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-[13.5px] font-semibold text-ink">{member.name}</span>
                              {isSelf ? <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-muted">{t('You')}</span> : null}
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${member.role === 'admin' ? 'bg-lime/25 text-ink-2' : 'bg-surface-2 text-muted'}`}>{member.role}</span>
                              {member.disabled ? <span className="rounded-full bg-danger-bg px-2 py-0.5 text-[10px] font-semibold text-danger-text">{t('Disabled')}</span> : null}
                              {member.mustChangePassword ? <span className="rounded-full bg-amber/15 px-2 py-0.5 text-[10px] font-semibold text-warn-text">{t('Temporary password pending')}</span> : null}
                            </div>
                            <div className="mt-0.5 truncate text-[11.5px] text-muted">
                              {member.email} · {member.lastLoginAt ? t('Last sign-in {time}', { time: formatRelative(member.lastLoginAt) }) : t('Never signed in')}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Role for ${member.email}`}
                            value={member.role}
                            disabled={updateMember.isPending || member.disabled}
                            onChange={(event) => updateMember.mutate({ id: member.id, patch: { role: event.target.value as AgencyRole } })}
                            className="h-8 rounded-full border border-line bg-surface px-2 text-[11.5px] font-medium text-ink outline-none focus:border-ink disabled:opacity-40"
                          >
                            <option value="editor">{t('Editor')}</option>
                            <option value="admin">{t('Admin')}</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(t('Generate a new temporary password for {email}?\n\nTheir active sessions will be signed out and they will choose a new password at next sign-in.', { email: member.email }))) {
                                resetPassword.mutate(member);
                              }
                            }}
                            disabled={resetPassword.isPending || member.disabled}
                            className="btn btn-ghost btn-xs"
                            title={t('Reset password (generate temporary password)')}
                          >
                            <KeyRound size={12} /> {t('Reset password')}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateMember.mutate({ id: member.id, patch: { disabled: !member.disabled } })}
                            disabled={updateMember.isPending || isSelf}
                            className="btn btn-ghost btn-xs"
                            title={member.disabled ? t('Enable user') : t('Disable user')}
                          >
                            {member.disabled ? t('Enable') : t('Disable')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(t('Delete user {email}?\n\nThis revokes their sessions and cannot be undone.', { email: member.email }))) {
                                deleteMember.mutate(member);
                              }
                            }}
                            disabled={deleteMember.isPending || isSelf}
                            className="focus-ring grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-danger-hover hover:text-bad disabled:opacity-35"
                            title={isSelf ? t('You cannot delete your own account') : t('Delete {email}', { email: member.email })}
                            aria-label={t('Delete {email}', { email: member.email })}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            <Panel
              title={t('Usage & spending controls')}
              subtitle={t('Every live DataForSEO request made by this workspace is logged with the actual cost DataForSEO reports.')}
            >
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
                  <div className="text-[11.5px] font-medium text-muted">{t('Tracked spend today')}</div>
                  <div className="mt-2 font-display text-[27px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatCost(status?.usage.today ?? 0)}</div>
                  <div className="mt-2 text-[11px] text-muted-2">{t('Resets at 00:00 UTC')}</div>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
                  <div className="text-[11.5px] font-medium text-muted">{t('Tracked spend this month')}</div>
                  <div className="mt-2 font-display text-[27px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatCost(status?.usage.month ?? 0)}</div>
                  <div className="mt-2 text-[11px] text-muted-2">{status?.usage.monthCalls ?? 0} live request{(status?.usage.monthCalls ?? 0) === 1 ? '' : 's'}</div>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
                  <div className="text-[11.5px] font-medium text-muted">{t('Tracked spend all time')}</div>
                  <div className="mt-2 font-display text-[27px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{formatCost(status?.usage.total ?? 0)}</div>
                  <div className="mt-2 text-[11px] text-muted-2">{status?.usage.calls ?? 0} recorded request{(status?.usage.calls ?? 0) === 1 ? '' : 's'}</div>
                </div>
                <div className="rounded-2xl border border-line bg-surface-2/60 p-4">
                  <div className="text-[11.5px] font-medium text-muted">{t('Local cache')}</div>
                  <div className="mt-2 font-display text-[27px] font-semibold leading-none tracking-[-0.03em] text-ink tnum">{status?.cache.entries ?? 0}</div>
                  <div className="mt-2 text-[11px] text-muted-2">{status?.cache ? (status.cache.bytes / 1048576).toFixed(1) : '0.0'} MB · {t('shared across the workspace')}</div>
                </div>
              </div>
              {status?.usage.recent.length ? (
                <div className="mt-4 overflow-hidden rounded-2xl border border-line">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-line bg-surface-2/70 px-4 py-2.5 text-[11px] font-semibold text-muted">
                    <span>{t('Recent live requests')}</span>
                    <span>{t('Cost')}</span>
                  </div>
                  <div className="divide-y divide-line/80">
                    {status.usage.recent.slice(0, 8).map((entry, index) => (
                      <div key={`${entry.ts}-${index}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px]">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-ink">{entry.label}</div>
                          <div className="mt-0.5 truncate font-mono text-[9.5px] text-muted-2">{formatRelative(entry.ts)} · {entry.endpoint.replace('/v3/', '')}</div>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-medium text-ink tnum">{formatCost(entry.cost)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-4 rounded-2xl border border-line bg-surface-2/50 px-4 py-3 text-[11.5px] text-muted">{t('No live requests recorded yet. Cached responses cost $0.')}</p>
              )}
            </Panel>

          </>
        ) : !isAdmin ? (
          <Panel title={t('Workspace')} subtitle={t('Your workspace is managed by an admin.')}>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface-2/60 px-4 py-3.5">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-contrast text-lime"><Building2 size={18} /></span>
              <div>
                <div className="text-[13.5px] font-semibold text-ink">{me?.workspace.name}</div>
                <div className="mt-0.5 text-[11.5px] text-muted">{me?.workspace.agencyName || t('Agency workspace')} · {t('signed in as')} {me?.user.email}</div>
              </div>
            </div>
          </Panel>
        ) : null}

        <Panel title={t('Your account')} subtitle={t('Change the password for your own account. Other sessions stay signed in unless you sign out everywhere.')}>
          <form onSubmit={submitOwnPassword} className="grid max-w-[560px] gap-4">
            <div>
              <label className="label" htmlFor="own-current-password">{t('Current password')}</label>
              <input id="own-current-password" type="password" className="input" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="own-new-password">{t('New password')}</label>
                <input id="own-new-password" type="password" className="input" value={newOwnPassword} onChange={(event) => setNewOwnPassword(event.target.value)} autoComplete="new-password" />
              </div>
              <div>
                <label className="label" htmlFor="own-confirm-password">{t('Confirm new password')}</label>
                <input id="own-confirm-password" type="password" className="input" value={confirmOwnPassword} onChange={(event) => setConfirmOwnPassword(event.target.value)} autoComplete="new-password" />
              </div>
            </div>
            {accountError ? (
              <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] text-danger-text">
                <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" /> {accountError}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={changeOwnPassword.isPending} className="btn btn-dark btn-sm">
                <Save size={14} /> {changeOwnPassword.isPending ? t('Saving…') : t('Change password')}
              </button>
              <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm"><LogOut size={14} /> {t('Sign out')}</button>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-2">{t('Password must be at least 12 characters. Changing it signs out your other sessions.')}</p>
          </form>
        </Panel>
      </div>
    </div>
  );
}
