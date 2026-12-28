import { t } from '../i18n/translations';

export function parseBulkInput(raw: string, max = 100): { keywords: string[]; error: string | null } {
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const piece of raw.split(/[\n,]+/)) {
    const keyword = piece.replace(/\s+/g, ' ').trim().toLowerCase();
    if (!keyword) continue;
    if (keyword.length > 80) continue;
    if (seen.has(keyword)) continue;
    seen.add(keyword);
    keywords.push(keyword);
  }
  if (!keywords.length) return { keywords: [], error: t('Add at least one keyword.') };
  if (keywords.length > max) {
    return {
      keywords: keywords.slice(0, max),
      error: t('That is {count} keywords. Bulk overview handles up to {max} at once — only the first {max} are kept.', { count: keywords.length, max }),
    };
  }
  return { keywords, error: null };
}

export function defaultLanguageFor(location: { languages: Array<{ code: string; name: string }> } | undefined, preferred?: string): string {
  if (!location) return 'en';
  if (preferred && location.languages.some((language) => language.code === preferred)) return preferred;
  return location.languages.find((language) => language.code === 'en')?.code || location.languages[0]?.code || 'en';
}
