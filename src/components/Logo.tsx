import React from 'react';

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect width="64" height="64" rx="17" fill="#17302c" />
      <rect x="1" y="1" width="62" height="62" rx="16" stroke="rgba(216,244,91,0.22)" strokeWidth="1.5" />
      <circle cx="28" cy="28" r="13" stroke="#d8f45b" strokeWidth="4.6" />
      <path d="M38 38L51.5 51.5" stroke="#d8f45b" strokeWidth="5.4" strokeLinecap="round" />
      <circle cx="28" cy="28" r="4.8" fill="#f56b4a" />
    </svg>
  );
}

export function Logo({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark size={compact ? 32 : 36} />
      <div className="flex items-baseline gap-2">
        <span className={`font-display text-[23px] font-semibold leading-none tracking-[-0.04em] ${dark ? 'text-contrast-text' : 'text-ink'}`}>
          queryfern
        </span>
        {!compact ? (
          <span className={`hidden rounded-full px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.1em] sm:inline ${dark ? 'bg-white/10 text-white/60' : 'bg-ink/10 text-muted'}`}>
            research
          </span>
        ) : null}
      </div>
    </div>
  );
}
