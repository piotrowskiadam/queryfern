# Queryfern design system

Queryfern is a **calm, high-density research instrument** with a warm paper/ink-green editorial identity. It should feel trustworthy and analytical, not like a generic SaaS dashboard. Most surfaces are **Operate** mode: clarity, scanability, fast feedback, restrained personality. Marketing landing pages are **Persuade** mode with a bolder display voice.

## Visual world

- **Warm paper** ground (`#f3f0e8` light) with **deep ink-green** contrast panels/sidebar (`#0e1b1a`), **lime** primary accent (`#d8f45b`), **coral** alert/negative accent (`#f56b4a`), **sky** info, **amber** warnings.
- Editorial/print feel: generous whitespace, strong display headings, thin rules, soft shadows, subtle dot-grid backgrounds, small mono uppercase labels used as *metadata/data* (never as fake technical costume).
- Ten themes share semantic tokens; every component must work across all of them (Original Queryfern light/dark, Solarized Light, GitHub Light, Catppuccin Latte, Rosé Pine Dawn, Dracula, Monokai, Nord, One Dark).
- Reference screenshots: `docs/screenshots/*.png`, hero `docs/hero.png`, theme gallery `docs/themes/*.png`.

## Typography

| Role | Family | Usage |
|---|---|---|
| Display | **Bricolage Grotesque Variable** (bundled via Fontsource) | page headings, big metric numbers, brand wordmark; tight tracking down to `-0.045em` on large display, avoid tighter than `-0.04em` in body sizes |
| Body/UI | **Geist Variable** | default UI text, labels, buttons |
| Data/mono | **Geist Mono Variable** | numeric chips, small uppercase eyebrow/metadata, endpoints, keyboard hints |

No external font requests; fonts are bundled. Avoid system display faces.

## Tokens (semantic, theme-aware)

Defined in `src/index.css` under `:root, [data-theme="original"]`, `[data-theme="…"]`, and Tailwind `@theme inline` mappings. **Never hardcode palette colors in components**; use classes/CSS variables.

Core surface/text tokens:
`ink`, `ink-2`, `ink-3`, `paper`, `surface`, `surface-2`, `elevated`, `input-bg`, `row-hover`, `row-hover-alt`, `line`, `line-strong`, `muted`, `muted-2`, `contrast`, `contrast-2`, `contrast-text`, `sidebar`, `lime`, `lime-2`, `on-accent`, `coral`, `sky`, `amber`, `good`, `bad`, `danger-bg`, `danger-border`, `danger-text`, `danger-muted`, `danger-hover`, `warn-text`, `skeleton-a`, `skeleton-b`, `kd-*`, `intent-*`, `shadow-card`, `shadow-pop`, `scrollbar-thumb`.
Theme metadata/swatches live in `src/lib/themes.ts`; `ThemeProvider` applies `data-theme` + `data-mode` on `<html>` and persists in `localStorage` key `queryfern.theme.v2` (with pre-paint inline script in `index.html` to avoid flash).

## Layout and components

- **Shell:** fixed dark sidebar `272px` on desktop (`lg:pl-[272px]`), sticky header `64px`, main content max widths around `1180–1440px` depending on density (tables/lists use wider `1360–1440px`).
- **Cards/panels:** `card` class (surface, 1px `line` border, 16–24px radius, `shadow-card`), `Panel` wrapper for titled sections with optional action/subtitle. Declare elevation once (border or shadow; avoid border + big soft shadow stacks).
- **Buttons:** `btn` base + `btn-primary` (lime), `btn-dark` (ink), `btn-ghost`, `btn-soft`, sizes `btn-sm`, `btn-xs`, `h-11` for auth CTAs. Icons from `lucide-react` in a consistent 1.9–2.2 stroke weight; no emoji as UI icons (country flags are data emoji).
- **Inputs:** `input`, `label` CSS classes; focus rings via `focus-ring` (2px ink outline offset). Selects/checkboxes should use token colors (`accent-[var(--color-lime)]`).
- **Pills/badges:** rounded-full small labels for intent, KD bands, connection state, cached chips, selection counts. Tabular numerals (`tnum`) for all metrics.
- **Tables:** `KeywordTable` uses CSS `table-layout: fixed` with `<colgroup>` widths, full keyword wrapping (`break-words`, no ellipsis on keyword text), resizable columns via header-edge handles, and reorderable columns via `Columns` popover persisted in `localStorage` key `queryfern.keywordTable.v1`. Column icons/actions appear on the right; keep actions visible (default widths fit ~1080px with Position column).
- **Tooltips:** `Hint` renders in a portal with fixed positioning (never clipped by table/card overflow); dark `contrast` surface.
- **Drawers/modals:** `Modal` uses portal + backdrop blur + `animate-slide-up`; `AddKeywordsDrawer` slides from the right (`animate-slide-in-right`) with Escape/backdrop close, focus management, and inline validation. Don't hide essential functionality in modals when a drawer/inline pattern is lighter.
- **Toasts:** bottom-right stack (`aria-live="polite"`), dark contrast surface, icon pop + lifetime progress bar; keep messages concise and action-specific.
- **Auth pages (Agency):** split-screen dark brand panel + form card (`src/agency/AuthPages.tsx`), same tokens and typography as the app.
- **Empty/loading/error states:** always present; skeletons use `skeleton` class; errors use `ErrorPanel` with recovery action; empty states explain next action.

## Shipped themes

Queryfern has **10 built-in themes**, five light and five dark. Every screen, chart, table, modal, and tooltip follows the active palette. Open **Settings → Appearance** to switch color mode and theme. Each mode remembers its selection, and the live preview updates instantly.

