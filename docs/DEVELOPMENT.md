# Queryfern developer guide

Practical workflows for running, testing, modifying, and packaging Queryfern. For the big picture read [`ARCHITECTURE.md`](../ARCHITECTURE.md); for rules and invariants read [`AGENTS.md`](../AGENTS.md).

## Prerequisites

- **Node.js 22+** and npm. The Agency edition additionally needs **Node.js 22.5+** for the built-in `node:sqlite` module (it prints an ExperimentalWarning).
- No database server, no Docker required for local development. A DataForSEO account is only needed for live requests, never for tests or builds.
- Optional for desktop work: Electron packaging runs through npm scripts and platform tools; Linux release packaging also needs `rpm`, `squashfs-tools`, `desktop-file-utils`, and `dpkg`/`fakeroot` as used by `scripts/package-linux.sh`.

## First-time local setup (Freelancer)

```bash
git clone https://github.com/piotrowskiadam/queryfern.git
cd queryfern
npm ci
cp .env.example .env     # optional: add DataForSEO credentials, or connect them later in Settings
npm run build
npm start                # http://localhost:8787
```

For hot reload:

```bash
npm run dev              # Express on :8787 + Vite on :5173 (proxies /api)
```

`npm run dev:server` and `npm run dev:web` run each half independently.

**Never point development or tests at your real `.data/` or `.env`.** Override `QUERYFERN_DATA_DIR` to a temp directory:

```bash
QUERYFERN_DATA_DIR=/tmp/queryfern-dev npm run dev
```

`DATA_DIR` defaults to `<cwd>/.data`; `ROOT_DIR` is `process.cwd()`.

### DataForSEO credentials

DataForSEO's REST API uses HTTP Basic auth built from your API **login** and **password**. A Base64 API key is `Base64(login:password)`. Queryfern accepts any of these:

| Method | Where to set it |
|---|---|
| Base64 API key | `DATAFORSEO_API_KEY` in `.env`, or **Settings → API key** |
| Raw `login:password` | `DATAFORSEO_API_KEY` in `.env`, or **Settings → API key** |
| Login and password separately | `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` in `.env`, or **Settings → Login + password** |

- Credentials saved in the UI are first tested against DataForSEO's account endpoint, then stored server-side in `.data/settings.json`, which is gitignored. A saved key overrides environment credentials until you disconnect it.
- Credentials never appear in API responses sent to the browser. The UI only shows a masked login such as `so•••••@example.com` and the account balance.
- **Never commit `.env` or `.data/`.** Both are listed in `.gitignore`.

## Environment variables

| Variable | Edition | Purpose |
|---|---|---|
| `DATAFORSEO_API_KEY` | Freelancer | Base64 `login:password` or raw `login:password`. Ignored if a saved `.data/settings.json` key exists. |
| `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` | Freelancer | Alternative env credential pair. |
| `PORT` | Both | Listen port (default `8787`). |
| `QUERYFERN_HOST` | Both | Bind host. Freelancer default all interfaces via `app.listen(port)`; Agency default `0.0.0.0`; desktop sets `127.0.0.1`. |
| `QUERYFERN_DATA_DIR` | Both | Data directory (default `./.data`). Contains cache, JSON stores, SQLite, favicons. |
| `QUERYFERN_ENV_FILE` | Both | Path to `.env` to load instead of cwd `.env` (desktop/local installer). |
| `QUERYFERN_STATIC_DIR` | Both | Built frontend directory served by the API (`dist` for Freelancer, `dist-agency` for Agency). |
| `QUERYFERN_MONTHLY_BUDGET_CAP` | Freelancer | Default monthly USD cap when no stored cap is set (`0` = no cap). |
| `QUERYFERN_CACHE_TTL_HOURS` | Freelancer | Default cache TTL hours when no stored value (default 168). |
| `QUERYFERN_APP_VERSION` | Both | Overrides version reported by `/api/status`; desktop sets it from Electron app version. |
| `QUERYFERN_DESKTOP_PORT` | Desktop | Starting port to probe for a free loopback port (default 8787, tries +40). |
| `QUERYFERN_ENCRYPTION_KEY` | Agency | **Required.** 32 random bytes base64 (`openssl rand -base64 32`) for AES-256-GCM workspace credentials. Server exits if missing/invalid. Losing it means re-entering DataForSEO credentials. |
| `QUERYFERN_SETUP_TOKEN` | Agency | Optional guard for first-run `POST /api/setup` (`X-Setup-Token` header or `setupToken` body). |
| `QUERYFERN_PUBLIC_URL` | Agency | Public URL for report links/cookie secure detection; `https://…` enables secure `__Host-` cookies. |
| `QUERYFERN_SESSION_DAYS` | Agency | Session lifetime in days (default 14, capped at 90). |
| `QUERYFERN_COOKIE_SECURE` | Agency | `1`/`true` forces Secure cookie name/flag. |
| `TRUST_PROXY` | Agency | `1`/`true` enables Express `trust proxy` (needed behind Caddy/Nginx for `req.secure`). |
| `QUERYFERN_EDITION` | Agency Docker (planned) | Documentation marker used in planned compose config; code edition is selected by server entry point. |

