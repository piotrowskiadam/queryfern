import { normalizeFaviconDomain } from './favicons';

/**
 * Accepts a bare domain, a URL, or a URL with a path/www and returns the registrable hostname
 * (lower-case, without "www."). Returns null for anything that is not a valid hostname.
 */
export function normalizeTargetDomain(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let hostname: string;
  try {
    hostname = new URL(candidate).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!hostname) return null;
  hostname = hostname.replace(/\.$/, '').replace(/^www\./, '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return null;
  return normalizeFaviconDomain(hostname);
}

/** True when a SERP result hostname is the tracked domain or one of its subdomains. */
export function hostMatchesDomain(host: string | null | undefined, targetDomain: string | null | undefined): boolean {
  if (!host || !targetDomain) return false;
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  const normalizedHost = normalize(host);
  const normalizedTarget = normalize(targetDomain);
  if (!normalizedHost || !normalizedTarget) return false;
  return normalizedHost === normalizedTarget || normalizedHost.endsWith(`.${normalizedTarget}`);
}
