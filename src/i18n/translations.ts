import type { LocaleCode } from './config';
import { es } from './locales/es';
import { pl } from './locales/pl';
import { uk } from './locales/uk';

export type Dictionary = Record<string, string>;
export type TranslationVars = Record<string, string | number>;

const DICTIONARIES: Record<Exclude<LocaleCode, 'en'>, Dictionary> = { pl, es, uk };

let activeLocale: LocaleCode = 'en';

export function setActiveLocale(locale: LocaleCode): void {
  activeLocale = locale;
}

export function getActiveLocale(): LocaleCode {
  return activeLocale;
}

export function translate(locale: LocaleCode, source: string, vars?: TranslationVars): string {
  let template = locale === 'en' ? source : DICTIONARIES[locale][source] ?? source;
  if (vars) {
    for (const [key, value] of Object.entries(vars)) {
      template = template.replace(new RegExp(`\\{${key}\\}`, 'g'), String(value));
    }
  }
  return template;
}

/** Translate an English source string into the currently active locale. */
export function t(source: string, vars?: TranslationVars): string {
  return translate(activeLocale, source, vars);
}

export function hasTranslation(locale: Exclude<LocaleCode, 'en'>, source: string): boolean {
  return Object.prototype.hasOwnProperty.call(DICTIONARIES[locale], source);
}

export { DICTIONARIES };