`.env` is loaded with `dotenv` once at import time in `server/config.ts` (quiet mode). Variables already set in the process (e.g. by the desktop launcher) are respected. Do not commit `.env` or `.data/`.

## Scripts

### Freelancer (`main`)

```bash
npm run dev              # server watch + Vite dev server
npm run build            # tsc --noEmit && vite build → dist/
npm start                # NODE_ENV=production tsx server/index.ts
npm run typecheck        # tsc --noEmit (src, server, shared, vite.config.ts)
npm run docs:check       # verify relative links in repository Markdown docs
npm test                 # vitest run
npm run desktop:prepare  # build frontend + esbuild server → desktop/server.cjs
npm run desktop:start    # prepare then run Electron from source
npm run desktop:package  # prepare + package Linux x64 → release/Queryfern-linux-x64
npm run desktop:package:win
npm run desktop:package:mac
npm run desktop:install  # package Linux + install shortcuts (~/.local/share/queryfern-app)
```

### Agency additions (`agency` branch)

```bash
npm run dev:agency       # tsx watch server/agency/index.ts + vite --mode agency (dist-agency dev)
npm run build:agency     # tsc --noEmit && vite build --mode agency → dist-agency/
npm run agency:start     # NODE_ENV=production tsx server/agency/index.ts (serves dist-agency)
npm run agency:reset-password -- <email>   # generate temporary password, revoke sessions, print once
npm run agency:build-server                # bundle server + CLI into dist-server/ for Docker/runtime
npm run agency:import -- <data-dir> [--credentials]   # import Freelancer lists/credentials
npm run agency:backup -- <output-dir>      # online SQLite backup (+ cache/favicons)
npm run agency:restore -- <backup.sqlite> --yes       # restore DB (stop server first)
```

Docker Compose deployment files live in `docker/` (`Dockerfile`, `docker-compose.yml`, `docker-compose.self-proxy.yml`, `Caddyfile`, `.env.example`, deployment README). Test the image locally with `docker build -f docker/Dockerfile -t queryfern-agency:local .`; build the release bundle with `bash scripts/agency-compose-bundle.sh <version>`.

Running Agency locally:

```bash
export QUERYFERN_ENCRYPTION_KEY="$(openssl rand -base64 32)"
export QUERYFERN_DATA_DIR=/tmp/queryfern-agency-dev
npm run build:agency
npm run agency:start
# open http://localhost:8787 → first-run setup wizard creates workspace + owner
```

For hot reload on Agency use `npm run dev:agency` (Vite on `:5173` proxies `/api` to `:8787`; the server serves `dist-agency` only in production runs/builds, dev uses Vite). Remember to provide `QUERYFERN_ENCRYPTION_KEY` and a temp data dir. To simulate production SPA serving use `QUERYFERN_STATIC_DIR="$PWD/dist-agency" npm run agency:start` or `agency:start` after `build:agency`.

Optional test setup token: `QUERYFERN_SETUP_TOKEN=secret npm start`.

Temporary-password reset CLI writes directly to the SQLite DB in `QUERYFERN_DATA_DIR` (opens/migrates it) and prints the generated password once. In Docker the planned equivalent is `docker compose exec app node server/cli.js reset-password <email>` (Docker not yet implemented).

## Repository map