| Light | Dark |
| --- | --- |
| **Original Queryfern**<br><img src="docs/themes/original.png" alt="Original Queryfern theme" width="100%"> | **Original Queryfern Dark**<br><img src="docs/themes/queryfern-dark.png" alt="Original Queryfern Dark theme" width="100%"> |
| **Solarized Light**<br><img src="docs/themes/solarized-light.png" alt="Solarized Light theme" width="100%"> | **Dracula**<br><img src="docs/themes/dracula.png" alt="Dracula theme" width="100%"> |
| **GitHub Light**<br><img src="docs/themes/github-light.png" alt="GitHub Light theme" width="100%"> | **Monokai**<br><img src="docs/themes/monokai.png" alt="Monokai theme" width="100%"> |
| **Catppuccin Latte**<br><img src="docs/themes/catppuccin-latte.png" alt="Catppuccin Latte theme" width="100%"> | **Nord**<br><img src="docs/themes/nord.png" alt="Nord theme" width="100%"> |
| **Rosé Pine Dawn**<br><img src="docs/themes/rose-pine-dawn.png" alt="Rosé Pine Dawn theme" width="100%"> | **One Dark**<br><img src="docs/themes/one-dark.png" alt="One Dark theme" width="100%"> |

- **Original Queryfern** uses warm paper, ink-green, and lime. **Original Queryfern Dark** is the default dark palette. The other eight themes adapt well-known palettes to Queryfern's interface tokens.
- **Color mode.** The segmented Light and Dark switch remembers the last theme used in each mode.
- **Theme dropdown.** Lists themes for the selected mode and shows a live preview with sample metric tiles, accent buttons, and chips.
- The choice is stored in `localStorage` under `queryfern.theme.v2` and applied before first paint by an inline script in `index.html`, so reloads do not flash. The desktop app stores it in its Chromium profile.
- Themes use CSS custom properties under `:root, [data-theme="original"]` and `[data-theme="…"]` blocks at the bottom of `src/index.css`. Components use semantic tokens such as `ink`, `paper`, `surface`, `line`, `lime`, `coral`, `contrast`, `on-accent`, `elevated`, `row-hover`, danger and warning tokens, and the KD and intent palettes. Charts, gauge rings, sparklines, favicon placeholders, tooltips, modals, sidebar glows, skeleton loaders, scrollbars, native form controls with `color-scheme`, checkboxes, and selects follow the active theme.
- The Settings page previews all tokens, and the rest of the app updates without a reload.

## Themes & motion preferences

- Theme picker in `Settings → Appearance` (`AppearancePanel.tsx`) with mode switch + mode-specific dropdown + live preview card.
- **Reduce animation** toggle in the same panel. Effective reduced motion = explicit local choice (`localStorage` `queryfern.reduceMotion.v1`) or, when unset, system `prefers-reduced-motion`. Applied before first paint via `index.html` + `data-reduce-motion` on `<html>`; components read `usePrefersReducedMotion()` from `src/lib/motion.tsx`. CSS disables animation/transition durations and stops toast progress; `AnimatedNumber`/`KdGauge`/`VolumeChart` check the pref directly.
- Respect reduced motion for every new animation: remove spatial movement, keep state/color feedback legible.

## Motion language

Purposeful, fast, never slow or decorative:
- **Metric count-ups** (`AnimatedNumber`): ease-out cubic, ~480 ms; key metrics count up on first load and animate on value changes.
- **KD gauge** (`KdGauge`): ring draws from zero over ~620 ms with `cubic-bezier(0.16, 1, 0.3, 1)`; number counts alongside.
- **Search volume chart** (`VolumeChart`): Recharts area entrance ~560 ms ease-out; disabled under reduced motion.
- **Feedback**: Copy as table flips to a `Copied` state with icon pop (~1.7 s); selection count badges pop; toasts have icon pop + progress bar; refresh completion check pops with values counting up; renamed keyword row flashes lime (`animate-row-confirm`); `.btn:active` gives subtle press feedback.
- **Guides**: routine transitions 150–300 ms; overlays/slide 220 ms; no bounce/elastic; no loops that distract from work; one authored moment per view is enough.

## Voice and copy

- Direct, practical copy. English is the source language; the UI also ships machine-translated Polish, Spanish, and Ukrainian (marked “Machine translation (unverified)” until native review). Use `t('English source', vars?)` from `useI18n()` for UI strings, keep English source copy concise and placeholder-based, and use `src/lib/format.ts` for locale-aware numbers/dates/currency. Language selection lives in Settings → Appearance (`LocaleSelect`) and on Agency auth/public report pages; chosen language persists in `localStorage` (`queryfern.locale.v1`). See `docs/I18N.md`.
- Controls name their action (`Copy as table`, `Manage keywords`, `Refresh selected`, `Save workspace settings`).
- Cost language must be precise: show actual cost, estimated cost before paid actions, clarify cached = free, avoid vague “credits”.
- Errors name the problem and recovery (connect API key, raise budget cap, retry).

## Accessibility / quality floor

- Body text contrast ≥ 4.5:1, large text ≥ 3:1; test all themes.
- Visible keyboard focus (`focus-ring`), semantic buttons/links/labels, `aria-label` on icon-only controls, `role="switch"` + `aria-checked` for toggles, `role="dialog"` + `aria-modal` for modals/drawers, Escape/backdrop/focus return.
- Tables keep full keyword text wrapping; never truncate keywords with ellipsis.
- No external network assets; self-host fonts/icons. No secrets or private client data in screenshots.
