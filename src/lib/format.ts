import { getActiveLocale, t } from '../i18n/translations';

const numberFormatCache = new Map<string, Intl.NumberFormat>();
const dateFormatCache = new Map<string, Intl.DateTimeFormat>();
const relativeFormatCache = new Map<string, Intl.RelativeTimeFormat>();

function numberFormat(options: Intl.NumberFormatOptions, locale = getActiveLocale()): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = numberFormatCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    numberFormatCache.set(key, formatter);
  }
  return formatter;
}

function dateFormat(options: Intl.DateTimeFormatOptions, locale = getActiveLocale()): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = dateFormatCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    dateFormatCache.set(key, formatter);
  }
  return formatter;
}

function relativeFormat(locale = getActiveLocale()): Intl.RelativeTimeFormat {
  let formatter = relativeFormatCache.get(locale);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'narrow' });
    relativeFormatCache.set(locale, formatter);
  }
  return formatter;
}

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (Math.abs(value) < 1000) return numberFormat({ maximumFractionDigits: 0 }).format(value);
  return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return numberFormat({ maximumFractionDigits: 0 }).format(Math.round(value));
}

export function formatCurrency(value: number | null | undefined, options: { cents?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const cents = options.cents ?? (Math.abs(value) < 100);
  return numberFormat({
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(value);
}

export function formatCost(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value === 0) return t('Free · cached');
  const digits = value < 0.01 ? 4 : 3;
  return numberFormat({
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const formatted = numberFormat({
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: 'exceptZero',
  }).format(value);
  return `${formatted}%`;
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${numberFormat({ maximumFractionDigits: 0, signDisplay: 'exceptZero' }).format(value)}%`;
}

/** DataForSEO returns timestamps like "2026-12-16 01:57:49 +00:00". */
export function parseDfsDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = value.trim().replace(' ', 'T').replace(/ ([+-]\d{2}:\d{2})$/, '$1');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: string | Date | null | undefined, options: { month?: 'short' | 'long'; year?: boolean; time?: boolean } = {}): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? parseDfsDate(value) : value;
  if (!date) return '—';
  const { month = 'short', year = true, time = false } = options;
  const formatted = dateFormat({
    month,
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
  }).format(date);
  if (!time) return formatted;
  return `${formatted} · ${dateFormat({ hour: 'numeric', minute: '2-digit' }).format(date)}`;
}

export function formatRelative(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return t('just now');
  if (minutes < 60) return relativeFormat().format(-minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (hours < 24) return relativeFormat().format(-hours, 'hour');
  const days = Math.round(hours / 24);
  if (days < 30) return relativeFormat().format(-days, 'day');
  return formatDate(date);
}

export function monthLabel(year: number, month: number): string {
  const date = new Date(Date.UTC(year, Math.max(0, Math.min(11, month - 1)), 1));
  return dateFormat({ month: 'short', year: '2-digit', timeZone: 'UTC' }).format(date);
}

export function monthLabelLong(year: number, month: number): string {
  const date = new Date(Date.UTC(year, Math.max(0, Math.min(11, month - 1)), 1));
  return dateFormat({ month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function capitalize(value: string | null | undefined): string {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const regionNamesCache = new Map<string, Intl.DisplayNames | null>();

/** Localized country/region display name from an ISO 3166-1 alpha-2 code (e.g. PL → Polska). */
export function regionName(isoCode: string | null | undefined): string {
  const code = (isoCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return isoCode || '—';
  const locale = getActiveLocale();
  let display = regionNamesCache.get(locale);
  if (display === undefined) {
    try {
      display = new Intl.DisplayNames([locale], { type: 'region' });
    } catch {
      display = null;
    }
    regionNamesCache.set(locale, display);
  }
  try {
    return display?.of(code) || code;
  } catch {
    return code;
  }
}

export function kdInfo(kd: number | null | undefined): { label: string; color: string; soft: string; description: string } {
  const soft = (variable: string) => `color-mix(in srgb, var(${variable}) 15%, transparent)`;
  if (kd === null || kd === undefined) {
    return {
      label: t('Unknown'),
      color: 'var(--color-muted-2)',
      soft: soft('--color-muted-2'),
      description: t('Difficulty data is not available for this keyword.'),
    };
  }
  if (kd <= 10) {
    return {
      label: t('Very easy'),
      color: 'var(--kd-very-easy)',
      soft: soft('--kd-very-easy'),
      description: t('A new page with a modest link profile can compete.'),
    };
  }
  if (kd <= 30) {
    return {
      label: t('Easy'),
      color: 'var(--kd-easy)',
      soft: soft('--kd-easy'),
      description: t('Reachable with focused content and a few quality links.'),
    };
  }
  if (kd <= 50) {
    return {
      label: t('Medium'),
      color: 'var(--kd-medium)',
      soft: soft('--kd-medium'),
      description: t('Needs strong on-page relevance and a solid link profile.'),
    };
  }
  if (kd <= 70) {
    return {
      label: t('Hard'),
      color: 'var(--kd-hard)',
      soft: soft('--kd-hard'),
      description: t('Competitive — established sites and meaningful links are required.'),
    };
  }
  return {
    label: t('Very hard'),
    color: 'var(--kd-very-hard)',
    soft: soft('--kd-very-hard'),
    description: t('Dominated by authoritative pages with heavy link profiles.'),
  };
}

const INTENT_LABEL_KEYS: Record<string, string> = {
  informational: 'Informational',
  commercial: 'Commercial',
  transactional: 'Transactional',
  navigational: 'Navigational',
};

/** Localized display label for a DataForSEO search-intent value (e.g. informational → Informacyjna). */
export function intentLabel(intent: string | null | undefined): string {
  const raw = (intent || '').trim();
  if (!raw) return '';
  const direct = INTENT_LABEL_KEYS[raw.toLowerCase()];
  if (direct) return t(direct);
  // Some payloads can combine labels with commas/slashes; translate each known part while preserving separators.
  return raw
    .split(/(\s*[,/]\s*)/)
    .map((part) => {
      if (/^\s*[,/]\s*$/.test(part)) return part;
      const key = INTENT_LABEL_KEYS[part.trim().toLowerCase()];
      return key ? t(key) : capitalize(part);
    })
    .join('');
}

export function intentColor(intent: string | null | undefined): { color: string; bg: string } {
  const tint = (variable: string, pct = 16) => `color-mix(in srgb, var(${variable}) ${pct}%, transparent)`;
  switch ((intent || '').toLowerCase()) {
    case 'informational':
      return { color: 'var(--intent-info)', bg: tint('--intent-info') };
    case 'commercial':
      return { color: 'var(--intent-commercial)', bg: tint('--intent-commercial', 18) };
    case 'transactional':
      return { color: 'var(--intent-transactional)', bg: tint('--intent-transactional') };
    case 'navigational':
      return { color: 'var(--intent-navigational)', bg: tint('--intent-navigational') };
    default:
      return { color: 'var(--intent-default)', bg: tint('--intent-default', 14) };
  }
}

export interface SerpFeatureMeta {
  key: string;
  label: string;
  short: string;
}

const FEATURE_LABELS: Record<string, string> = {
  ai_overview: 'AI Overview',
  ai_overview_sitelink: 'AI Overview links',
  featured_snippet: 'Featured snippet',
  people_also_ask: 'People also ask',
  related_searches: 'Related searches',
  local_pack: 'Local pack',
  knowledge_graph: 'Knowledge panel',
  knowledge_panel: 'Knowledge panel',
  knowledge_card: 'Knowledge card',
  video: 'Video',
  video_th: 'Video thumbnail',
  short_videos: 'Short videos',
  top_stories: 'Top stories',
  news: 'News',
  images: 'Images',
  image: 'Image pack',
  image_th: 'Image thumbnail',
  paid: 'Paid ads',
  paid_top: 'Top ads',
  paid_bottom: 'Bottom ads',
  paid_sitelink: 'Ad sitelinks',
  shopping: 'Shopping',
  organic_shopping: 'Shopping',
  sitelink: 'Sitelinks',
  review: 'Reviews',
  reviews: 'Reviews',
  twitter: 'Discussions',
  discussion: 'Discussions',
  discussions_and_forums: 'Discussions and forums',
  recipes: 'Recipes',
  scholarly_articles: 'Scholarly articles',
  answer_box: 'Answer box',
  app: 'App pack',
  carousel: 'Carousel',
  multi_carousel: 'Carousel',
  hotels_pack: 'Hotels pack',
  google_flights: 'Flights',
  google_reviews: 'Google reviews',
  third_party_reviews: 'Third-party reviews',
  people_also_search: 'People also search for',
  questions_and_answers: 'Q&A',
  popular_products: 'Popular products',
  podcasts: 'Podcasts',
  events: 'Events',
  stocks_box: 'Stocks',
  visual_stories: 'Visual stories',
  commercial_units: 'Commercial units',
  perspectives: 'Perspectives',
  compare_sites: 'Compare sites',
  product_considerations: 'Product considerations',
  map: 'Map',
  jobs: 'Jobs',
  mention_carousel: 'Mentions',
  top_sights: 'Top sights',
  refine_products: 'Product refinements',
  results_container: 'Results container',
  local_services: 'Local services',
  google_hotels: 'Hotels',
  math_solver: 'Math solver',
  currency_box: 'Currency converter',
  find_results_on: 'Find results on',
};

export function featureLabel(key: string): string {
  const english = FEATURE_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
  return t(english);
}

export function isNoteworthyFeature(key: string): boolean {
  return !['organic', 'related_searches'].includes(key);
}

export function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>): void {
  const csv = [headers.map(csvEscape).join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join('\r\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.replace(/[^a-z0-9._-]+/gi, '-').toLowerCase();
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function truncate(value: string, max = 42): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
