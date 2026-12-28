import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { LocationOption } from '../../shared/types';
import { defaultLanguageFor } from '../lib/keywords';
import { countryFlag } from '../lib/flags';
import { useI18n } from '../i18n/I18nProvider';

interface LocationSelectProps {
  locations: LocationOption[];
  locationCode: number;
  languageCode: string;
  onSelect: (locationCode: number, languageCode: string) => void;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  menuWidth?: number;
  compactOnMobile?: boolean;
}

export function LocationSelect({
  locations,
  locationCode,
  languageCode,
  onSelect,
  size = 'md',
  align = 'right',
  menuWidth = 320,
  compactOnMobile = false,
}: LocationSelectProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = locations.find((location) => location.code === locationCode) || locations[0];
  const language = selected?.languages.find((entry) => entry.code === languageCode);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return locations;
    return locations.filter(
      (location) =>
        location.name.toLowerCase().includes(needle) ||
        location.iso.toLowerCase().includes(needle) ||
        location.languages.some((entry) => entry.name.toLowerCase().includes(needle) || entry.code.toLowerCase() === needle),
    );
  }, [locations, query]);

  if (!selected) return null;

  const choose = (location: LocationOption, languageCodeChoice?: string) => {
    onSelect(location.code, languageCodeChoice || defaultLanguageFor(location, languageCode));
    setOpen(false);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`focus-ring inline-flex items-center gap-1.5 rounded-full font-medium text-ink transition hover:bg-surface-2 ${
          size === 'sm' ? 'h-8 px-2.5 text-[12px]' : 'h-9 px-3 text-[12.5px]'
        }`}
        title={t('Change market')}
      >
        <span className="shrink-0 text-[15px] leading-none" aria-hidden="true">
          {countryFlag(selected.iso)}
        </span>
        <span className={`max-w-[120px] truncate sm:max-w-[150px] ${compactOnMobile ? 'hidden sm:inline' : ''}`}>{selected.name}</span>
        {selected.languages.length > 1 && language ? (
          <span className={`rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[9.5px] uppercase leading-none text-muted ${compactOnMobile ? 'hidden sm:inline' : ''}`}>{language.code}</span>
        ) : null}
        <ChevronDown size={13} strokeWidth={2.2} className={`shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open ? (
        <div
          className={`animate-slide-up absolute top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-pop)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{ width: `min(${menuWidth}px, calc(100vw - 2rem))` }}
        >
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-2" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('Search countries…')}
                className="input input-sm pl-8"
                autoFocus
              />
            </div>
          </div>
          <div className="scroll-thin max-h-[304px] overflow-y-auto p-1.5" role="listbox" aria-label={t('Market')}>
            {filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-[12.5px] text-muted">{t('No markets match “{query}”.', { query })}</div>
            ) : (
              filtered.map((location) => {
                const active = location.code === selected.code;
                return (
                  <div
                    key={location.code}
                    className={`flex items-center gap-1 rounded-xl px-2 py-1 transition ${active ? 'bg-lime/35' : 'hover:bg-surface-2'}`}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => choose(location)}
                      className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1.5 py-1.5 text-left"
                    >
                      <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${active ? 'text-ink' : 'text-transparent'}`}>
                        <Check size={13} strokeWidth={3} />
                      </span>
                      <span className="w-5 shrink-0 text-center text-[15px] leading-none" aria-hidden="true">
                        {countryFlag(location.iso)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{location.name}</span>
                      <span className="font-mono text-[10px] uppercase text-muted-2">{location.iso}</span>
                    </button>
                    {location.languages.length > 1 ? (
                      <div className="flex shrink-0 items-center gap-0.5">
                        {location.languages.slice(0, 3).map((entry) => {
                          const langActive = active && entry.code === languageCode;
                          return (
                            <button
                              key={entry.code}
                              type="button"
                              title={`${location.name} · ${entry.name}`}
                              onClick={() => choose(location, entry.code)}
                              className={`focus-ring rounded-md px-1.5 py-1 font-mono text-[9.5px] font-medium uppercase transition ${
                                langActive ? 'bg-contrast text-contrast-text' : 'border border-line bg-surface text-muted hover:border-ink/30 hover:text-ink'
                              }`}
                            >
                              {entry.code}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
          <div className="flex items-center justify-between border-t border-line bg-surface-2/60 px-3.5 py-2 text-[10.5px] text-muted">
            <span>{t('{count} markets', { count: filtered.length })}</span>
            <span>Google · DataForSEO</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
