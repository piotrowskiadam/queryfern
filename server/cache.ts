import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { CACHE_DIR, ensureDataDirs } from './paths';

export function cacheFileName(namespace: string, parts: Array<string | number | boolean | null | undefined>): string {
  const hash = crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 32);
  const safeNamespace = namespace.replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
  return `${safeNamespace}-${hash}.json`;
}

interface CacheEntry<T> {
  cachedAt: string;
  value: T;
}

export async function cacheGet<T>(
  namespace: string,
  parts: Array<string | number | boolean | null | undefined>,
  ttlMs: number,
): Promise<{ value: T; cachedAt: string } | null> {
  const file = path.join(CACHE_DIR, cacheFileName(namespace, parts));
  try {
    const raw = await fsp.readFile(file, 'utf8');
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (!entry?.cachedAt) return null;
    if (Date.now() - Date.parse(entry.cachedAt) > ttlMs) return null;
    return { value: entry.value, cachedAt: entry.cachedAt };
  } catch {
    return null;
  }
}

export async function cacheSet<T>(
  namespace: string,
  parts: Array<string | number | boolean | null | undefined>,
  value: T,
  cachedAt = new Date().toISOString(),
): Promise<void> {
  ensureDataDirs();
  const file = path.join(CACHE_DIR, cacheFileName(namespace, parts));
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify({ cachedAt, value } satisfies CacheEntry<T>), 'utf8');
  await fsp.rename(tmp, file);
}

export async function withCache<T>(
  namespace: string,
  parts: Array<string | number | boolean | null | undefined>,
  ttlMs: number,
  refresh: boolean,
  loader: () => Promise<{ value: T; cost: number }>,
): Promise<{ value: T; cached: boolean; cachedAt: string; cost: number }> {
  if (!refresh) {
    const hit = await cacheGet<T>(namespace, parts, ttlMs);
    if (hit) return { value: hit.value, cached: true, cachedAt: hit.cachedAt, cost: 0 };
  }
  const loaded = await loader();
  const cachedAt = new Date().toISOString();
  await cacheSet(namespace, parts, loaded.value, cachedAt);
  return { value: loaded.value, cached: false, cachedAt, cost: loaded.cost };
}

export function cacheStats(): { entries: number; bytes: number } {
  ensureDataDirs();
  let entries = 0;
  let bytes = 0;
  for (const name of fs.readdirSync(CACHE_DIR)) {
    if (!name.endsWith('.json')) continue;
    try {
      const stat = fs.statSync(path.join(CACHE_DIR, name));
      entries += 1;
      bytes += stat.size;
    } catch {
      // ignore files removed mid-scan
    }
  }
  return { entries, bytes };
}

export function clearCache(): number {
  ensureDataDirs();
  let removed = 0;
  for (const name of fs.readdirSync(CACHE_DIR)) {
    if (!name.endsWith('.json')) continue;
    try {
      fs.unlinkSync(path.join(CACHE_DIR, name));
      removed += 1;
    } catch {
      // ignore
    }
  }
  return removed;
}

export function cacheTtlMs(hours: number): number {
  return hours * 60 * 60 * 1000;
}
