import fs from 'node:fs';
import type { LocationOption, LanguageOption } from '../shared/types';
import { cacheGet, cacheSet } from './cache';
import { hasCredentials, dfsGet } from './dataforseo';
import { AppError } from './errors';

const POPULAR_ORDER = [
  'US', 'GB', 'CA', 'AU', 'IN', 'DE', 'FR', 'ES', 'IT', 'NL', 'BR', 'MX', 'JP', 'PL', 'SE', 'SG', 'AE', 'ZA', 'ID', 'PH',
];

let fallbackCache: LocationOption[] | null = null;

function loadFallback(): LocationOption[] {
  if (fallbackCache) return fallbackCache;
  try {
    const file = new URL('./data/locations-fallback.json', import.meta.url);
    fallbackCache = JSON.parse(fs.readFileSync(file, 'utf8')) as LocationOption[];
  } catch {
    fallbackCache = [
      {
        code: 2840,
        name: 'United States',
        iso: 'US',
        languages: [{ code: 'en', name: 'English' }, { code: 'es', name: 'Spanish' }],
      },
    ];
  }
  return fallbackCache;
}

function sortLocations(locations: LocationOption[]): LocationOption[] {
  return [...locations].sort((a, b) => {
    const ai = POPULAR_ORDER.indexOf(a.iso);
    const bi = POPULAR_ORDER.indexOf(b.iso);
    if (ai !== -1 || bi !== -1) {
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    }
    return a.name.localeCompare(b.name);
  });
}

interface RawLocation {
  location_code: number;
  location_name: string;
  country_iso_code: string;
  available_languages?: Array<{
    language_code: string;
    language_name: string;
    available_sources?: string[];
  }>;
}

function normalizeLocations(raw: RawLocation[]): LocationOption[] {
  return raw
    .map((item) => ({
      code: item.location_code,
      name: item.location_name,
      iso: item.country_iso_code || '',
      languages: (item.available_languages || [])
        .filter((lang) => !lang.available_sources || lang.available_sources.includes('google'))
        .map((lang) => ({ code: lang.language_code, name: lang.language_name })),
    }))
    .filter((item) => item.code && item.name && item.languages.length > 0);
}

const LOCATIONS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function getLocations(options: { refresh?: boolean } = {}): Promise<LocationOption[]> {
  if (!options.refresh) {
    const cached = await cacheGet<LocationOption[]>('locations', ['labs'], LOCATIONS_TTL_MS);
    if (cached?.value?.length) return sortLocations(cached.value);
  }
  if (hasCredentials()) {
    try {
      const { result } = await dfsGet<RawLocation>('/v3/dataforseo_labs/locations_and_languages', 'Locations', {
        free: true,
      });
      const normalized = sortLocations(normalizeLocations(result));
      if (normalized.length) {
        await cacheSet('locations', ['labs'], normalized);
        return normalized;
      }
    } catch {
      // fall through to bundled list
    }
  }
  return sortLocations(loadFallback());
}

export async function requireLocation(locationCodeRaw: unknown): Promise<LocationOption> {
  const locations = await getLocations();
  const parsed = Number(locationCodeRaw);
  const code = Number.isFinite(parsed) && parsed > 0 ? parsed : 2840;
  const found = locations.find((location) => location.code === code);
  if (!found) {
    throw new AppError(400, `Unsupported location code: ${String(locationCodeRaw)}. Pick another country.`, 'BAD_LOCATION');
  }
  return found;
}

export function requireLanguage(location: LocationOption, languageCodeRaw: unknown): LanguageOption {
  const requested = typeof languageCodeRaw === 'string' ? languageCodeRaw.trim().toLowerCase() : '';
  const found =
    location.languages.find((language) => language.code.toLowerCase() === requested) ||
    location.languages.find((language) => language.code === 'en') ||
    location.languages[0];
  if (!found) {
    throw new AppError(400, `No supported language for ${location.name}.`, 'BAD_LANGUAGE');
  }
  return found;
}

export function formatLocationLabel(locationCodeRaw: unknown): { code: number; languageCode: string } {
  const parsed = Number(locationCodeRaw);
  return { code: Number.isFinite(parsed) && parsed > 0 ? parsed : 2840, languageCode: 'en' };
}

let regionNames: Intl.DisplayNames | null = null;

export function countryName(isoCode: string): string {
  const code = (isoCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return isoCode || 'Unknown';
  try {
    regionNames = regionNames || new Intl.DisplayNames(['en'], { type: 'region' });
    return regionNames.of(code) || code;
  } catch {
    return code;
  }
}
