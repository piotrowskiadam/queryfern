import React from 'react';
import { ChevronDown, Moon, Palette, Search, Sun } from 'lucide-react';
import { Panel } from './Panel';
import { useMotionPreference } from '../lib/motion';
import { useTheme } from '../lib/ThemeProvider';
import type { ThemeDefinition } from '../lib/themes';
import { useI18n } from '../i18n/I18nProvider';
import { LocaleSelect } from '../i18n/LocaleSelect';

function ThemePreview({ theme }: { theme: ThemeDefinition }) {
  const { t } = useI18n();
  const s = theme.swatches;
  return (
    <div className="rounded-2xl border p-3.5 sm:p-4" style={{ background: s.paper, borderColor: s.line }}>
      <div className="rounded-2xl border p-4" style={{ background: s.surface, borderColor: s.line, boxShadow: '0 14px 30px -22px rgba(0,0,0,0.45)' }}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-xl" style={{ background: s.contrast, color: s.lime }}>
              <Search size={14} strokeWidth={2.2} />
            </span>
            <div>
              <div className="text-[12.5px] font-semibold leading-tight" style={{ color: s.ink }}>
                {t('Keyword overview')}
              </div>
              <div className="mt-0.5 text-[10px]" style={{ color: s.muted }}>
                {t('Live theme preview')}
              </div>
            </div>
          </div>
          <span className="rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ background: s.lime, color: s.onAccent }}>
            {t('Explore')}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border p-2.5" style={{ background: s.surface2, borderColor: s.line }}>
            <div className="text-[9.5px]" style={{ color: s.muted }}>{t('Search volume')}</div>
            <div className="mt-1 text-[17px] font-semibold leading-none tracking-[-0.03em]" style={{ color: s.ink }}>165K</div>
            <span className="mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ background: s.lime, color: s.onAccent }}>
              +12%
            </span>
          </div>
          <div className="rounded-xl border p-2.5" style={{ background: s.surface2, borderColor: s.line }}>
            <div className="text-[9.5px]" style={{ color: s.muted }}>{t('Difficulty')}</div>
            <div className="mt-1 text-[17px] font-semibold leading-none tracking-[-0.03em]" style={{ color: s.ink }}>28</div>
            <span className="mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-[9px] font-bold" style={{ background: s.coral, color: s.onAccent }}>
              {t('Easy')}
            </span>
          </div>
          <div className="rounded-xl border p-2.5" style={{ background: s.contrast, borderColor: s.contrast, color: s.contrastText }}>
            <div className="text-[9.5px] opacity-60">{t('Your domain')}</div>
            <div className="mt-1 text-[17px] font-semibold leading-none tracking-[-0.03em]" style={{ color: s.lime }}>#2</div>
            <span className="mt-1.5 block truncate text-[9px] opacity-65">example.com</span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {[s.lime, s.lime2, s.coral, s.sky, s.amber, s.surface2, s.ink, s.contrast].map((color, index) => (
              <span key={index} className="h-4 w-4 rounded-full border" style={{ background: color, borderColor: s.line }} title={color} />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md border px-1.5 py-0.5 text-[9px] font-semibold" style={{ background: s.surface2, color: s.ink2, borderColor: s.line }}>{t('AI Overview')}</span>
            <span className="rounded-md border px-1.5 py-0.5 text-[9px] font-semibold" style={{ background: s.surface2, color: s.ink2, borderColor: s.line }}>{t('Local pack')}</span>
          </div>
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between px-1 font-mono text-[9.5px] uppercase tracking-[0.1em]" style={{ color: s.muted }}>
        <span>{theme.name}</span>
        <span>{theme.mode === 'dark' ? t('Dark mode') : t('Light mode')}</span>
      </div>
    </div>
  );
}

export function AppearancePanel() {
  const { t } = useI18n();
  const { mode, activeTheme, lightThemes, darkThemes, setMode, setTheme } = useTheme();
  const { reduceMotion, setReduceMotion, systemReduceMotion, storedPreference } = useMotionPreference();
  const themes = mode === 'light' ? lightThemes : darkThemes;

  return (
    <Panel
      title={t('Appearance')}
      subtitle={t('Choose a color mode, pick a theme for that mode, and control how much motion Queryfern uses. Changes apply instantly and are remembered for this browser/app.')}
      action={
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted">
          <Palette size={13} className="text-ink-3" /> {activeTheme.name}
        </span>
      }
      id="appearance"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
        <div className="space-y-4">
          <LocaleSelect id="appearance-locale-select" />

          <div>
            <div className="label">{t('Color mode')}</div>
            <div className="inline-flex rounded-full border border-line bg-surface-2 p-1" role="group" aria-label={t('Color mode')}>
              {(
                [
                  { value: 'light', label: t('Light'), icon: Sun },
                  { value: 'dark', label: t('Dark'), icon: Moon },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = mode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMode(option.value)}
                    className={`focus-ring inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                      active ? 'bg-contrast text-contrast-text shadow-sm' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Icon size={14} strokeWidth={2} />
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              {mode === 'light'
                ? t('Light mode active · {count} light themes available.', { count: lightThemes.length })
                : t('Dark mode active · {count} dark themes available.', { count: darkThemes.length })}
            </p>
          </div>

          <div>
            <label className="label" htmlFor="theme-select">
              {mode === 'light' ? t('Light theme') : t('Dark theme')}
            </label>
            <div className="relative">
              <select
                id="theme-select"
                value={activeTheme.id}
                onChange={(event) => setTheme(event.target.value)}
                className="input appearance-none pr-9 font-medium"
              >
                {themes.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">{t(activeTheme.description)}</p>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-surface-2/55 px-3.5 py-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-ink">{t('Reduce animation')}</div>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                {t('Pause count-ups, chart draw-ins, and micro-interactions across Queryfern. Saved locally for this browser/app.')}
              </p>
              {systemReduceMotion && storedPreference === null ? (
                <p className="mt-1 text-[10.5px] text-muted-2">{t('Currently on because your system is set to reduce motion.')}</p>
              ) : null}
            </div>
            <button
              type="button"
              id="reduce-motion-toggle"
              role="switch"
              aria-checked={reduceMotion}
              aria-label={t('Reduce animation')}
              onClick={() => setReduceMotion(!reduceMotion)}
              className={`focus-ring relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition ${
                reduceMotion ? 'border-contrast bg-contrast' : 'border-line-strong bg-surface'
              }`}
            >
              <span
                className={`absolute left-0 top-0.5 h-[18px] w-[18px] rounded-full shadow-sm transition-transform ${
                  reduceMotion ? 'translate-x-[22px] bg-lime' : 'translate-x-0.5 bg-line-strong'
                }`}
                aria-hidden="true"
              />
            </button>
          </div>

          <div className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-3 text-[11.5px] leading-relaxed text-muted">
            <span className="font-semibold text-ink">{t('Popular palettes, adapted for Queryfern:')}</span>{' '}
            {t('Dracula, Monokai, Nord, One Dark, Solarized Light, GitHub Light, Catppuccin Latte and Rosé Pine Dawn — alongside the original Queryfern light and dark themes. Theme choice is stored locally in this browser/app.')}
          </div>
        </div>

        <div>
          <div className="label">{t('Preview')}</div>
          <ThemePreview theme={activeTheme} />
        </div>
      </div>
    </Panel>
  );
}