```text
.
├── AGENTS.md, ARCHITECTURE.md, PRODUCT.md, DESIGN.md, GLOSSARY.md
├── README.md, CONTRIBUTING.md, SECURITY.md, LICENSE
├── docs/                      # API, USAGE, COSTS_AND_METRICS, DESKTOP, DEVELOPMENT, FORKING, I18N, AGENCY_PLAN, screenshots/themes
├── shared/                    # types.ts, metrics.ts (shared server + client)
├── server/
│   ├── index.ts               # Freelancer entry
│   ├── app-core.ts, context.ts, storage/types.ts   # (agency branch) shared routes + context seams
│   ├── config.ts, store.ts, cache.ts, dataforseo.ts, paths.ts, errors.ts, flags.ts
│   ├── locations.ts, domains.ts, favicons.ts, normalize.ts
│   ├── services/              # explorer.ts, positions.ts, projects.ts
│   ├── data/locations-fallback.json
│   ├── agency/                # (agency branch) SQLite, crypto, auth, workspace, stores, CLI, entry
│   └── __tests__/             # Vitest unit/integration tests
├── src/
│   ├── main.tsx               # edition dispatcher (agency branch); Freelancer direct entry on main
│   ├── freelancer-main.tsx, agency-main.tsx   # (agency branch) edition entries
│   ├── App.tsx, pages/, components/, lib/
│   ├── agency/                # (agency branch) AuthProvider, AuthPages, AgencyAppShell/Settings/App
│   ├── index.css              # Tailwind + theme tokens
│   └── env.d.ts               # (agency branch) edition constant typing
├── desktop/                   # Electron main, packager, Linux installer, icons
├── scripts/                   # release artifact + platform packaging scripts
├── .github/workflows/         # ci.yml, release.yml
├── .data/ (ignored)           # local runtime state
└── dist/, dist-agency/ (ignored)
```

Branch layout: `main` is stable Freelancer; `agency` is the long-lived integration branch for Agency. Open Agency-targeted work against `agency`; Freelancer fixes land on `main` and are merged into `agency` as needed.

## Testing

```bash
npm run typecheck
npm run docs:check
npm test
npm run build          # Freelancer
npm run build:agency   # on agency branch
```

`npm run docs:check` validates relative Markdown links/images in tracked docs (fenced code blocks and external URLs are skipped). It is also part of CI.

- **Current counts:** **80 tests in 21 files** on `main` — 54 Freelancer unit/integration tests (including `local-reports.test.ts`), 4 i18n tests, and 22 Agency tests (`agency.test.ts` 8, `agency-reports.test.ts` 4, `agency-import-operations.test.ts` 3, `agency-scheduler.test.ts` 3, `agency-hardening.test.ts` 3, `agency-logo.test.ts` 1). All tests are offline (DataForSEO mocked or bypassed; no real credentials).
- Test files cover: normalization, monthly ordering, idea extraction, PAA/related searches, URL/domain helpers, CTR/ETV math (`shared/metrics.ts`), keyword filtering, bulk parsing, CSV summaries, credential normalization/masking, query flags, favicon validation/sniffing, tracked-domain matching, position extraction, refresh planning/orchestration, clipboard table builder, keyword table layout, motion preference helpers, Freelancer local report snapshots (create/list/read/delete, whitelist, cache-only vs live-refresh credential failure), and i18n locale/fallback/placeholder consistency. Agency tests cover setup/token, temporary-password flow, CSRF, admin reset/last-admin, lockout, workspace list CRUD, cross-workspace isolation, encrypted credentials/usage, report snapshots/whitelisting, public report password/unlock/views/revocation/expiry, report permissions, workspace isolation, Freelancer import (timestamps/domains/credentials/audit/idempotency), online SQLite backup, restore, invalid-backup validation, per-project scheduled refresh (UTC slots/due logic, API validation, credential skip, mocked full run with overviews/positions/SERP snapshots + isolation), security headers/HSTS/rate-limiter behavior, and workspace logo upload validation/access/report embedding.
- **Mocking rule:** tests must never call the live DataForSEO API. `server/__tests__/projects-refresh.test.ts` shows module mocking patterns for services/config/store.
- **Temp data:** tests that touch storage use temp directories or in-memory SQLite (`openAgencyDatabase(':memory:')`). Agency tests set `QUERYFERN_ENCRYPTION_KEY` to a test-only 32-byte base64 value. Never point tests at the developer's `.data/`.
- **Agency integration test pattern:** `createAgencyApp({ db })` with an in-memory DB, listen on an ephemeral port or use `fetch` against `app.listen(0)`, manage cookies/CSRF headers manually or via helper. Tests live in `server/__tests__/agency.test.ts`.
- **E2E (automated):** Playwright specs live in `e2e/` (`freelancer.spec.ts`, `agency.spec.ts`) and run in CI (`e2e` job) on every push/PR. Each spec starts its own `tsx` server on an ephemeral port with a temp `QUERYFERN_DATA_DIR`/`QUERYFERN_ENV_FILE`, no real credentials, and seeded fixture cache data; specs cover Freelancer local report creation + print/PDF view + PL/ES/UK switching, and Agency setup + logo upload + password-protected report/public view with logo + per-project schedule + temp-password editor restrictions. Run locally with `npx playwright install chromium` once, then `npm run e2e` (requires `npm run build` and `npm run build:agency` first). Do not leave test sessions or data in the repo `.data/`.
- **README screenshots:** `npm run screenshots` (Playwright against a temp Freelancer server with demo fixture data, English UI) regenerates `docs/hero.png`, `docs/screenshots/*.png` (including the 2×2 `multilingual.png` landing-screen grid) and `docs/themes/*.png`. Keep demo data fictional — never use real client keywords or cache files.

