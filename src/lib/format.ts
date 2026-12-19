const compactFormatter = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const fullFormatter = new Intl.NumberFormat('en-US');

export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (Math.abs(value) < 1000) return fullFormatter.format(value);
  return compactFormatter.format(value).replace('.0', '');
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return fullFormatter.format(Math.round(value));
}

export function formatCurrency(value: number | null | undefined, options: { cents?: boolean } = {}): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const cents = options.cents ?? (Math.abs(value) < 100);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(value);
}

export function formatCost(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value === 0) return 'Free · cached';
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toFixed(3)}`;
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${formatNumber(value)}%`;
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
  const formatted = new Intl.DateTimeFormat('en-US', {
    month,
    day: 'numeric',
    ...(year ? { year: 'numeric' } : {}),
  }).format(date);
  if (!time) return formatted;
  return `${formatted} · ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date)}`;
}

export function formatRelative(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(date);
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthLabel(year: number, month: number): string {
  return `${MONTHS_SHORT[Math.max(0, Math.min(11, month - 1))]} ${String(year).slice(2)}`;
}

export function monthLabelLong(year: number, month: number): string {
  return `${MONTHS_SHORT[Math.max(0, Math.min(11, month - 1))]} ${year}`;
}

export function capitalize(value: string | null | undefined): string {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function kdInfo(kd: number | null | undefined): { label: string; color: string; soft: string; description: string } {
  const soft = (variable: string) => `color-mix(in srgb, var(${variable}) 15%, transparent)`;
  if (kd === null || kd === undefined) {
    return { label: 'Unknown', color: 'var(--color-muted-2)', soft: soft('--color-muted-2'), description: 'Difficulty data is not available for this keyword.' };
  }
  if (kd <= 10) return { label: 'Very easy', color: 'var(--kd-very-easy)', soft: soft('--kd-very-easy'), description: 'A new page with a modest link profile can compete.' };
  if (kd <= 30) return { label: 'Easy', color: 'var(--kd-easy)', soft: soft('--kd-easy'), description: 'Reachable with focused content and a few quality links.' };
  if (kd <= 50) return { label: 'Medium', color: 'var(--kd-medium)', soft: soft('--kd-medium'), description: 'Needs strong on-page relevance and a solid link profile.' };
  if (kd <= 70) return { label: 'Hard', color: 'var(--kd-hard)', soft: soft('--kd-hard'), description: 'Competitive — established sites and meaningful links are required.' };
  return { label: 'Very hard', color: 'var(--kd-very-hard)', soft: soft('--kd-very-hard'), description: 'Dominated by authoritative pages with heavy link profiles.' };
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
  return FEATURE_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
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
