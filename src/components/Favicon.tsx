import React, { useEffect, useState } from 'react';

const FALLBACK_BACKGROUNDS = ['#d8f45b', '#ffe0a8', '#c8e7ff', '#ffd1c4', '#d9e8d4', '#e7dcff', '#ffe9b8', '#cdeee9'];

function fallbackBackground(domain: string): string {
  let hash = 0;
  for (let index = 0; index < domain.length; index += 1) {
    hash = (hash * 31 + domain.charCodeAt(index)) >>> 0;
  }
  return FALLBACK_BACKGROUNDS[hash % FALLBACK_BACKGROUNDS.length];
}

interface FaviconProps {
  domain: string;
  size?: number;
  className?: string;
}

/**
 * Destination-site favicon served from Queryfern's local cache (/api/favicon), with the old
 * coloured initial tile as a loading placeholder and graceful fallback when no icon exists.
 */
export function Favicon({ domain, size = 32, className = '' }: FaviconProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  useEffect(() => {
    setStatus('loading');
  }, [domain]);

  const cleanDomain = (domain || '').replace(/^www\./i, '');
  const letter = (cleanDomain[0] || '?').toUpperCase();
  const padding = Math.max(2, Math.round(size * 0.065));
  const letterSize = Math.max(9, Math.round(size * 0.36));

  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-line/80 bg-white ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {status !== 'loaded' ? (
        <span
          className="absolute inset-0 grid place-items-center font-bold leading-none text-ink"
          style={{
            background: status === 'failed' ? fallbackBackground(cleanDomain) : 'var(--color-surface-2)',
            color: status === 'failed' ? '#0e1b1a' : 'var(--color-ink)',
            fontSize: letterSize,
          }}
        >
          {letter}
        </span>
      ) : null}
      {status !== 'failed' && cleanDomain ? (
        <img
          src={`/api/favicon?domain=${encodeURIComponent(cleanDomain)}`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          draggable={false}
          className={`relative h-full w-full object-contain transition-opacity duration-200 ${status === 'loaded' ? 'opacity-100' : 'opacity-0'}`}
          style={{ padding }}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('failed')}
        />
      ) : null}
    </span>
  );
}
