# Forking and customizing Queryfern

Queryfern is MIT-licensed, and the repository is structured so you can fork it, rebrand it, or build a specialized edition without fighting a monolith. This guide covers how to fork cleanly, what to change for a rebrand, where the extension seams are, and what to keep in sync with upstream.

If you are an AI coding agent working in a fork, start with [`AGENTS.md`](../AGENTS.md) and keep this file plus the other docs updated as you change behavior.

## Before you fork

- **License and attribution:** MIT requires keeping the copyright and permission notice (`LICENSE`). You do not have to keep the Queryfern name, but you must keep the license text. Update the README disclaimer so users know your fork is not the upstream project and remains unaffiliated with DataForSEO.
- **Trademarks:** DataForSEO is a third-party service. Keep references to DataForSEO factual (the integration uses its API under the user's own account); do not imply endorsement. Do not add references to competitors from old versions.
- **Secrets and user data:** Never commit `.env`, `.data/`, real credentials, real client keyword lists, cache files, or exported reports. Add your own local `.env`/data directories to `.gitignore` if you introduce new ones.
- **Pick your base branch:** Fork `main` for a Freelancer-based fork. Fork `agency` if you want the team/auth/SQLite foundation (it is in active development; check `docs/AGENCY_PLAN.md` on that branch). If your fork needs both, keep the same branch model and merge `main` into `agency` regularly.

## Keeping in sync with upstream

```bash
git clone https://github.com/<you>/<fork>.git
cd <fork>
git remote add upstream https://github.com/piotrowskiadam/queryfern.git
git fetch upstream

# On main:
git checkout main
git merge upstream/main

# On agency:
git checkout agency
git merge upstream/agency
```

Guidelines:

- Keep your customizations on focused branches and merge them into your release branch; avoid rewriting shared history that you still want to pull from upstream.
- Do **not** edit generated files (`dist/`, `dist-agency/`, `desktop/server.cjs`, `release/`, `release-artifacts/`, `package-lock.json` by hand). Run the build/packaging scripts instead.
- Database migrations are append-only. If you add schema changes to an Agency fork, add a new migration version in `server/agency/db.ts`; never edit migration 1.
- If you change shared API shapes or list fields, update both the Freelancer JSON store and the Agency SQLite store (`storage/types.ts` contracts) so you can keep merging.
- Keep `AGENTS.md`, `ARCHITECTURE.md`, `docs/API.md`, `docs/DEVELOPMENT.md`, and `GLOSSARY.md` accurate in your fork. Future agents and contributors rely on them more than on commit history.
- Upstream's release tags (`v*` for Freelancer) and planned `agency-v*` tags are not your fork's releases. Change the GitHub repository URLs, badge/release links, desktop update/package references, and workflow permissions before tagging.

## Fork checklist: rebranding

Search first, then edit systematically (use your own fork-specific commands; don't blind-replace in a dirty tree):

```bash
# Places where the product/repository identity appears
grep -RIn --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist --exclude-dir=dist-agency \
  --exclude-dir=release --exclude-dir=release-artifacts \
  -E "Queryfern|queryfern|piotrowskiadam|com\\.piotrowskiadam|KeyScope" .
```

Typical places to update:

| Area | Files / notes |
|---|---|
| Package metadata | `package.json` (`name`, `description`, `homepage`, `bugs.url`, `repository.url`, `keywords`, optional `author`), root `package-lock.json` via `npm install --package-lock-only` after editing package name. |
| Docs | `README.md`, `AGENTS.md`, `ARCHITECTURE.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/*`, `SECURITY.md`, `CONTRIBUTING.md`; replace repo URLs and release links. |
| Web shell | `index.html` (`<title>`, meta description, `theme-color`, pre-paint storage keys if renamed), `public/favicon.svg`, `src/components/Logo.tsx`, `src/components/Favicon.tsx`, auth pages (`src/agency/AuthPages.tsx`), desktop window title. |
| Runtime identifiers | Server headers/log prefixes (`[queryfern]`, `[queryfern-agency]`), user-facing error strings, `src/agency-main.tsx` `document.title`, desktop `APP_NAME`, app user model ID `com.piotrowskiadam.queryfern`, About dialog, desktop data/env file names (`queryfern.env`), installer paths (`queryfern-app`, `queryfern.desktop`). |
| Build/package | `desktop/package.mjs` (`name`, `executableName`, required files), `desktop/install-local.sh`, `scripts/package-linux.sh`, `scripts/package-windows.ps1`, `scripts/package-macos.sh`, `scripts/build-release-artifacts.sh` (artifact filename prefixes/paths), `desktop/installer.nsi`. |
| Workflows | `.github/workflows/release.yml` (release title/asset names; note `gh release` commands use `GH_REPO` = current repo, good), `ci.yml`. If you publish containers, set your own GHCR image name. |
| Environment/storage keys | `QUERYFERN_*` env vars, `queryfern.*` localStorage keys, default data dir `.data`, SQLite filename `agency.sqlite`. Renaming env vars/localStorage keys breaks existing users unless you add migration/compatibility reads. |
| Branding assets | `desktop/icon.png`, `icon.ico`, `icon.icns`, `public/favicon.svg`, `docs/hero.png`, screenshots/themes. Check `desktop/installer.nsi` and desktop `BrowserWindow` `backgroundColor`/icon references. |
| Themes | Keep the semantic token structure; rename display names in `src/lib/themes.ts` and README/DESIGN tables if desired, but preserve theme IDs stored in `localStorage` or add migration. |
| Languages / i18n | `src/i18n/config.ts` (native/English names, status), `src/i18n/locales/{pl,es,uk}.ts`, `docs/I18N.md`. Source-string keys and `{placeholders}` must stay byte-identical; brand names in translations should be updated if you rebrand (or add a glossary/replacement pass). Keep the machine-translation-unverified disclosure until your locales are natively reviewed. |

Safety checklist after rebranding:

1. `npm run typecheck && npm test && npm run build` (and `npm run build:agency` on the Agency branch).
2. Run the app against a temp `QUERYFERN_DATA_DIR` (test setup, login, lists, settings, dark/light themes, narrow viewport, desktop bundle if touched).
3. Confirm no old repository URLs, old brand strings, secrets, or local data remain: `git grep -In "piotrowskiadam\|KeyScope"` and check `git status --ignored` for untracked `.env`/`.data` (do not add them).
4. Update `LICENSE` copyright only as legally appropriate (keep the original MIT notice) and add your own attribution.
5. Update `SECURITY.md` contact/reporting instructions for your fork if needed.

## Extension seams (where to customize)

Queryfern separates shared behavior from edition/runtime specifics:

- **Research and provider logic:** `server/services/*`, `server/normalize.ts`, `server/dataforseo.ts`, `server/cache.ts`, `shared/*`. Shared across editions. Add new DataForSEO endpoints here and expose via `server/app-core.ts` (Agency) / `server/index.ts` (Freelancer `main` — on `main` the routes are still inline, so mirror changes on both branches until you merge).
- **Storage:** `server/storage/types.ts` contracts (`ProjectStore`, `UsageStore`), JSON fallback in `server/store.ts`/`config.ts`, Agency SQLite in `server/agency/stores.ts`/`workspace.ts`/`db.ts`. Context facades (`server/context.ts`) let services stay storage-agnostic.
- **Editions:** `src/main.tsx` + `src/freelancer-main.tsx`/`src/agency-main.tsx` + `vite.config.ts` edition constant; server entries `server/index.ts` vs `server/agency/index.ts`. Add a new edition by creating a new entry pair and context/store wiring rather than sprinkling `if (edition === …)` through shared components.
- **UI design:** tokens in `src/index.css`, theme metadata in `src/lib/themes.ts`, pre-paint script in `index.html`, shared components/pages in `src/`. Use semantic Tailwind token classes so all themes keep working. Respect motion preferences.
- **Internationalization:** `src/i18n/` (`config.ts` locales/status, `translations.ts`, `I18nProvider.tsx`, `LocaleSelect.tsx`, `locales/{pl,es,uk}.ts` dictionaries keyed by exact English source strings), `src/lib/format.ts` locale-aware `Intl` helpers, and `docs/I18N.md`. Add/update translations when changing UI copy; keep `{placeholders}` intact.
- **Agency auth/workspace:** `server/agency/app.ts`, `users.ts`, `sessions.ts`, `crypto.ts`, `workspace.ts`, `audit.ts`, and UI in `src/agency/`. Keep workspace filters on every query and preserve temporary-password/last-admin/CSRF invariants.
- **Delivery:** desktop wrapper `desktop/main.cjs`, packager `desktop/package.mjs`, installer scripts, release scripts in `scripts/`, workflows in `.github/workflows/`. For Agency Docker (planned), follow `docs/AGENCY_PLAN.md` §7: multi-stage Dockerfile, Compose + Caddy bundle, `agency-v*` tags, GHCR multi-arch image, healthcheck, persistent volume, backup/restore, CLI password reset.

## Recipes

### Add a DataForSEO endpoint / report

1. Service function in `server/services/` using `dfsPostTask`/`dfsGet` (never raw `fetch` to DataForSEO: you would bypass budget checks and usage recording).
2. Normalize provider payloads in `server/normalize.ts` with null tolerance and unit tests.
3. Wrap in `withCache(namespace, parts, ttlMs, refresh, loader)`; return `cached`, `cachedAt`, `cost`.
4. Add shared types in `shared/types.ts`, route in `server/app-core.ts` and (if not yet merged) `server/index.ts`, client method in `src/lib/api.ts`, UI + hooks.
5. Add tests (fixtures for parsing, mocked service for orchestration), document in `docs/API.md`, `README.md` feature map, `ARCHITECTURE.md` if non-trivial.

### Add a field to lists/projects, or a new persisted entity

1. Extend types in `shared/types.ts` and contracts in `server/storage/types.ts` (agency branch).
2. Implement Freelancer JSON persistence (`server/store.ts`) and Agency SQLite persistence (`server/agency/stores.ts` + new migration in `server/agency/db.ts`). Keep validation identical in both (shared helpers in `server/store.ts`/`domains.ts` help).
3. Update routes in `server/app-core.ts`, API client, UI, and tests. Consider cache keys, export/CSV, reset/clear behavior, and Freelancer → Agency import.
4. Update `docs/API.md` and `ARCHITECTURE.md` persistence notes.

### Add a theme

1. Add token block in `src/index.css` for all semantic variables.
2. Add metadata/swatches in `src/lib/themes.ts`; add ID to pre-paint light/dark arrays in `index.html`.
3. Test every surface: charts, `KdGauge`, tables, modals/drawers, toasts, skeletons, sidebar, auth pages (Agency), native selects/checkboxes, scrollbars, both modes.
4. Add screenshot under `docs/themes/` and update theme docs/README table.

### Change branding or layout of the landing/auth pages

- Shared landing: `src/pages/LandingPage.tsx`, `src/components/SearchBar.tsx`, `src/components/Logo.tsx`, tokens in `src/index.css`.
- Agency auth frame/pages: `src/agency/AuthPages.tsx`, `src/agency/AuthProvider.tsx`, `src/agency/AgencyAppShell.tsx`, `src/agency/AgencySettingsPage.tsx`.
- Keep forms accessible (`label`/`htmlFor`, focus rings, button names, error regions), theme-token based, and avoid hardcoded palette colors.

### Customize desktop packaging

- `desktop/main.cjs` resolves paths, picks a free loopback port, sets env vars, requires `desktop/server.cjs`, and opens the BrowserWindow. Update `APP_NAME`, `setAppUserModelId`, data/env fallbacks, About dialog, and menu labels for a rebrand.
- `desktop/package.mjs` whitelists runtime files (`dist/`, `desktop/main.cjs`, `desktop/server.cjs`, icons) and excludes `.env`, `.data`, docs, sources. Keep that whitelist strict when adding runtime files.
- If you add native dependencies, make sure `esbuild` bundling (`npm run desktop:server`) and packaging include them; currently all runtime deps are JS/native-free.
- Local Linux installer `desktop/install-local.sh` points `QUERYFERN_DATA_DIR`/`QUERYFERN_ENV_FILE` at the project directory so desktop and web share `.data`/`.env`; adjust paths for your fork if needed.

## Gotchas and non-negotiables

- **Don't bypass `server/dataforseo.ts`.** All paid DataForSEO calls must go through it for budget-cap enforcement and usage ledger attribution. Cache hits must cost `0`.
- **Never expose credentials.** The UI/API may show masked login and account balance only. In Agency, credentials are encrypted at rest and admin-only.
- **Don't use real `.data`/`.env` in tests or screenshots.** Use temp dirs, test keys, and mocked provider calls.
- **Don't hardcode colors.** Use semantic tokens so all themes work. Respect `prefers-reduced-motion` and the Reduce animation setting.
- **Keep keyword text wrapping intact** (no ellipsis on keywords), and keep table layout/clipboard/CSV behavior if you touch `KeywordTable`/`tableLayout.ts`/`clipboard.ts`.
- **Agency data isolation:** every Agency repository query must filter by `workspace_id`; cross-workspace access returns 404. Preserve context facades, CSRF header checks, temporary-password guards, last-admin protection, and audit logging.
- **Migrations are append-only.** Never edit an applied migration; add a new version.
- **If you rename env vars or localStorage keys,** provide backward-compatible reads or a migration; otherwise existing local data/preferences/users break.
- **If you rename the package or app**, update `package.json` scripts/docs/workflows and rebuild desktop packages (`npm run desktop:prepare` / `desktop:package`). If you touch shared/Freelancer UI, rebuild and reinstall the desktop app for local use.
- **Don't add telemetry or external CDN/font requests.** Queryfern is self-hosted and bundles fonts/icons.
- **Translations are keyed by English source strings.** Changing English UI copy means updating the matching keys in `src/i18n/locales/*.ts` (old translations fall back to English until updated). Keep placeholder names identical and run `npm test` (i18n placeholder consistency test). Non-English locale names/status live in `src/i18n/config.ts`.
- **Keep the docs honest.** If you add, rename, or defer a feature, update the relevant doc and remove stale statements instead of leaving contradictory context for future contributors/agents.
