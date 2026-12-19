import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR, ensureDataDirs } from './paths';

const FAVICON_DIR = path.join(DATA_DIR, 'favicons');
const FAVICON_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAVICON_BYTES = 512 * 1024;
const FETCH_TIMEOUT_MS = 6000;
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface FaviconResult {
  data: Buffer;
  contentType: string;
}

interface FaviconMeta {
  domain: string;
  contentType: string;
  cachedAt: string;
  source: string;
}

const PROVIDERS: Array<{ name: string; url: (domain: string) => string }> = [
  { name: 'google', url: (domain) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64` },
  { name: 'duckduckgo', url: (domain) => `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico` },
];

/** Lower-cases and validates a hostname before it is used for a favicon lookup. */
export function normalizeFaviconDomain(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let domain = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!domain || domain.length > 253) return null;
  if (domain.includes('..') || domain.includes('/') || domain.includes('\\') || /\s/.test(domain)) return null;
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(domain)) return null;
  if (!domain.includes('.')) return null;
  const labels = domain.split('.');
  if (labels.some((label) => !label || label.length > 63 || label.startsWith('-') || label.endsWith('-'))) return null;
  return domain;
}

/** Checks magic bytes so we never serve an HTML error page as an image. */
export function sniffImageType(data: Buffer): string | null {
  if (data.length < 4) return null;
  if (data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47) return 'image/png';
  if (data[0] === 0x00 && data[1] === 0x00 && (data[2] === 0x01 || data[2] === 0x02) && data[3] === 0x00) return 'image/x-icon';
  if (data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46) return 'image/gif';
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.subarray(0, 4).toString('ascii') === 'RIFF' && data.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  const head = data.subarray(0, 256).toString('utf8').trimStart().toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) return 'image/svg+xml';
  return null;
}

function faviconPaths(domain: string): { meta: string; bin: string } {
  const hash = crypto.createHash('sha1').update(domain).digest('hex');
  return {
    meta: path.join(FAVICON_DIR, `${hash}.json`),
    bin: path.join(FAVICON_DIR, `${hash}.bin`),
  };
}

async function readCachedFavicon(domain: string): Promise<{ result: FaviconResult; fresh: boolean } | null> {
  const paths = faviconPaths(domain);
  try {
    const meta = JSON.parse(await fsp.readFile(paths.meta, 'utf8')) as FaviconMeta;
    const data = await fsp.readFile(paths.bin);
    if (!data.length || !meta.contentType) return null;
    return {
      result: { data, contentType: meta.contentType },
      fresh: Date.now() - Date.parse(meta.cachedAt) < FAVICON_TTL_MS,
    };
  } catch {
    return null;
  }
}

async function writeCachedFavicon(domain: string, result: FaviconResult, source: string): Promise<void> {
  fs.mkdirSync(FAVICON_DIR, { recursive: true });
  const paths = faviconPaths(domain);
  const meta: FaviconMeta = { domain, contentType: result.contentType, cachedAt: new Date().toISOString(), source };
  const tmpBin = `${paths.bin}.${process.pid}.${Date.now()}.tmp`;
  const tmpMeta = `${paths.meta}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmpBin, result.data);
  await fsp.writeFile(tmpMeta, JSON.stringify(meta), 'utf8');
  await fsp.rename(tmpBin, paths.bin);
  await fsp.rename(tmpMeta, paths.meta);
}

async function fetchFaviconFromProvider(url: string): Promise<FaviconResult | null> {
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
        // ignore
      }
      return null;
    }
    const lengthHeader = Number(response.headers.get('content-length'));
    if (Number.isFinite(lengthHeader) && lengthHeader > MAX_FAVICON_BYTES) {
      try {
        await response.body?.cancel();
      } catch {
        // ignore
      }
      return null;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > MAX_FAVICON_BYTES) return null;
    const sniffed = sniffImageType(buffer);
    if (!sniffed) return null;
    return { data: buffer, contentType: sniffed };
  } catch {
    return null;
  }
}

async function loadFavicon(domain: string): Promise<FaviconResult | null> {
  const cached = await readCachedFavicon(domain);
  if (cached?.fresh) return cached.result;

  for (const provider of PROVIDERS) {
    const fetched = await fetchFaviconFromProvider(provider.url(domain));
    if (fetched) {
      await writeCachedFavicon(domain, fetched, provider.name).catch(() => undefined);
      return fetched;
    }
  }

  // Network hiccup or providers unavailable: keep serving a previously cached icon if we have one.
  if (cached) return cached.result;
  return null;
}

const inFlight = new Map<string, Promise<FaviconResult | null>>();

export function getFavicon(domain: string): Promise<FaviconResult | null> {
  const pending = inFlight.get(domain);
  if (pending) return pending;
  const promise = loadFavicon(domain).finally(() => inFlight.delete(domain));
  inFlight.set(domain, promise);
  return promise;
}

ensureDataDirs();