### Adding tests

- Pure helpers belong in `shared/` or `server/` and get focused Vitest unit tests.
- Provider parsing/normalisation changes need fixture tests for null/missing/malformed values.
- Refresh/positions changes need plan/orchestration tests with mocked services; check partial failures and `touchKeywordLists` behavior.
- Agency routes need integration tests through `createAgencyApp` for auth/RBAC/CSRF/workspace isolation.

## How to change things

### Add or change a DataForSEO-backed feature

1. Add a service function in `server/services/explorer.ts` (or a new service file) using `dfsPostTask` / `dfsGet` from `server/dataforseo.ts` — never call DataForSEO with raw `fetch` from a route.
2. Normalize provider payloads in `server/normalize.ts` (or a dedicated pure helper) with tests.
3. Cache with `withCache(namespace, canonicalParts, ttlMs, refresh, loader)`; include all parameters that change the result in `parts`. Return cache metadata (`cached`, `cachedAt`, `cost`).
4. Add shared types in `shared/types.ts`.
5. Register route in `server/app-core.ts` (`registerSharedRoutes`) so both editions get it; use `server/agency/app.ts` only for Agency-specific behavior. Validate/limit inputs server-side.
6. Add client method in `src/lib/api.ts`, hooks/UI in `src/`, and tests.
7. Document the endpoint in `docs/API.md`. Update the feature/cost mapping in `docs/COSTS_AND_METRICS.md` and `ARCHITECTURE.md` when pricing or cache behavior changes.

### Add/modify a persisted field on lists/projects

1. Update `KeywordList`/summaries/schemas in `shared/types.ts`.
2. Update `ProjectStore` in `server/storage/types.ts` (agency branch) and both implementations:
   - Freelancer JSON: `server/store.ts` (`readLists`, `writeLists`, create/update/summaries).
   - Agency SQLite: `server/agency/stores.ts` and a **new migration** in `server/agency/db.ts` (never edit migration 1).
3. Update `registerSharedRoutes` validation and `src/lib/api.ts` request bodies, then UI forms/table.
4. Update tests. Consider `.env`/import/export and docs.

### Change the Agency database schema

- Append a new `{ version: N, sql: '…' }` entry to `MIGRATIONS` in `server/agency/db.ts`. Migrations run on `openAgencyDatabase()` at startup inside transactions and are recorded in `schema_migrations`.
- Keep SQLite-compatible/POSIX-portable SQL, add indexes for workspace-scoped queries, and remember every query must filter by `workspace_id` (return 404 for cross-workspace access).
- Update `docs/AGENCY_PLAN.md` schema notes if design changes, and add integration tests.

### Add an Agency-only route

- Use `requireAuthContext()` to read `{ workspaceId, userId, role, ... }`.
- Put admin-only routes under `server/agency/app.ts` with `requireAdmin`.
- Write audit entries via `writeAudit()` for meaningful admin/auth/report actions (never include passwords/tokens).
- Remember the global middleware order: auth → CSRF → password-change guard. Routes registered before auth middleware are public.
- Update `docs/API.md` and tests.

