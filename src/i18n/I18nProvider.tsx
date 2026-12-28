import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getLocaleDefinition,
  isMachineTranslation,
  readStoredLocale,
  writeStoredLocale,
  type LocaleCode,
  type LocaleDefinition,
} from './config';
import { setActiveLocale, translate, type TranslationVars } from './translations';

interface I18nContextValue {
  locale: LocaleCode;
  localeInfo: LocaleDefinition;
  machineTranslation: boolean;
  setLocale: (locale: LocaleCode) => void;
  t: (source: string, vars?: TranslationVars) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(() => readStoredLocale());

  // Keep the non-React translation helper in sync before children render (format helpers use it).
  setActiveLocale(locale);

  useEffect(() => {
    writeStoredLocale(locale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dataset.locale = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: LocaleCode) => {
    setActiveLocale(next);
    setLocaleState(next);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      localeInfo: getLocaleDefinition(locale),
      machineTranslation: isMachineTranslation(locale),
      setLocale,
      t: (source, vars) => translate(locale, source, vars),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}
