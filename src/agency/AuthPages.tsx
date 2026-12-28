import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, Building2, Eye, EyeOff, KeyRound, LockKeyhole, LogIn, ShieldCheck } from 'lucide-react';
import { api, ApiClientError } from '../lib/api';
import { LogoMark } from '../components/Logo';
import { useAgencyAuth } from './AuthProvider';

function AuthFrame({ children, mode }: { children: React.ReactNode; mode: 'setup' | 'login' | 'password' }) {
  const bullets =
    mode === 'setup'
      ? [
          'Create your workspace and owner account',
          'Runs on your own server — no data leaves it except DataForSEO calls',
          'Add editors and share client reports without client accounts',
        ]
      : [
          'Shared keyword research, lists, and tracked positions',
          'Admin and editor roles with encrypted workspace credentials',
          'Client reports are shared as read-only links',
        ];

  return (
    <div className="relative min-h-screen overflow-hidden bg-paper">
      <div className="pointer-events-none absolute inset-0 dot-grid opacity-35" aria-hidden="true" />
      <div className="relative mx-auto grid min-h-screen max-w-[1180px] items-stretch gap-0 px-4 py-6 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-10">
        <section className="relative hidden overflow-hidden rounded-[28px] bg-contrast p-9 text-contrast-text shadow-[var(--shadow-pop)] lg:flex lg:flex-col lg:justify-between">
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-lime/15 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-sky/10 blur-3xl" aria-hidden="true" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <LogoMark size={46} />
              <div>
                <div className="font-display text-[25px] font-semibold leading-none tracking-[-0.04em]">queryfern</div>
                <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.07] px-2 py-0.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-lime">
                  <Building2 size={11} /> Agency edition
                </div>
              </div>
            </div>
            <h1 className="font-display mt-12 max-w-[430px] text-[42px] font-semibold leading-[1.02] tracking-[-0.045em] text-white">
              Keyword research, ready for your team.
            </h1>
            <p className="mt-4 max-w-[420px] text-[13.5px] leading-relaxed text-white/60">
              The same Queryfern workspace as Freelancer, hosted on your server with user accounts, workspace credentials, and client-ready reports.
            </p>
          </div>
          <ul className="relative mt-10 space-y-3">
            {bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-white/65">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lime/15 text-lime">
                  <ShieldCheck size={12} strokeWidth={2.2} />
                </span>
                {bullet}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex items-center justify-center py-6 lg:py-0 lg:pl-10">
          <div className="w-full max-w-[450px]">
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <LogoMark size={40} />
              <div>
                <div className="font-display text-[23px] font-semibold leading-none tracking-[-0.04em] text-ink">queryfern</div>
                <div className="mt-1 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-muted">Agency edition</div>
              </div>
            </div>
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-danger-border bg-danger-bg px-3 py-2.5 text-[12px] leading-relaxed text-danger-text">
      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-bad" />
      <span>{message}</span>
    </div>
  );
}

export function SetupPage() {
  const { setup, setupTokenRequired } = useAgencyAuth();
  const [workspaceName, setWorkspaceName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!workspaceName.trim() || !name.trim() || !email.trim()) {
      setError('Fill in the workspace name, your name, and your email.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await setup({ workspaceName, name, email, password, setupToken: setupToken || undefined });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not complete setup.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame mode="setup">
      <div className="card p-6 sm:p-7">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <ShieldCheck size={13} className="text-ink-3" /> First-time setup
        </div>
        <h2 className="font-display mt-3 text-[30px] font-semibold leading-tight tracking-[-0.035em] text-ink">Create your workspace</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          This creates the owner account and workspace on this server. It can only be done once.
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="setup-workspace">Workspace / agency name</label>
            <input id="setup-workspace" className="input" value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} placeholder="Example SEO Studio" maxLength={80} autoComplete="organization" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="setup-name">Your name</label>
              <input id="setup-name" className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Alex Example" maxLength={80} autoComplete="name" />
            </div>
            <div>
              <label className="label" htmlFor="setup-email">Email</label>
              <input id="setup-email" type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@agency.com" autoComplete="email" />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="setup-password">Password (min. 12 characters)</label>
            <div className="relative">
              <input
                id="setup-password"
                type={showPassword ? 'text' : 'password'}
                className="input pr-10"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="focus-ring absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="setup-confirm">Confirm password</label>
            <input id="setup-confirm" type={showPassword ? 'text' : 'password'} className="input" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" />
          </div>
          {setupTokenRequired ? (
            <div>
              <label className="label" htmlFor="setup-token">Setup token</label>
              <input id="setup-token" className="input font-mono text-[12px]" value={setupToken} onChange={(event) => setSetupToken(event.target.value)} placeholder="QUERYFERN_SETUP_TOKEN from your server" autoComplete="off" />
            </div>
          ) : null}
          <FormError message={error} />
          <button type="submit" disabled={submitting} className="btn btn-primary h-11 w-full">
            {submitting ? 'Creating workspace…' : <>Create workspace <ArrowRight size={15} /></>}
          </button>
        </form>
      </div>
    </AuthFrame>
  );
}

export function LoginPage() {
  const { login } = useAgencyAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame mode="login">
      <div className="card p-6 sm:p-7">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <LockKeyhole size={13} className="text-ink-3" /> Agency workspace
        </div>
        <h2 className="font-display mt-3 text-[30px] font-semibold leading-tight tracking-[-0.035em] text-ink">Sign in</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">Use the account created for you by your workspace admin.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="login-email">Email</label>
            <input id="login-email" type="email" className="input" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@agency.com" autoComplete="username" autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="login-password">Password</label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input pr-10"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="focus-ring absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <FormError message={error} />
          <button type="submit" disabled={submitting} className="btn btn-primary h-11 w-full">
            {submitting ? 'Signing in…' : <>Sign in <LogIn size={15} /></>}
          </button>
        </form>
        <p className="mt-5 text-center text-[11.5px] leading-relaxed text-muted-2">
          Forgot your password or locked out? Ask your workspace admin to reset it, or use the server CLI <span className="font-mono">agency:reset-password</span>.
        </p>
      </div>
    </AuthFrame>
  );
}

export function ChangePasswordPage() {
  const { me, refresh, logout } = useAgencyAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!currentPassword) {
      setError('Enter the temporary password you received.');
      return;
    }
    if (newPassword.length < 12) {
      setError('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirm) {
      setError('New passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not change the password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame mode="password">
      <div className="card p-6 sm:p-7">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <KeyRound size={13} className="text-ink-3" /> Password required
        </div>
        <h2 className="font-display mt-3 text-[30px] font-semibold leading-tight tracking-[-0.035em] text-ink">Choose your own password</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          {me?.user.email} is signed in with a temporary password. For security, set a new password before opening the workspace.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="change-current">Temporary password</label>
            <input id="change-current" type="password" className="input" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="change-new">New password (min. 12 characters)</label>
            <input id="change-new" type="password" className="input" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" />
          </div>
          <div>
            <label className="label" htmlFor="change-confirm">Confirm new password</label>
            <input id="change-confirm" type="password" className="input" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" />
          </div>
          <FormError message={error} />
          <button type="submit" disabled={submitting} className="btn btn-primary h-11 w-full">
            {submitting ? 'Saving password…' : 'Save password & continue'}
          </button>
          <button type="button" onClick={() => void logout()} className="focus-ring w-full rounded-lg py-1.5 text-center text-[12px] font-semibold text-muted underline decoration-line-strong underline-offset-4 transition hover:text-ink">
            Sign out instead
          </button>
        </form>
      </div>
    </AuthFrame>
  );
}