### Change auth, sessions, or workspace credentials

- Hash/token utilities live in `server/agency/crypto.ts`; session lifecycle in `sessions.ts`; user/member rules in `users.ts`; workspace/credential persistence in `workspace.ts`; middleware/routes in `app.ts`.
- Preserve the temporary-password lifecycle: admin-created/reset passwords set `must_change_password=1`, revoke sessions on reset/disable/role change; admin never receives an existing password or hash; last active admin cannot be disabled/demoted/deleted; generated passwords returned once with `Cache-Control: no-store`.
- Never log or return raw credentials or tokens. Credentials are AES-256-GCM encrypted with `QUERYFERN_ENCRYPTION_KEY`; losing the key means re-entry, not silent corruption (decrypt errors are explicit).

### UI / design changes

- Use semantic tokens only (`bg-surface`, `text-ink`, `border-line`, `bg-contrast`, `text-lime`, etc.); never hardcode palette colors — all 10 themes must work. See `DESIGN.md` and `src/index.css`.
- Check light + dark, desktop + narrow widths, keyboard focus, and `prefers-reduced-motion`. Motion is optional; essential feedback must not depend on animation.
- Tables: keyword text wraps fully; keep resizable/reorderable column helpers (`src/lib/tableLayout.ts`) and `queryfern.keywordTable.v1` persistence intact. Test clipboard/CSV outputs if touched (`server/__tests__/clipboard.test.ts`, filters tests).
- Internationalize UI copy with `t('English source', vars?)` from `useI18n()` and add translations to `src/i18n/locales/{pl,es,uk}.ts` (EN is the source/default; PL/ES/UK are marked machine-translated-unverified). Use `src/lib/format.ts` for locale-aware numbers/dates/currency. See `docs/I18N.md`.
- Agency frontend entry lives in `src/agency/`; shared pages remain edition-agnostic. Pass capabilities via context/props rather than checking edition inside shared components where practical.
- After shared/Freelancer UI changes, rebuild and reinstall the local desktop app if you use it (`npm run desktop:prepare` or `npm run desktop:install`).

### Add a theme

1. Add `[data-theme="…"]` CSS token block in `src/index.css` for all semantic variables (copy an existing block as reference).
2. Add `ThemeDefinition` metadata + swatches in `src/lib/themes.ts`.
3. Add the ID to the pre-paint `light`/`dark` array in `index.html`.
4. Add a screenshot to `docs/themes/` and update the theme gallery in `DESIGN.md` if it is a shipped theme. Verify charts/gauges/skeletons/scrollbars/native controls in both modes.

### Packaging and releases

- **Freelancer desktop:** `npm run desktop:prepare` builds `dist/` and bundles `server/index.ts` to `desktop/server.cjs` with esbuild (CJS, packages external). `desktop/main.cjs` is the Electron main process; `desktop/package.mjs` packages with `@electron/packager` and whitelists runtime files only. `desktop/install-local.sh` installs for the current Linux user.
- **Release artifacts:** `scripts/build-release-artifacts.sh` creates `release-artifacts/`: web/server tarball, Linux desktop tarball, deb/rpm/AppImage, source zip. Platform scripts: `scripts/package-linux.sh`, `scripts/package-windows.ps1`, `scripts/package-macos.sh`.
- **CI:** `.github/workflows/ci.yml` runs `npm ci`, typecheck, tests, build on pushes/PRs.
- **Release workflow:** `.github/workflows/release.yml` runs on pushes of tags matching `v*`: Linux/Windows/macOS build jobs upload artifacts; `publish` creates the GitHub release (or uploads with `--clobber` if it already exists). macOS builds use `macos-15-intel`; runner queue stalls occasionally require cancel/re-run. Custom release notes survive if the release is created beforehand; otherwise notes are generated.
- **Agency delivery:** `docker/Dockerfile` builds a multi-stage image (bundle server + CLI with esbuild, Node 22 runtime, non-root `node`, `/var/lib/queryfern` volume, healthcheck, graceful SIGTERM); `docker/docker-compose.yml` runs app + Caddy HTTPS with `docker/docker-compose.self-proxy.yml` for own proxies. `.github/workflows/agency-release.yml` triggers on `agency-v*` tags, pushes multi-arch GHCR image (`ghcr.io/piotrowskiadam/queryfern-agency:<version>` + `:latest`) and publishes `queryfern-agency-<version>-compose.tar.gz` as a GitHub **pre-release** (so Freelancer `/releases/latest` stays on desktop `v*` builds). Backup/restore scripts and CLI import live in `scripts/`/`server/agency/`; see `docker/README.md` and `docs/AGENCY_PLAN.md` §7–§8.
- **Versioning:** single `package.json` version across editions for now. Bump version in `package.json`/`package-lock.json` when releasing; update `README.md` if it references the version.

