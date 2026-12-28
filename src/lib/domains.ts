import type { TrackedDomain } from '../../shared/types';
import { t } from '../i18n/translations';

export function normalizeHost(host: string | null | undefined): string {
  return (host || '').trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
}

/** True when a hostname is the tracked domain or one of its subdomains. */
export function domainMatches(host: string | null | undefined, targetDomain: string | null | undefined): boolean {
  const h = normalizeHost(host);
  const t = normalizeHost(targetDomain);
  if (!h || !t) return false;
  return h === t || h.endsWith(`.${t}`);
}

export function findTrackedDomain(host: string | null | undefined, targets: TrackedDomain[] | undefined): TrackedDomain | null {
  if (!targets || !targets.length) return null;
  return targets.find((target) => domainMatches(host, target.domain)) || null;
}

export function positionBadgeStyle(position: number | null | undefined): { color: string; background: string; label: string } {
  if (position === null || position === undefined) {
    return {
      color: 'var(--color-muted-2)',
      background: 'color-mix(in srgb, var(--color-muted-2) 12%, transparent)',
      label: t('Not in the top 100'),
    };
  }
  if (position <= 3) return { color: 'var(--color-on-accent)', background: 'var(--color-lime)', label: t('Top {position} — excellent', { position }) };
  if (position <= 10) return { color: 'var(--color-contrast-text)', background: 'var(--color-contrast)', label: 'Top 10 — page one' };
  if (position <= 20) {
    return {
      color: 'var(--color-warn-text)',
      background: 'color-mix(in srgb, var(--color-amber) 22%, transparent)',
      label: t('Positions 11–20'),
    };
  }
  return {
    color: 'var(--color-muted)',
    background: 'color-mix(in srgb, var(--color-muted) 14%, transparent)',
    label: t('Position {position}', { position }),
  };
}
