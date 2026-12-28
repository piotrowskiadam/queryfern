import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, LoaderCircle, RefreshCw, Settings2 } from 'lucide-react';
import { ApiClientError } from '../lib/api';
import { useI18n } from '../i18n/I18nProvider';

export function InlineLoader({ size = 15, className = '' }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={`animate-spin ${className}`} strokeWidth={2.2} aria-hidden="true" />;
}

export function ErrorPanel({
  error,
  onRetry,
  title,
  compact = false,
  className = '',
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const resolvedTitle = title || t('We could not load this data');
  const apiError = error instanceof ApiClientError ? error : null;
  const message = error instanceof Error ? error.message : t('Something went wrong.');
  const needsCredentials = apiError?.needsCredentials || apiError?.status === 401;
  return (
    <div className={`rounded-2xl border border-danger-border bg-danger-bg ${compact ? 'px-4 py-3.5' : 'px-5 py-6 sm:px-6'} ${className}`} role="alert">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-danger-icon text-bad">
          <AlertTriangle size={16} strokeWidth={2.1} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[13.5px] font-semibold text-ink">{needsCredentials ? t('Connect your DataForSEO API key') : resolvedTitle}</h3>
          <p className="mt-1 text-[12.5px] leading-relaxed text-danger-muted">{message}</p>
          {apiError?.details && !needsCredentials && apiError.status >= 500 ? (
            <p className="mt-1.5 break-words font-mono text-[10.5px] leading-relaxed text-danger-muted">{apiError.details}</p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {needsCredentials || apiError?.code === 'BUDGET_CAP' ? (
              <Link to="/settings" className="btn btn-dark btn-sm">
                <Settings2 size={14} /> {apiError?.code === 'BUDGET_CAP' ? t('Open spending controls') : t('Open settings')} <ArrowRight size={13} />
              </Link>
            ) : null}
            {onRetry ? (
              <button type="button" onClick={onRetry} className="btn btn-sm border border-danger-border bg-elevated text-danger-text hover:bg-elevated">
                <RefreshCw size={13} /> {t('Try again')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-4 border-b border-line bg-surface-2/70 px-5 py-3.5">
        <div className="skeleton h-3 w-40" />
        <div className="skeleton ml-auto h-3 w-14" />
        <div className="skeleton h-3 w-10" />
        <div className="skeleton h-3 w-10" />
        <div className="hidden skeleton h-3 w-16 sm:block" />
      </div>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 border-b border-line/60 px-5 py-4 last:border-b-0">
          <div className="skeleton h-3.5 rounded-md" style={{ width: `${22 + ((index * 13) % 26)}%` }} />
          <div className="skeleton ml-auto h-5 w-16 rounded-full" />
          <div className="skeleton h-3.5 w-10" />
          <div className="skeleton h-5 w-8 rounded-md" />
          <div className="skeleton hidden h-3.5 w-10 sm:block" />
        </div>
      ))}
    </div>
  );
}

export function ChartSkeleton({ height = 280 }: { height?: number }) {
  return (
    <div className="relative overflow-hidden" style={{ height }}>
      <div className="absolute inset-x-0 bottom-8 top-4 flex items-end gap-2.5 px-4">
        {[42, 58, 51, 66, 48, 72, 60, 80, 63, 78, 68, 88].map((value, index) => (
          <div key={index} className="skeleton flex-1 rounded-t-lg" style={{ height: `${value}%`, animationDelay: `${index * 60}ms` }} />
        ))}
      </div>
      <div className="absolute inset-x-4 bottom-0 h-px bg-line" />
    </div>
  );
}

export function OfflineNotice({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-2/70 px-4 py-3 text-[12.5px] text-muted">{message}</div>
  );
}
