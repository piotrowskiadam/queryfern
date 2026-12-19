import { useEffect, useState } from 'react';

export interface RecentSearch {
  keyword: string;
  locationCode: number;
  locationName: string;
  languageCode: string;
  languageName: string;
  timestamp: string;
}

const KEY = 'queryfern.recentSearches.v1';
const EVENT = 'queryfern:recent-changed';

export function getRecentSearches(): RecentSearch[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentSearch[]).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(entry: Omit<RecentSearch, 'timestamp'>): void {
  try {
    const current = getRecentSearches();
    const key = `${entry.keyword.toLowerCase()}|${entry.locationCode}|${entry.languageCode}`;
    const next = [
      { ...entry, timestamp: new Date().toISOString() },
      ...current.filter((item) => `${item.keyword.toLowerCase()}|${item.locationCode}|${item.languageCode}` !== key),
    ].slice(0, 12);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // localStorage may be unavailable in private contexts
  }
}

export function clearRecentSearches(): void {
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new Event(EVENT));
  } catch {
    // ignore
  }
}

export function useRecentSearches(): RecentSearch[] {
  const [items, setItems] = useState<RecentSearch[]>(() => getRecentSearches());
  useEffect(() => {
    const sync = () => setItems(getRecentSearches());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return items;
}

const PREFS_KEY = 'queryfern.market.v1';

export interface MarketPrefs {
  locationCode: number;
  languageCode: string;
}

export function getMarketPrefs(): MarketPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MarketPrefs>;
      const locationCode = Number(parsed.locationCode);
      if (Number.isFinite(locationCode) && locationCode > 0) {
        return { locationCode, languageCode: typeof parsed.languageCode === 'string' && parsed.languageCode ? parsed.languageCode : 'en' };
      }
    }
  } catch {
    // ignore
  }
  return { locationCode: 2840, languageCode: 'en' };
}

export function saveMarketPrefs(prefs: MarketPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