## Debugging

| Symptom | Checks |
|---|---|
| `NO_CREDENTIALS` / 401 | Connect credentials in Settings or `.env` (Freelancer) / workspace settings (Agency); check masking in `/api/status`. |
| `BUDGET_CAP` | Raise/disable cap in Settings → Spending guardrails (Freelancer) or workspace settings (Agency), or wait for next UTC month. Cached data remains readable. |
| `DFS_FORBIDDEN` / 402 | DataForSEO balance/plan restrictions for Backlinks/Clickstream/SERP advanced. |
| Full SERP slow | First full SERP can take 1–2 min (DataForSEO resolves URLs and enriches); it is cached 12 h. The fast overview reuses it. |
| `BAD_LOCATION` | Location code not in loaded locations; use `/api/locations` codes. |
| Port in use | Set `PORT` in `.env`; for dev update Vite proxy target if changing `:8787`. Desktop probes next free port. |
| Agency server exits | Usually missing/invalid `QUERYFERN_ENCRYPTION_KEY`; generate `openssl rand -base64 32`. |
| Agency 403 `CSRF_FAILED` | Client didn't send `X-CSRF-Token` from `/api/auth/me`/login response on a mutation. |
| Agency 403 `PASSWORD_CHANGE_REQUIRED` | User still has temporary password; complete `/api/auth/change-password` first. |
| SQLite warning | `ExperimentalWarning: SQLite is an experimental feature` is expected on Node 22; harmless. |
| Stale data | Use the report refresh button (confirms paid cost) or clear cache (Settings; admin in Agency). |
| `npm run dev` web cannot reach API | Ensure API server on `:8787` is running; Vite proxy is configured in `vite.config.ts`. |

Logs: server warnings/errors go to stdout/stderr (`[queryfern]`, `[queryfern-agency]`). Docker logs are planned to be stdout/stderr. Never paste credentials into logs or issues.

## Documentation maintenance

When you change behavior, update the doc that owns it:

| Change | Update |
|---|---|
| New endpoint/params/errors | `docs/API.md` (+ `ARCHITECTURE.md` flows if non-trivial) |
| Module/entry/data flow/security boundary | `ARCHITECTURE.md` |
| Product scope/personas/workflow | `PRODUCT.md` |
| Tokens/themes/motion/UI conventions | `DESIGN.md` |
| Commands/env/testing/packaging | `docs/DEVELOPMENT.md` |
| User workflows: lists, caching, refresh, tracked domains | `docs/USAGE.md` |
| DataForSEO mapping, metrics, costs, cache TTLs | `docs/COSTS_AND_METRICS.md` |
| Desktop downloads, local build, wrapper behavior | `docs/DESKTOP.md` |
| Domain term | `GLOSSARY.md` |
| Interface languages/translations | `docs/I18N.md`, `src/i18n/` |
| Scheduled refresh (Agency, per project) | `server/agency/scheduler.ts`, `server/agency/db.ts` (migration 3), `server/agency/app.ts`, `src/agency/ProjectScheduleButton.tsx`, `docs/API.md`, `docker/README.md` |
| Fork/rebrand/customization guidance | `docs/FORKING.md` |
| Agent guardrails/routing | `AGENTS.md` |
| Agency design/rollout decisions | `docs/AGENCY_PLAN.md` (`agency` branch) |

Keep `AGENTS.md` concise and accurate — it is the single canonical agent guide; `CLAUDE.md` and `.github/copilot-instructions.md` only point to it. Do not put real client data, credentials, local `.data` contents, or secret env values in docs or tests.
