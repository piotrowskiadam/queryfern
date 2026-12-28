# Queryfern agent guide

This file is the entry point for coding agents and contributors working in this repository. Read it before editing code, then follow the linked documents for depth.

## Read order

1. **`AGENTS.md`** (this file) — guardrails, commands, invariants.
2. **`ARCHITECTURE.md`** — how the server, frontend, storage, cache, desktop shell, and editions fit together.
3. **`PRODUCT.md`** — users, editions, workflows, and what is intentionally out of scope.
4. **`DESIGN.md`** — visual system, tokens, themes, motion rules, and UI conventions.
5. **`docs/API.md`** and **`docs/DEVELOPMENT.md`** — endpoint reference and practical developer workflows.
6. **`docs/FORKING.md`** — fork/rebrand/extension guide (read this if you are customizing a fork).
7. **`GLOSSARY.md`** — domain vocabulary.
8. **`docs/I18N.md`** — interface languages, translation workflow, and machine-translation policy.
9. **`docs/AGENCY_PLAN.md`** *(on the `agency` branch only)* — Agency edition architecture, data model, roles, reports, and delivery plan.
10. **`docs/README.md`** — documentation index and ownership map.

`CLAUDE.md` and `.github/copilot-instructions.md` point here; this file is the single canonical agent guide. Keep it concise and update the owning doc when behavior changes.

## Repository layout and branches

- **`main`** — stable **Queryfern Freelancer** (local-first, single-user, JSON `.data/` store, Electron desktop + web bundles). Release tags `v*` build Freelancer packages.
- **`agency`** — long-lived integration branch for **Queryfern Agency** (self-hosted, multi-user admin/editor, SQLite, Docker deployment planned). Agency work lands here first; feature branches should target `agency`.
- Shared code lives in `src/`, `server/`, `shared/`, and `desktop/`. Avoid forking the repository per edition; use the edition seams described below.

## Commands

```bash
npm ci                  # install dependencies
npm run dev             # Freelancer: Express API :8787 + Vite :5173
npm run typecheck       # tsc --noEmit (covers src, server, shared)
npm run docs:check      # verify relative links in Markdown docs
npm test                # Vitest (unit + API integration tests)
npm run e2e             # Playwright browser E2E (needs build + build:agency; CI runs it)
npm run build           # Freelancer frontend → dist/
npm start               # serve Freelancer production build on PORT (default 8787)

# Agency (available on the `agency` branch)
npm run build:agency    # Agency frontend → dist-agency/
npm run dev:agency      # Agency API :8787 + Vite --mode agency :5173
npm run agency:start    # run Agency server + dist-agency
npm run agency:build-server                # bundle Agency server + CLI into dist-server/ (Docker runtime)
npm run agency:reset-password -- <email>   # emergency temporary password + session revocation
npm run agency:import -- <freelancer-data-dir> [--credentials]   # import Freelancer lists into first workspace
npm run agency:backup -- <output-dir>      # online SQLite backup + cache/favicons
npm run agency:restore -- <backup.sqlite> --yes                  # destructive restore (server stopped)
```

Required for Agency commands:

```bash
export QUERYFERN_ENCRYPTION_KEY="$(openssl rand -base64 32)"   # required to encrypt workspace DataForSEO credentials
export QUERYFERN_SETUP_TOKEN="..."                             # optional guard for first-run /setup
export QUERYFERN_PUBLIC_URL="https://seo.example.com"          # production cookie security / future report links
```

Desktop/packaging commands are documented in `README.md` and `docs/DEVELOPMENT.md`. Release packaging scripts live in `scripts/`; GitHub Actions workflows live in `.github/workflows/`.

## Non-negotiable invariants

