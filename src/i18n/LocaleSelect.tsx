import React from 'react';
import { AlertTriangle, Globe2 } from 'lucide-react';
import { LOCALES, type LocaleCode } from './config';
import { useI18n } from './I18nProvider';

export function LocaleSelect({ compact = false, id = 'locale-select' }: { compact?: boolean; id?: string }) {
  const { locale, setLocale, machineTranslation, t } = useI18n();

  if (compact) {
    return (
      <div className="inline-flex flex-wrap items-center justify-end gap-2">
        <label className="relative inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink-2 shadow-sm">
          <Globe2 size={13} className="text-ink-3" />
          <span className="sr-only">{t('Language')}</span>
          <select
            aria-label={t('Language')}
            value={locale}
            onChange={(event) => setLocale(event.target.value as LocaleCode)}
            className="cursor-pointer appearance-none bg-transparent pr-1 text-[11.5px] font-semibold text-ink outline-none"
          >
            {LOCALES.map((option) => (
              <option key={option.code} value={option.code}>
                {option.nativeName}
              </option>
            ))}
          </select>
        </label>
        {machineTranslation ? (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber/35 bg-amber/10 px-2 py-0.5 text-[10px] font-medium text-warn-text"
            title={t('Machine translation — not verified by a native speaker')}
          >
            <AlertTriangle size={10} /> {t('Machine translation (unverified)')}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface-2/55 px-3.5 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <label className="label" htmlFor={id}>
            {t('Language')}
          </label>
          <div className="relative mt-1 max-w-[280px]">
            <Globe2 size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-2" />
            <select
              id={id}
              value={locale}
              onChange={(event) => setLocale(event.target.value as LocaleCode)}
              className="input appearance-none pl-8 pr-8 font-medium"
            >
              {LOCALES.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.nativeName} — {option.englishName}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-muted">▾</span>
          </div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            {t('Interface language. Your choice is saved locally for this browser/app. Numbers, dates, and currencies follow the selected language.')}
          </p>
        </div>
        {machineTranslation ? (
          <span
            className="inline-flex max-w-[240px] items-start gap-1.5 rounded-xl border border-amber/35 bg-amber/10 px-2.5 py-2 text-[10.5px] font-medium leading-relaxed text-warn-text"
            role="note"
          >
            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
            {t('Machine translation (unverified) — Polish, Spanish, and Ukrainian texts are generated automatically and may contain mistakes. English is the reference version.')}
          </span>
        ) : (
          <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[10.5px] font-medium text-muted">{t('Source language')}</span>
        )}
      </div>
    </div>
  );
}
