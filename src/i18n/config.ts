export const LOCALE_STORAGE_KEY = 'queryfern.locale.v1';

export const LOCALES = [
  { code: 'en', nativeName: 'English', englishName: 'English', status: 'source' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', status: 'machine_translation_unverified' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', status: 'machine_translation_unverified' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', status: 'machine_translation_unverified' },
] as const;

export type LocaleCode = (typeof LOCALES)[number]['code'];
export type LocaleDefinition = (typeof LOCALES)[number];
export type TranslationStatus = LocaleDefinition['status'];

export function isLocaleCode(value: unknown): value is LocaleCode {
  return typeof value === 'string' && LOCALES.some((locale) => locale.code === value);
}

export function getLocaleDefinition(code: LocaleCode): LocaleDefinition {
  return LOCALES.find((locale) => locale.code === code) || LOCALES[0];
}

export function isMachineTranslation(code: LocaleCode): boolean {
  return getLocaleDefinition(code).status === 'machine_translation_unverified';
}

export function readStoredLocale(): LocaleCode {
  try {
    if (typeof localStorage === 'undefined') return 'en';
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocaleCode(raw) ? raw : 'en';
  } catch {
    return 'en';
  }
}

export function writeStoredLocale(code: LocaleCode): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCALE_STORAGE_KEY, code);
  } catch {
    // localStorage may be unavailable in private contexts
  }
}