- **Never commit secrets or user data.** `.env`, `.env.*` (other than `.env.example`), `.data/`, `dist/`, `dist-agency/`, `dist-server/`, `release/`, `release-artifacts/`, and `desktop/server.cjs` are ignored. Never copy real DataForSEO keys, real client keyword lists, or cache files into tests, docs, screenshots, or commit history.
- **Do not touch the user's live `.data/` or `.env` during development/tests.** Use a temporary copy and override `QUERYFERN_DATA_DIR` / `QUERYFERN_ENV_FILE` (and for Agency set a test database path or `:memory:`).
- **All external API spend is explicit and attributed.** Every live DataForSEO request goes through `server/dataforseo.ts` so costs are recorded in the usage ledger (`server/store.ts` facade → JSON or Agency SQL) and monthly budget caps apply. Cached responses must return `cost: 0`.
- **Credentials stay server-side.** DataForSEO credentials are never returned to the browser (only masked login + balance). In Agency they are encrypted at rest with AES-256-GCM (`QUERYFERN_ENCRYPTION_KEY`) and only admins can manage them.
- **No client accounts in Agency.** Admin/editor are the only workspace roles; clients do not log in. The planned sharing mechanism (not yet implemented) is immutable read-only report links (`/r/<token>`). Never add a client login/role.
- **Agency data isolation (`agency` branch):** every Agency repository query must include `workspace_id`. Cross-workspace reads/writes return `404`. The request context (`server/context.ts`, AsyncLocalStorage) carries `workspaceId`, `userId`, `role`, `csrfToken`, workspace credentials/settings, and workspace-scoped stores.
- **Do not bypass context facades (`agency` branch)** in shared services. `server/store.ts` and `server/config.ts` dispatch to the active request context first and fall back to the Freelancer JSON/environment behavior only when no context exists.
- **Frontend edition seam (`agency` branch):** `src/main.tsx` loads `src/freelancer-main.tsx` or `src/agency-main.tsx` based on the build-time `__QUERYFERN_EDITION__` constant defined in `vite.config.ts`. Shared pages/components must not assume an edition; pass behaviour through context/props. On `main`, the frontend is the single Freelancer app.
- **UI tokens only:** style with semantic Tailwind tokens (`bg-surface`, `text-ink`, `text-muted`, `border-line`, `bg-contrast`, `text-lime`, etc.) and CSS variables in `src/index.css`. Never hardcode palette colors in components; every theme must work.
- **Motion is optional and respectful:** use the motion preference (`usePrefersReducedMotion` / `MotionProvider`, stored in `queryfern.reduceMotion.v1`, falling back to system `prefers-reduced-motion`). Never make essential feedback depend on animation; avoid slow entrances and decorative loops.
- **UI copy is internationalized; English is the source/default.** Supported locales are English (`en`, source), Polish (`pl`), Spanish (`es`), and Ukrainian (`uk`); the last three are marked `machine_translation_unverified` and must keep that disclosure until native review. Wrap user-facing strings with `t('English source', vars?)` from `useI18n()`, add matching entries to `src/i18n/locales/{pl,es,uk}.ts`, keep `{placeholders}` identical, and use locale-aware helpers from `src/lib/format.ts`. See `docs/I18N.md`. Keep copy in JSX extractable and avoid string-concatenation grammar.

## Where to change what

Rows marked *(agency)* refer to files that exist on the `agency` branch. On `main`, shared routes are inline in `server/index.ts` and storage is JSON-only.

