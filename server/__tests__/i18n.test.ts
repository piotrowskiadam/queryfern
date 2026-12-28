import { afterEach, describe, expect, it } from 'vitest';
import { LOCALES, getLocaleDefinition, isLocaleCode, isMachineTranslation } from '../../src/i18n/config';
import { DICTIONARIES, getActiveLocale, hasTranslation, setActiveLocale, t, translate } from '../../src/i18n/translations';
import { intentLabel } from '../../src/lib/format';

afterEach(() => {
  setActiveLocale('en');
});

describe('i18n configuration and helpers', () => {
  it('defines English as the source language and marks Polish, Spanish, and Ukrainian as machine translations', () => {
    expect(LOCALES.map((locale) => locale.code)).toEqual(['en', 'pl', 'es', 'uk']);
    expect(getLocaleDefinition('en')).toMatchObject({ englishName: 'English', status: 'source' });
    for (const code of ['pl', 'es', 'uk'] as const) {
      expect(isMachineTranslation(code)).toBe(true);
      expect(getLocaleDefinition(code).status).toBe('machine_translation_unverified');
    }
    expect(isMachineTranslation('en')).toBe(false);
    expect(isLocaleCode('pl')).toBe(true);
    expect(isLocaleCode('de')).toBe(false);
  });

  it('falls back to English source strings and interpolates placeholders', () => {
    setActiveLocale('en');
    expect(getActiveLocale()).toBe('en');
    expect(t('Hello {name}', { name: 'Alex' })).toBe('Hello Alex');
    expect(translate('es', 'Untranslated test key')).toBe('Untranslated test key');
    expect(translate('pl', 'Count: {count}', { count: 3 })).toContain('3');
    expect(translate('uk', 'Count: {count}', { count: 3 })).toContain('3');
  });

  it('translates search-intent labels for known intents and keeps unknown values readable', () => {
    expect(intentLabel('informational')).toBe('Informational');
    setActiveLocale('pl');
    expect(intentLabel('informational')).toBe('Informacyjna');
    expect(intentLabel('commercial')).toBe('Komercyjna');
    expect(intentLabel('transactional')).toBe('Transakcyjna');
    expect(intentLabel('navigational')).toBe('Nawigacyjna');
    expect(intentLabel('informational, commercial')).toBe('Informacyjna, Komercyjna');
    expect(intentLabel('custom-intent')).toBe('Custom-intent');
    setActiveLocale('es');
    expect(intentLabel('transactional')).toBe('Transaccional');
    setActiveLocale('uk');
    expect(intentLabel('informational')).toBe('Інформаційний');
  });

  it('keeps placeholders consistent in every translation entry', () => {
    const placeholders = (value: string) => Array.from(value.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (match) => match[1]).sort();
    for (const [locale, dictionary] of Object.entries(DICTIONARIES)) {
      for (const [source, translation] of Object.entries(dictionary)) {
        expect(translation.trim(), `${locale}: empty translation for "${source}"`).not.toBe('');
        expect(placeholders(translation), `${locale}: placeholder mismatch for "${source}"`).toEqual(placeholders(source));
        expect(hasTranslation(locale as 'pl' | 'es' | 'uk', source)).toBe(true);
      }
    }
  });
});