| Task | Primary files |
|---|---|
| Add/modify shared API route | *(agency)* `server/app-core.ts` (`registerSharedRoutes`); on `main` `server/index.ts`; service in `server/services/` |
| Add/modify Agency-only route | *(agency)* `server/agency/app.ts` + repository/service in `server/agency/` |
| Change keyword overview/ideas/SERP logic | `server/services/explorer.ts`, `server/normalize.ts`, `shared/types.ts`, tests in `server/__tests__/` |
| Change refresh-all / project positions | `server/services/projects.ts`, `server/services/positions.ts`, `src/components/RefreshAllProjectsModal.tsx` |
| Change list/project storage | Freelancer: `server/store.ts`; Agency *(agency)*: `server/agency/stores.ts`; keep both conforming to `server/storage/types.ts` *(agency)* |
| Change cache/TTL behavior | `server/cache.ts`, `server/config.ts`, `server/agency/workspace.ts` *(agency)* |
| Change auth/session/password lifecycle | *(agency)* `server/agency/users.ts`, `sessions.ts`, `crypto.ts`, `app.ts` |
| Change DB schema | *(agency)* Add a new migration in `server/agency/db.ts` (never edit applied SQL) and update `docs/AGENCY_PLAN.md` if the design changes |
| Change keyword table/columns/rows | `src/components/KeywordTable.tsx`, `src/lib/tableLayout.ts` |
| Change themes/tokens | `src/index.css`, `src/lib/themes.ts`, `src/components/AppearancePanel.tsx` (tests/review in `docs/themes/`) |
| Change charts/metrics | `src/components/VolumeChart.tsx`, `KdGauge.tsx`, `Sparkline.tsx`, `src/components/AnimatedNumber.tsx` |
| Change Agency auth/settings UI | *(agency)* `src/agency/` (`AuthProvider.tsx`, `AuthPages.tsx`, `AgencyAppShell.tsx`, `AgencySettingsPage.tsx`, `AgencyApp.tsx`) |
| Desktop packaging | `desktop/main.cjs`, `desktop/package.mjs`, `desktop/install-local.sh`, `scripts/package-*.sh`, `scripts/build-release-artifacts.sh` |
| Release automation | Freelancer `.github/workflows/release.yml` (`v*`), Agency `.github/workflows/agency-release.yml` (`agency-v*`: GHCR multi-arch + compose bundle pre-release), `.github/workflows/ci.yml`, `package.json` |
| Agency Docker/Compose deployment | `docker/Dockerfile`, `docker/docker-compose.yml`, `docker/docker-compose.self-proxy.yml`, `docker/Caddyfile`, `docker/.env.example`, `docker/README.md`, `scripts/agency-compose-bundle.sh`, `scripts/agency-backup.sh`, `scripts/agency-restore.sh`, `scripts/build-agency-server.mjs` |
| Agency CLI/import/backup | `server/agency/cli.ts`, `server/agency/import.ts`, `server/agency/operations.ts` |
| Agency branding logo | `server/agency/db.ts` (migration 4), `server/agency/workspace.ts`, `server/agency/app.ts` (`/api/workspace/logo*`), `server/agency/reports.ts`, `src/agency/AgencySettingsPage.tsx`, `src/components/Sidebar.tsx`, `src/components/ReportDocument.tsx`, `server/__tests__/agency-logo.test.ts` |
| Freelancer local reports | `server/services/report-snapshot.ts`, `server/local-reports.ts`, `server/index.ts`, `src/components/ReportDocument.tsx`, `src/components/PublishLocalReportButton.tsx`, `src/pages/ReportsPage.tsx`, `src/pages/LocalReportPage.tsx`, `server/__tests__/local-reports.test.ts` |
| Agency scheduled refresh (per project) | `server/agency/scheduler.ts`, `server/agency/db.ts` (migration 3 `project_refresh_schedules`), `server/agency/app.ts` (`/api/lists/:id/schedule*`), `server/agency/index.ts`, `src/agency/ProjectScheduleButton.tsx`, `src/agency/AgencyListDetailPage.tsx`, `server/__tests__/agency-scheduler.test.ts` |
| Change/add UI copy or language support | `src/i18n/` (`config.ts`, `translations.ts`, `I18nProvider.tsx`, `LocaleSelect.tsx`, `locales/*.ts`), `src/lib/format.ts`, `docs/I18N.md` |
| Forking/rebranding | `docs/FORKING.md` |

## Testing expectations

- Run `npm run typecheck`, `npm test`, `npm run build` after changes; after Agency changes also `npm run build:agency` (and `npm run typecheck` covers server).
- Server tests live in `server/__tests__/`. Agency integration tests use an in-memory SQLite DB and real HTTP requests through `createAgencyApp` (password/session/CSRF/workspace isolation/credentials/usage paths). Keep provider calls mocked/offline.
- Test counts at time of writing: 80 tests across 21 files on `main` (54 Freelancer + 4 i18n + 22 Agency integration/CLI/scheduler/hardening/logo tests). The Freelancer suite must stay green; the Playwright E2E suite in `e2e/` also runs in CI.
- For UI changes, verify light and dark themes at desktop + narrow viewports, keyboard focus, `prefers-reduced-motion`, and the Reduce animation toggle. Automated Playwright E2E lives in `e2e/` (run `npm run e2e` after building both editions); specs use temp data dirs with fixture cache data and no real credentials. Do not leave test sessions/files in the user's `.data/`.
- For Agency UI smoke tests: build with `npm run build:agency`, run `server/agency/index.ts` with a temp `QUERYFERN_DATA_DIR` + test `QUERYFERN_ENCRYPTION_KEY`, first-run `/setup`, admin creates editor → temp password → forced change → editor restrictions.

## Style and engineering conventions

- TypeScript strict; ESM (`"type": "module"`) with `tsx` in dev/start; Express 5; React 19 + React Router 7 + TanStack Query 5; Tailwind CSS 4.
- Prefer small pure helpers in `shared/` or `server/` and add tests for parsing/filtering/normalisation/cost math.
- API errors use `AppError(status, message, code, { details, needsCredentials })`; clients read `error/code/details/needsCredentials`. Keep error messages actionable and in English.
- Migrations are append-only. Never mutate `.data/agency.sqlite` schema in code that already shipped without a new migration.
- Keep `README.md` user-facing; put deep architecture/agent details in the docs listed above, and update the owning doc when behavior changes (see `docs/README.md` "Keeping docs in sync").
