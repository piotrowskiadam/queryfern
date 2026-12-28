# Queryfern architecture

This document explains how Queryfern is put together: processes, modules, data flows, persistence, security boundaries, and delivery pipelines. It describes both editions and calls out which code lives only on the `agency` branch.

Related docs:

- [`AGENTS.md`](AGENTS.md) — rules and entry point for coding agents.
- [`PRODUCT.md`](PRODUCT.md) — users, workflows, and scope.
- [`DESIGN.md`](DESIGN.md) — visual system, themes, and motion.
- [`docs/API.md`](docs/API.md) — HTTP endpoint reference.
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — local workflows, testing, and releases.
- [`GLOSSARY.md`](GLOSSARY.md) — domain vocabulary.
- [`docs/AGENCY_PLAN.md`](https://github.com/piotrowskiadam/queryfern/blob/agency/docs/AGENCY_PLAN.md) — Agency design and rollout plan (available on the `agency` branch).

## System at a glance

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ Browser (web app)  or  Electron window (desktop, Freelancer)             │
│                                                                          │
│  React 19 + React Router 7 + TanStack Query 5 + Tailwind CSS 4          │
│  src/  ──►  src/lib/api.ts  ──►  fetch('/api/…')                         │
└───────────────────────────────────┬──────────────────────────────────────┘
                                    │ HTTP/JSON (same origin)
┌───────────────────────────────────▼──────────────────────────────────────┐
│ Node.js 22+ process (tsx in dev/prod source runs; esbuild bundle on      │
│ release/desktop)                                                         │
│                                                                          │
│  Freelancer (`main`)                Agency (`agency` branch, self-hosted Docker)  │
│  server/index.ts                    server/agency/index.ts               │
│    └─ Express app                     └─ createAgencyApp()               │
│       ├─ routes inline                  ├─ auth/session/CSRF/RBAC        │
│       └─ services/explorer.ts            ├─ workspace/member/usage APIs   │
│          services/projects.ts            └─ shared routes from app-core  │
│          services/positions.ts                  │                        │
│          ├─ config.ts / store.ts (JSON)         ├─ context.ts           │
│          ├─ dataforseo.ts ◄── all paid calls    ├─ store.ts/config.ts    │
│          ├─ cache.ts (files)                    │   (context facades)   │
│          └─ locations.ts, favicons.ts           └─ agency/stores.ts SQLite│
│                                                                          │
│  Shared domain code: shared/types.ts, shared/metrics.ts,                 │
│  server/normalize.ts, server/domains.ts, server/flags.ts, server/errors.ts│
└───────────────┬───────────────────────────────┬──────────────────────────┘
                │                               │
                ▼                               ▼
      DataForSEO API v3                 Local persistence
      (HTTPS, Basic auth,               Freelancer: .data/*.json + cache/
       paid live requests)              Agency: agency.sqlite (WAL) + cache/
                                        + favicons/ on the data volume
```

Queryfern has **no database in Freelancer** and **no external server between the app and DataForSEO** other than the user's own Queryfern process. The only outbound network calls are:

1. **DataForSEO API** — keyword/SERP/account data using the configured credentials.
2. **Favicon providers** (`google.com/s2/favicons`, `icons.duckduckgo.com`) — only when a favicon for a domain is not cached locally; favicons are cached for 30 days under `.data/favicons/`.
3. **Google redirect resolution** in the fast SERP preview — at most the first three results of a fast SERP snapshot, short timeout, cached under the `goto` cache namespace for 30 days. The full SERP report lets DataForSEO resolve URLs instead.
4. **External `<a>` links** opened by the user in their browser; the Electron shell hands them to the system browser.

There is no telemetry, analytics, remote logging, or cloud sync.

## Editions and branch topology

| | Freelancer | Agency |
|---|---|---|
| Branch | `main` | `main` (same repository; originally developed on `agency`) |
| Server entry | `server/index.ts` | `server/agency/index.ts` (`createAgencyApp`) |
| Frontend entry | `src/main.tsx` → `src/freelancer-main.tsx` → `src/App.tsx` | `src/main.tsx` → `src/agency-main.tsx` → `src/agency/AgencyApp.tsx` |
| Build output | `dist/` (`npm run build`) | `dist-agency/` (`npm run build:agency`) |
| Storage | JSON files + file cache in `.data/` | SQLite (`agency.sqlite`) + shared file cache/favicons in data dir |
| Accounts | None | `admin` / `editor`, session cookies, CSRF, lockout |
| Credentials | `.env` or `.data/settings.json` (plaintext local file) | Encrypted per-workspace row (AES-256-GCM, `QUERYFERN_ENCRYPTION_KEY`) |
| Client access | None | Immutable read-only report links `/r/<token>` (no client accounts) |
| Packaging | Linux/Windows/macOS Electron, web/server archive, source zip | Multi-arch GHCR Docker image + Compose/Caddy bundle (`agency-v*` pre-releases) |

The editions deliberately **do not fork the repository**. Agency builds on the shared research UI, shared services, `shared/` helpers, cache, and DataForSEO client. Edition-specific behavior is selected at build time and via server entry points/context, not through scattered runtime checks.

> Both editions live together on `main` (the `agency` development branch was fully merged). Freelancer builds/desktop packages still use `server/index.ts` + `dist/`; Agency builds/Docker use `server/agency/index.ts` + `dist-agency/` + `dist-server/`. Neither edition forks the repository, and the local desktop build does not load database/auth modules.

### Freelancer server entry

`server/index.ts` creates an Express app, registers all routes directly, handles errors, serves `dist/` when `index.html` exists, and listens on `PORT` (default `8787`) / optional `QUERYFERN_HOST`. `ensureDataDirs()` runs at startup. `app` is exported; importing the module starts listening.

### Agency server entry and shared route factory

The Agency branch refactors the server into reusable seams:

- **`server/app-core.ts`** — `createBaseApp()` (Express + JSON body limit 2 MB), `registerSharedRoutes(app, options)` with the research, lists, refresh, locations, favicon, and status routes; `registerErrorHandlers()`; `registerStatic()`; `buildStatus()` / `resolveAppVersion()`. Options let Agency disable local single-user admin routes:
  - `localAdminRoutes: false` — no `/api/settings/credentials`, `/api/settings/preferences`.
  - `accountRoute: false` — Agency mounts its own admin-only `/api/account`.
  - `cacheClearRoute: false` — Agency mounts its own admin-only `/api/cache/clear`.
- **`server/context.ts`** — `AsyncLocalStorage<RequestContext>` with `runWithContext()`, `getRequestContext()`, and `RequestContext`: edition, workspace/user/session IDs, role, CSRF token, `mustChangePassword`, effective credentials, settings, and workspace-scoped `ProjectStore` / `UsageStore`.
- **`server/storage/types.ts`** — `ProjectStore` and `UsageStore` contracts implemented by both the JSON fallback and Agency SQLite stores.
- **`server/store.ts` / `server/config.ts`** — context-aware facades. When a request context exists they read/write the scoped stores, credentials, and settings; otherwise they fall back to the original Freelancer JSON/environment behavior. Services (`explorer.ts`, `positions.ts`, `projects.ts`) call these facades, so the same service code works for both editions.
- **`server/agency/app.ts`** — `createAgencyApp({ db, staticDir?, trustProxy? })` composes the Agency app. `server/agency/index.ts` validates `QUERYFERN_ENCRYPTION_KEY`, opens/migrates SQLite, creates the app, and listens (default host `0.0.0.0`, port `8787`).

Agency request pipeline for `/api/*`:

```text
request
  ├─ security headers (nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy)
  ├─ HTTP logging by the platform/proxy if any (app itself logs only errors)
  ├─ unauthenticated routes: GET /api/health, GET /api/auth/setup-status,
  │  POST /api/setup, POST /api/auth/login
  └─ for everything else under /api:
       buildAuthMiddleware   verify cookie token (SHA-256 lookup), expiry,
                             disabled user, membership; load workspace
                             credentials/settings; build scoped stores;
                             AsyncLocalStorage.runWithContext(next)
       csrfProtection        non-GET/HEAD/OPTIONS require X-CSRF-Token
                             matching the session's token
       passwordChangeGuard   if must_change_password, only /api/auth/me,
                             logout, logout-all, change-password are allowed
       requireAdmin          per-route guard for workspace/member/credential routes
       shared routes         /api/status, locations, favicon, overview, ideas, serp,
                             global-volume, traffic-potential, lists, positions,
                             projects/refresh, tracking/domains
       error handlers        404 for unknown /api, AppError → JSON, unknown → 500
       static SPA fallback   GET non-/api → index.html from dist-agency
```

Mounting shared routes after the auth middleware means all shared research/list routes are authenticated and workspace-scoped in Agency. `GET /api/status`, favicon, locations, etc. are protected in Agency as a result (only health, setup-status, setup, login are public before auth middleware).

## Backend modules

| File | Responsibility |
|---|---|
| `server/index.ts` | Freelancer entry: Express setup, routes, error handling, static serving, listen. |
| `server/app-core.ts` *(agency)* | Shared Express app factory, route registration, status, error handlers, static serving. |
| `server/context.ts` *(agency)* | `AsyncLocalStorage` request context. |
| `server/storage/types.ts` *(agency)* | `ProjectStore` / `UsageStore` interfaces. |
| `server/config.ts` | Env loading (`QUERYFERN_ENV_FILE`/`.env`), credential normalization/masking/sources, settings (`budgetCap`, `cacheTtlHours`), auth status. Context-aware on Agency. |
| `server/store.ts` | JSON file helpers, keyword list CRUD, usage ledger (`usage.json`), context-aware facades on Agency. |
| `server/paths.ts` | `ROOT_DIR = process.cwd()`, `DATA_DIR` (`QUERYFERN_DATA_DIR` or `./.data`), `CACHE_DIR`; `ensureDataDirs()`. |
| `server/errors.ts` | `AppError(status, message, code, { details?, needsCredentials? })`, `errorMessage()`. |
| `server/flags.ts` | `parseFlag()` for query values `1/true/yes/on`. |
| `server/dataforseo.ts` | Single DataForSEO client (`dfsGet`, `dfsPostTask`, `testCredential`, `getAccountInfo`); Basic auth, 285 s timeout, budget-cap check, usage recording, error mapping, 60 s account cache. |
| `server/cache.ts` | File cache keyed by namespace + SHA-1 hash of canonical parts; TTL checks; refresh bypass; stats/clear. |
| `server/locations.ts` | Labs locations/languages loader with 7-day cache and bundled 94-country fallback; `requireLocation` (default 2840 US) and `requireLanguage` (falls back to English/first). |
| `server/domains.ts` | `normalizeTargetDomain()` and `hostMatchesDomain()` (exact or subdomain, never lookalike). |
| `server/favicons.ts` | Hostname validation, provider fetch, magic-byte sniffing, 30-day disk cache, in-flight dedupe. |
| `server/normalize.ts` | Pure DataForSEO payload normalizers (keyword rows, monthly history, idea extraction, PAA/related searches, URL helpers, keyword input parsing). |
| `server/services/explorer.ts` | Overview, bulk overview, ideas (matching/related/suggestions), global volume, traffic potential, SERP fast/full. |
| `server/services/positions.ts` | SERP Competitors call + position extraction for a list's tracked domain. |
| `server/services/projects.ts` | Refresh-all/selected scope + cost estimate, batched orchestration, per-list results, partial failure reporting. |
| `server/services/report-snapshot.ts` | Pure, whitelisted report snapshot builder/validators shared by Freelancer local reports and Agency reports. |
| `server/local-reports.ts` | Freelancer local report storage (`reports.json`) and `/api/reports*` routes (create cached/live snapshot, list, get, delete). |
| `server/data/locations-fallback.json` | Bundled locations/languages fallback. |
| `shared/types.ts` | Domain/API types shared by server and client. |
| `shared/metrics.ts` | CTR curve and ETV estimate math. |
| `server/agency/db.ts` *(agency)* | `node:sqlite` open, PRAGMAs (foreign keys, busy timeout, WAL for files), append-only migrations, transaction helper. |
| `server/agency/crypto.ts` *(agency)* | scrypt password hash/verify, AES-256-GCM encrypt/decrypt, random/session/CSRF tokens, SHA-256 helper, timing-safe compare, temporary password generation, encryption-key validation. |
| `server/agency/users.ts` *(agency)* | Email/name/password validation, workspace+owner setup, authentication + lockout, member create/reset/update/delete, own password change, last-admin protection. |
| `server/agency/sessions.ts` *(agency)* | Opaque session token creation/lookup/expiry, cookie naming (`__Host-qf_session` secure / `qf_session` non-secure), session deletion. |
| `server/agency/workspace.ts` *(agency)* | Workspace settings CRUD, encrypted credential save/read/clear, masked login status. |
| `server/agency/stores.ts` *(agency)* | SQLite `ProjectStore` and `UsageStore` scoped by workspace ID. |
| `server/agency/scheduler.ts` *(agency)* | Per-project in-process scheduled refresh: UTC slot calculation, due checks, background runs in a synthetic workspace request context (that project's overviews + positions via `refreshAllProjects` + optional fast SERP previews), budget/credential guards, last-run summary + audit, stale-run recovery on startup. |
| `server/agency/audit.ts` *(agency)* | Best-effort audit log writes (never fails the primary action). |
| `server/agency/app.ts` *(agency)* | Auth/session/CSRF/RBAC middleware, setup/login/logout/me/change-password, workspace/member/usage/credentials admin routes, mounts shared routes + static. |
| `server/agency/index.ts` *(agency)* | Agency process entry; fails fast without a valid `QUERYFERN_ENCRYPTION_KEY`. |
| `server/agency/cli.ts` *(agency)* | `reset-password <email>` emergency CLI: temp password, `must_change_password=1`, revoke sessions, audit entry. |

## Core data flows

### Market context

Every research call resolves `(location, language)` via `requireLocation` / `requireLanguage`. Missing location defaults to **US (2840)**; languages are loaded from DataForSEO Labs (free, 7-day cache) or the bundled fallback, sorted with popular countries first. Unknown location codes return `BAD_LOCATION`. A language not available for the country falls back to `en` or the country's first language.

### Keyword overview and bulk overview

- `getOverview(keyword, location, language, refresh)` normalizes keyword (lowercase, trimmed, ≤80 chars), checks cache `overview` with key `[keyword, location, language]` and TTL = configured cache hours (default 168 h), or calls `keyword_overview/live` with `include_serp_info: true`. If no item matches, returns `KEYWORD_NOT_FOUND`. Response includes `row`, `location`, `language`, `cached`, `cachedAt`, `cost`.
- `getBulkOverview({ keywords, location, language, refresh })` accepts up to 100 valid unique keywords. Cached keywords are returned free; uncached (or all, when refreshing) go in **one** DataForSEO task. Results are split into rows/missing; missing keywords are reported and fetched keywords are individually cached. Response includes counts and total live cost.

### Keyword ideas

`getIdeas({ type, keyword, location, language, match, depth, limit, refresh })` supports three types with distinct endpoints and cache namespaces:

| Type | Endpoint(s) | Options |
|---|---|---|
| `matching` | `dataforseo_labs/google/keyword_suggestions/live` | `match=terms` (default) or `phrase` (`exact_match`), `limit` 20–500 (default 300) |
| `related` | `dataforseo_labs/google/related_keywords/live` | `depth` 1–3 (default 2), `limit` 20–300 (default 150) |
| `suggestions` | `keywords_data/google_ads/keywords_for_keywords/live` + `dataforseo_labs/google/bulk_keyword_difficulty/live` + `dataforseo_labs/google/search_intent/live` | top 100 by volume (limit 20–200), enriched in parallel; enrichment failures are tolerated |

Rows are normalized to `KeywordRow`, sorted by volume descending, deduped. The response includes `sourceLabel`, `params`, `totalAvailable`, `itemsCount`, cache metadata, and combined actual cost.

### SERP overview: fast vs full

`getSerp(keyword, location, language, refresh, full)`:

- **Fast preview (`full` false, default)** uses cache namespace `serp-fast` (TTL min(cache TTL, 2 h), `depth: 10`, desktop/windows, `resolve_poisoned_results: true`). It can reuse a cached `serp-full` result for free. Google `/goto` redirects are resolved with a short 2.5 s request for at most the first three results and cached 30 days under `goto`; unresolved results keep the redirect labelled hidden. Link metrics are not fetched.
- **Full report (`full` true)** uses `serp-full` (TTL min(cache TTL, 12 h)) with `resolve_goto_urls: true`, then enriches resolved domains/URLs via `backlinks/bulk_ranks/live` and `backlinks/bulk_backlinks/live` (failures tolerated; SERP still returned). This is the slow path the UI warns about (often 1–2 minutes).

Both return top-10 organic rows with position/title/url/domain/description, optional rank/backlinks fields, `itemTypes`, `seResultsCount`, `peopleAlsoAsk`, `relatedSearches`, `topUrl`, `fetchedAt`, `checkUrl`, location/language, cache metadata, and actual cost including enrichment.

### Global volume and traffic potential

- `getGlobalVolume(keyword, refresh)` calls Clickstream `global_search_volume/live` and caches under `global-volume` for **30 days** (not the configurable TTL). It normalizes country distribution to top 24 countries. `peekGlobalVolume` only reads that cache and never triggers a paid request (`GET /api/global-volume?peek=1`).
- `getTrafficPotential({ targetUrl, location, language, refresh })` validates an http(s) URL, calls `dataforseo_labs/google/ranked_keywords/live` for the #1 page with top-10 rank filter, and returns `etv` + `keywordCount` from `metrics.organic`; cached under `traffic-potential`.

### Lists/projects, tracked domain positions, refresh

- Lists store `id`, `name`, `description`, `keywords` (max 100, case-insensitive duplicates skipped, each ≤120 chars), `targetDomain`, timestamps. List names are unique case-insensitively; max 80 chars. Summaries include a 4-keyword preview.
- **Freelancer** stores lists in `.data/lists.json`. **Agency** stores the same logical object in `projects` + `project_keywords`, scoped by `workspace_id`; `createAgencyProjectStore(db, workspaceId, userId)` enforces workspace filters and records `added_by`/`created_by`.
- `listTrackedDomainsForKeyword(keyword)` returns tracked domains from lists containing that keyword; used for SERP highlighting, plus optional `?target=` query hint.
- `getListPositions({ list, location, language, refresh })` requires a tracked domain and keywords; calls `dataforseo_labs/google/serp_competitors/live` with up to 200 keywords, `include_subdomains`, organic, limit 100, and `domain ilike %domain%` filter. `extractDomainPositions` strictly matches the target domain/subdomains, takes the best integer position per keyword, and keeps unmatched keywords as `position: null`. Cache namespace `list-positions` with key `[listId, domain, location, language, lowercased keywords]`; TTL = configured cache hours. Returns `items`, counts, location/language, cache metadata, cost, source label.
  - Note: the cache key includes `list.id` but not `workspaceId`; list IDs are random (`lst_…`), the cache is shared on the instance volume, and the MVP supports one workspace per installation. Cross-workspace access is prevented at the database layer before positions are computed.
- **Refresh all / selected projects** (`server/services/projects.ts`):
  - `computeProjectsRefreshPlan(lists)` is pure: counts active lists, unique keywords, batches of 100, one position check per active list with a tracked domain. Pricing constants (`PROJECT_REFRESH_PRICING`): overview `$0.012` per batch + `$0.00012` per keyword; positions `$0.012` + `$0.00012` × 1 assumed item (`$0.01212`) per tracked list. These are estimates, not billing guarantees.
  - `getProjectsRefreshEstimate(location, language, listIds?)` parses `listIds` from array or comma-separated string; missing/unknown selected IDs produce `NO_SELECTED_LISTS`.
  - `refreshAllProjects({ location, language, listIds? })` rejects with `NO_LISTS` / `NO_KEYWORDS`; refreshes unique keywords in batches of 100 with `refresh: true` via `getBulkOverview`; then checks each active tracked list with `getListPositions(..., refresh: true)`. Partial failures are collected in `failures`; lists are touched (`updatedAt`/DB updated_at) only when all overview batches succeeded. Returns totals, actual cost breakdown, per-list results, and failures.

### Account, credentials, usage, budget

- Credential sources for Freelancer: saved `.data/settings.json` `apiKey` wins over env `DATAFORSEO_API_KEY`, then env `DATAFORSEO_LOGIN` + `DATAFORSEO_PASSWORD`. Agency uses only the workspace's encrypted DB credential row. Credentials are normalized to Basic `login:password` base64; the browser only receives `{ configured, source, loginMasked }` and account info.
- `server/dataforseo.ts` checks the monthly budget cap before any non-free, non-custom-header live request: if `cap > 0 && monthSpent >= cap`, throws `402 BUDGET_CAP`. Free calls (`free: true` such as account check, locations) bypass the cap. After a response, actual response/task cost is recorded to the usage store when cost > 0. `testCredential` uses a custom header and does not record usage, allowing admins to verify credentials before saving.
- Freelancer usage lives in `.data/usage.json` (`entries` capped at 300, `monthly` map, `total`); `getUsageSummary` computes today/month/total/calls/recent. Agency stores every billable entry in SQLite `usage_entries` with `workspace_id` and `user_id`, and sums by workspace/UTC month. Account info is cached in memory for 60 s per credential header.
- Budget cap range `$0`–`$10,000` (`0` disables); cache TTL range 1–720 h (default 168).

### Agency authentication, users, and workspace

- **First-run setup**: only when `users` is empty (`GET /api/auth/setup-status`). `POST /api/setup` optionally checks `QUERYFERN_SETUP_TOKEN` (header `X-Setup-Token` or body `setupToken`), creates workspace + owner admin + membership + settings atomically, starts a session, sets cookie, writes `workspace.setup` audit. Returns `409 ALREADY_SETUP` afterwards.
- **Passwords**: scrypt (`N=16384, r=8, p=1`, 64-byte key, 16-byte salt, `scrypt$N$r$p$salt$hash`), minimum 12 / max 200 chars, timing-safe verify. Hashing is async. (The planning document originally mentioned Argon2id; the implementation uses built-in scrypt to avoid native dependencies.)
- **Login**: normalized email; disabled/unknown users still pay a dummy scrypt verification to reduce enumeration; 5 failed attempts lock the account for 15 minutes (`failed_login_count`, `locked_until`); successful login clears counters, updates `last_login_at`, writes `auth.login.success`; failures write `auth.login.failed`. Generic `INVALID_CREDENTIALS`.
- **Sessions**: 32-byte random token in HttpOnly SameSite=Lax cookie (`__Host-qf_session` when HTTPS/public URL/TLS detected, otherwise `qf_session`); only SHA-256 hash stored. Lifetime `QUERYFERN_SESSION_DAYS` (default 14, max 90). Each session has a random CSRF token returned by login/setup/me. Expired/disabled-user sessions fail.
- **CSRF**: all authenticated non-GET/HEAD/OPTIONS `/api` requests require `X-CSRF-Token` equal to the session's CSRF token. Login/setup are before the auth middleware; they rely on SameSite cookies/credentials and are not CSRF-token protected.
- **Temporary password lifecycle**: admin creates member with optional password (otherwise 16-char generated from unambiguous alphabet, mixed classes); response includes `temporaryPassword` once (`Cache-Control: no-store`) only when generated, and sets `must_change_password = 1`. On next login, `passwordChangeGuard` blocks everything except me/logout/logout-all/change-password. Changing own password requires current password, rejects reuse, clears `must_change_password`, revokes all other sessions. Admin reset generates/sets a new temp password, sets flag, clears lockout, revokes all target sessions, returns generated password once. The admin never sees existing passwords.
- **Member management**: roles `admin`/`editor`; disabled users cannot authenticate; role change or disable revokes target sessions; cannot disable/demote/delete the last active admin (`LAST_ADMIN`); cannot delete self (`CANNOT_DELETE_SELF`); deleting a user cascades memberships/sessions and nulls references. Member listing never returns hashes.
- **Workspace**: admin reads/updates name, agencyName, budgetCap, cacheTtlHours; status uses workspace settings/credentials/stores via request context. Admin can view usage/account, save (credential tested live first, encrypted AES-256-GCM with 12-byte IV, stored with key_version/login_masked) or clear credentials, clear shared cache. Editor only has shared research/list routes and own-password/logout endpoints; admin routes return `403 ADMIN_ONLY`.
- **Audit log**: best-effort entries in `audit_log` for setup, login success/failure, logout/logout-all, password change/reset, member create/update/delete, workspace updated, credentials updated/cleared, CLI reset, project create/update/delete, report publish/update/revoke/delete, and `workspace.imported` (CLI import; counts only). No passwords/tokens in metadata.
- **Data isolation**: Agency project/usage stores filter by `workspace_id`; list operations fetch by workspace+id and throw `404 LIST_NOT_FOUND`/similar for other workspaces. There is currently one workspace per installation (created at setup).
- **Scheduled refresh (Agency):** admins configure opt-in 1×/2× daily UTC runs **per project** (`project_refresh_schedules` table, migration 3). `startAgencyScheduler` ticks about once a minute in the Agency server process (single-node); each due project runs inside `runWithContext` with a synthetic admin context and null user attribution, refreshing only that project's keywords/positions through `refreshAllProjects({ ..., listIds: [projectId] })` and (when enabled) fast top-10 SERP previews through `getSerp(..., refresh=true, full=false)` sequentially. Credentials and monthly budget cap are checked; skipped/partial/failed/success summaries are stored per project and audit-logged (`project.schedule.refresh_completed`); interrupted `running` runs are marked failed on restart. No external cron/worker.

### Reports (shared snapshot builder; Agency links; Freelancer local)

Implemented in `server/services/report-snapshot.ts` (shared pure builder/whitelist + validators), `server/agency/reports.ts` + `server/agency/app.ts` (Agency tokenized links), `server/local-reports.ts` (Freelancer local snapshots/routes), and frontend components (`src/components/ReportDocument.tsx`, `src/components/PublishLocalReportButton.tsx`, `src/pages/ReportsPage.tsx`, `src/pages/LocalReportPage.tsx`, plus Agency `src/agency/PublishReportButton.tsx`, `AgencyReportsPage.tsx`, `PublicReportPage.tsx`).

- Each publish creates an immutable, versioned (`snapshotVersion: 1`) snapshot with a new random share token. Only the SHA-256 token hash and last-6-char hint are stored; the full `shareUrl` is returned once at publish time.
- Snapshot fields are explicitly whitelisted (`buildReportSnapshot` → `toSnapshotKeyword` in `server/services/report-snapshot.ts`): project name/description/target domain, market, branding, selected keywords' metrics, optional positions, notes, timestamps/refreshed flag, and sections. Costs, credentials, workspace/user/record IDs, emails, raw tokens, and other projects are never included.
- Report section order is preserved from the request and rendered in that order by `ReportDocument` (web + PDF). Default order is `summary`, `positions`, `keywords`, `notes` when a tracked domain exists (`positions` is dropped when absent). Both publish modals expose a drag handle (`ReportSectionsEditor`, native HTML5 DnD plus ArrowUp/ArrowDown keyboard reordering) so admins/freelancers can reorder sections before publishing.
- **Agency branding logo:** admins upload a PNG/JPEG/WebP logo (≤1 MB, magic-byte verified) at `PUT /api/workspace/logo` (stored base64 in `workspace_settings`, never SVG); `DELETE /api/workspace/logo` clears it. `GET /api/workspace/logo` serves the bytes to authenticated users (with `logoUrl?v=<updatedAt>` cache busting exposed through `/api/auth/me` and `/api/workspace`). The Agency sidebar replaces the Queryfern mark with the workspace logo, and new report snapshots embed a data URL in `branding.logoDataUrl` so public report pages and PDFs display it without exposing internal endpoints. Audit actions: `workspace.logo_updated`, `workspace.logo_cleared`.
- **Freelancer local reports** (`server/local-reports.ts`): `GET/POST /api/reports`, `GET/DELETE /api/reports/:id` create/read/list/delete immutable JSON snapshots under `.data/reports.json` (capped at 200). No share tokens/passwords/public links; `branding.agencyName` comes from the optional "Prepared by" field (fallback `Queryfern`), `workspaceName` is `Freelancer`. Cache-only by default; `refresh: true` uses the same budget-checked `getBulkOverview`/`getListPositions` services. The Freelancer SPA adds `/reports`, a "Create report" action on list detail, and a standalone printable `/reports/:id` view using `ReportDocument` + Print/Save as PDF.
- Publishing is **cache-only by default** (`refresh: false` — no paid DataForSEO call; cached rows/positions used when present). `refresh: true` uses the regular budget-checked, usage-recorded services (`getBulkOverview` + `getListPositions`) and fails without creating a report if credentials/cap/network fail.
- Management routes: list workspace reports, create, detail/preview, patch title/expiry/password, revoke, delete (admin only). Editors can manage only reports they created; admins can manage all. Audit entries: `report.published`, `report.updated`, `report.revoked`, `report.deleted`.
- Public routes before auth: `GET /api/public/reports/:token` (returns `{passwordRequired:true}` or the snapshot) and `POST /api/public/reports/:token/unlock` (scrypt password verify). Invalid/revoked/expired/malformed tokens return the same `404 REPORT_UNAVAILABLE`. Every successful public snapshot response inserts a `report_views` row with a hashed viewer key (report+UTC day+IP+user-agent, never raw IP) and increments the management view count; responses use `Cache-Control: no-store`.
- SPA route `/r/:token` renders the read-only report page outside the Agency auth shell; it includes `ReportDocument` (KPI summary, keyword table, optional positions/notes, branding), print/Save-as-PDF button + `@media print` CSS, and a compact language selector. No workspace navigation, credentials, costs, or edit controls are exposed.
- Public report view/unlock endpoints are rate-limited per IP (fixed-window in-memory limiter; generic `429 RATE_LIMITED` + `Retry-After`), alongside `Cache-Control: no-store`, generic `404 REPORT_UNAVAILABLE`, and scrypt password verification. The `reports`, `report_views`, and `audit_log` tables are in migration 1.

## Persistence

### Freelancer (`main`)

Everything lives under `DATA_DIR` (default `./.data`, override `QUERYFERN_DATA_DIR`):

```text
.data/
├── settings.json     # saved DataForSEO key, budgetCap, cacheTtlHours, optional defaults
├── lists.json        # { lists: KeywordList[] }
├── usage.json        # { entries, monthly, total }
├── reports.json      # { reports: LocalReportRecord[] } local immutable report snapshots
├── cache/            # <namespace>-<sha1(parts)>.json → { cachedAt, value }
└── favicons/         # <sha1(domain)>.json + .bin
```

Writes use temp-file + rename for JSON and cache files. `.env` (or `QUERYFERN_ENV_FILE`) is read by dotenv at startup. The desktop packaged app defaults to Electron's per-user data dir and `queryfern.env` unless `QUERYFERN_DATA_DIR` / `QUERYFERN_ENV_FILE` are set (the Linux local installer points both at the project `.data` and `.env`).

### Agency (`agency` branch)

Under `QUERYFERN_DATA_DIR` (Docker Compose: `/var/lib/queryfern`):

```text
<data dir>/
├── agency.sqlite     # WAL mode + agency.sqlite-wal / -shm
├── cache/            # shared provider data cache (same file cache format)
└── favicons/         # shared favicon cache
```

SQLite tables (migration version 1, `schema_migrations` tracks applied versions):

- `workspaces` — id, name, slug, timestamps.
- `users` — id, unique case-insensitive email, name, `password_hash`, `must_change_password`, `password_changed_at`, `failed_login_count`, `locked_until`, `disabled_at`, `last_login_at`, timestamps.
- `memberships` — `(workspace_id, user_id)` PK, role `admin|editor`.
- `sessions` — id, user_id, unique `token_hash`, `csrf_token`, created/expires/last_seen, `ip_hash` (SHA-256 of `qf-ip:<ip>`), user_agent.
- `workspace_settings` — workspace_id PK, `budget_cap_usd`, `cache_ttl_hours`, `agency_name`, optional `logo_mime`/`logo_data`/`logo_updated_at` (migration 4), updated_at.
- `workspace_credentials` — workspace_id PK, AES-GCM `ciphertext`/`iv`/`auth_tag`, `key_version`, `login_masked`, `updated_by`, updated_at.
- `projects` and `project_keywords` — workspace-scoped lists; keyword uniqueness via `keyword_key`; `sort_order`, `added_by`/`created_by`.
- `usage_entries` — workspace_id, user_id, endpoint, label, `cost_usd`, created_at; indexed by workspace+created_at.
- `reports`, `report_views` — immutable report snapshot/token hash/hint/password hash/expiry/revocation and hashed view tracking (implemented in `server/agency/reports.ts`; snapshot `branding.logoDataUrl` embeds the workspace logo at publish time when set).
- `audit_log` — workspace_id, user_id, action, entity type/id, metadata_json, created_at.

Migrations are defined in the `MIGRATIONS` array in `server/agency/db.ts` and applied in order inside transactions on startup. **Never edit an applied migration**; append a new version. `PRAGMA foreign_keys = ON`, `busy_timeout = 5000`, WAL for file DBs. SQLite + local cache is single-node by design; multi-replica deployments would require Postgres and shared cache/storage (out of scope).

### Browser-local state (not server data)

| Key | Purpose |
|---|---|
| `queryfern.theme.v2` | Theme mode + light/dark theme IDs; pre-paint script in `index.html`. |
| `queryfern.reduceMotion.v1` | Explicit reduce-motion choice (`'true'`/`'false'`); unset follows OS preference; pre-paint script. |
| `queryfern.keywordTable.v1` | Keyword table column order/widths (`src/lib/tableLayout.ts`). |
| `queryfern.recentSearches.v1` | Up to 12 recent keyword searches (local only). |
| `queryfern.market.v1` | Last market `{ locationCode, languageCode }`; default US (2840) / `en`. |
| `queryfern.locale.v1` | Interface language code (`en`, `pl`, `es`, `uk`); default `en`; pre-paint script sets `<html lang>`/`data-locale`. |

## Frontend architecture

- **Stack:** React 19, React Router 7 (`BrowserRouter`), TanStack Query 5, Recharts, Lucide, Tailwind CSS 4 (`@tailwindcss/vite`), bundled Fontsource fonts (Geist, Geist Mono, Bricolage Grotesque).
- **Entry and edition seam:** `src/main.tsx` imports CSS + fonts, then dynamically imports `./freelancer-main` or `./agency-main` based on the build-time constant `__QUERYFERN_EDITION__` (defined in `vite.config.ts`; typings in `src/env.d.ts`). `vite.config.ts` selects the mode from `vite --mode agency` and outputs `dist/` or `dist-agency/`; dev server proxies `/api` to `http://localhost:8787` with a 300 s timeout.
- **Branding:** shared `Sidebar` accepts `brandLogoUrl`/`brandName` (Agency shell passes the workspace logo from `/api/auth/me`; Freelancer keeps the Queryfern logo). `ReportDocument` renders `snapshot.branding.logoDataUrl` in the report header (screen + print/PDF).
- **Providers (Freelancer, `src/freelancer-main.tsx`):** `QueryClientProvider` (shared `src/lib/queryClient.ts`: retries network/5xx once, never 4xx; `staleTime: 30s`; no refetch on focus) → `BrowserRouter` → `MotionProvider` → `ThemeProvider` → `ToastProvider` → `App`.
- **Providers (Agency, `src/agency-main.tsx`):** same shell plus `AgencyAuthProvider` around `AgencyApp`. `AgencyApp` shows loading, boot error with retry, `SetupPage` (first run), `LoginPage`, `ChangePasswordPage` (if `mustChangePassword`), or the routed workspace (`AgencyAppShell`) containing shared `ExplorePage`, `ListsPage`, `ListDetailPage`, and `AgencySettingsPage` (`/settings`). The standalone Agency auth pages are rendered outside the route shell; setup/login are not separate URLs, they are states of the root app, so `/login` or `/setup` paths fall through to the catch-all and render the right auth state based on `GET /api/auth/me` and setup status.
- **Routes (shared pages):**
  - `/` — `ExplorePage`: shows `LandingPage` when there is no `?q=`, otherwise `KeywordExplorer` with Overview / Ideas / SERP tabs driven by query params (`q`, `loc`, `lang`, etc.).
  - `/lists` — `ListsPage`: all keyword lists, selection checkboxes, refresh all/selected entry point, create/edit/delete lists.
  - `/lists/:id` — `ListDetailPage`: comparison table, tracked-domain strip, manage-keywords drawer, positions, refresh.
  - `/settings` — Freelancer `SettingsPage`; Agency `AgencySettingsPage` (role-aware).
  - `*` → `/`.
- **API client:** `src/lib/api.ts` wraps `fetch('/api…')`, builds query strings, parses JSON, and throws `ApiClientError { status, code, details, needsCredentials }`. Agency additions add `setCsrfToken()` and attach `X-CSRF-Token` to non-GET requests that have a body; a 401 outside `/auth`/`/setup` dispatches `queryfern:unauthorized`, which `AgencyAuthProvider` handles by clearing auth/query state.
- **Server state:** TanStack Query hooks in `src/lib/hooks.ts` (`useStatus` polls every 60 s, 15 s stale; `useAccount(enabled)` no retry; `useLocations` 1 h; `useLists` 15 s; `useRefreshControl` nonce + one-shot force flag for explicit refreshes). Refresh flows compute estimates first and confirm before paid calls.
- **Key components:** `AppShell`/`AgencyAppShell` + `Sidebar` (dark sidebar, balance, lists, recent searches, appearance shortcut); `SearchBar` + `LocationSelect`; `KeywordExplorer` tabs (`OverviewTab`, `IdeasView`, `SerpOverviewTab`); `KeywordTable` + `KeywordFilters` + `AddKeywordsDrawer` + `CopyTableButton` + CSV export (`src/lib/exportRows.ts`); `BulkSearchModal`/`BulkExplorePage`; `RefreshAllProjectsModal`; `AppearancePanel`; charts (`VolumeChart`, `KdGauge`, `Sparkline`, `AnimatedNumber`); state blocks (`ErrorPanel`, skeletons, empty states); `Modal`/`Toast`/`Hint`/`Panel`; Agency auth/settings components in `src/agency/`.
- **Keyword table layout:** `table-layout: fixed` with `<colgroup>`, resizable widths via header-edge drag, reorder/show-hide columns via a Columns popover, persisted as normalized `{ order, widths }` under `queryfern.keywordTable.v1`; keyword text wraps fully (no ellipsis). Pure layout helpers (`normalizeKeywordTableLayout`, `clampColumnWidth`, `moveKeywordColumn`) are unit-tested.
- **Internationalization (i18n):** interface languages English (source), Polish, Spanish, Ukrainian; PL/ES/UK are marked `machine_translation_unverified` in `src/i18n/config.ts`. `I18nProvider` (`src/i18n/I18nProvider.tsx`) loads the persisted locale (`localStorage` key `queryfern.locale.v1`, default `en`), keeps the module-level locale used by `src/lib/format.ts` in sync, sets `<html lang>`/`data-locale`, and exposes `t(source, vars?)` via `useI18n()`. Translation catalogs (`src/i18n/locales/{pl,es,uk}.ts`) map exact English source strings to translations; missing entries fall back to English. `LocaleSelect` lives in Settings → Appearance and on Agency auth/public report pages; non-English locales show an unverified machine-translation notice. Detailed guide: `docs/I18N.md`.
- **Design system and themes:** semantic CSS variables + Tailwind `@theme inline` mappings in `src/index.css`; 10 themes (5 light, 5 dark) defined as token blocks and mirrored in `src/lib/themes.ts`. `ThemeProvider` applies `data-theme`/`data-mode`/`color-scheme` on `<html>`. Components must use semantic token classes only.
- **Motion:** `MotionProvider` resolves effective reduce-motion from explicit local preference or OS `prefers-reduced-motion`, sets `data-reduce-motion` on `<html>`; CSS reduces/removes transitions/animations and components check `usePrefersReducedMotion()` for JS-driven charts/count-ups. Details in `DESIGN.md`.
- **Agency settings UI (`src/agency/AgencySettingsPage.tsx`):** admin sees appearance + workspaces/branding/budget/cache + encrypted DataForSEO connection + team management (add user, reset password, role, disable, delete, one-time temp password panel) + usage & spending controls + own account password/logout; editor sees appearance, workspace summary, and own account only. UI hides admin actions for editors, and the server enforces `requireAdmin`.

## DataForSEO integration and cost model

- All DataForSEO traffic goes through `server/dataforseo.ts` (`dfsGet` / `dfsPostTask`) using `https://api.dataforseo.com`, HTTP Basic auth, JSON bodies, and a 285 s timeout. Do not call `fetch` to DataForSEO from services directly — that would bypass budget enforcement and usage recording.
- DataForSEO endpoints used are listed in [`docs/COSTS_AND_METRICS.md`](docs/COSTS_AND_METRICS.md) and [`docs/API.md`](docs/API.md). Account data is free; most Labs/Keywords Data/SERP/Backlinks calls are paid per task + item as reported in the response (`cost` / `tasks[0].cost`).
- Error mapping: HTTP 401 / task 40100/40101 → `401 DFS_UNAUTHORIZED` with `needsCredentials`; HTTP 402/403 or task 40200 → `402 DFS_FORBIDDEN`; 429 → `429 DFS_RATE_LIMIT`; task field error 40501 → `400 DFS_INVALID_FIELD`; other task errors → `502 DFS_TASK_ERROR`; network/timeout → `502 DFS_NETWORK`; unreadable JSON → `502 DFS_BAD_RESPONSE`; missing credentials → `401 NO_CREDENTIALS` with `needsCredentials`.
- Unknown browser-facing errors are handled by `registerErrorHandlers` / `server/index.ts`, which logs unknown errors server-side and returns a generic 500.

## Security model

- **Freelancer threat model:** local single-user app bound to localhost by default; the local server has no auth. Bind exposure beyond localhost is the operator's responsibility. `.env`/`.data` are gitignored; credentials never leave the server except to DataForSEO; the browser only sees masked login/balance.
- **Agency:** session cookie (HttpOnly, SameSite=Lax, Secure/`__Host-` on HTTPS/public URL), CSRF header on authenticated mutations, scrypt password hashes, AES-256-GCM encrypted credentials with a required 32-byte key, login lockout + per-IP rate limits (setup, login, public report view/unlock), last-admin protection, role guard, workspace-scoped SQL queries (404 on cross-workspace access), one-time no-store temporary passwords, security headers (`Content-Security-Policy` self-hosted default with `frame-ancestors 'none'`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, and `Strict-Transport-Security` when served over HTTPS/public URL). Rate limiting is in-memory per process (single-node design; reset on restart). See `SECURITY.md` for reporting.
- **Input handling:** all keyword/list/workspace inputs are validated and length-bounded server-side; target domains reject bare IPs/malformed hosts; favicon hostnames are validated and image bytes sniffed by magic bytes; static SPA fallback only serves non-`/api` GET requests. No HTML from user input is rendered with `dangerouslySetInnerHTML`; report notes are rendered as plain text, not HTML/markdown.

## Build, packaging, and release

- **Freelancer:** `npm run build` → typecheck + Vite build to `dist/`. `npm start` runs `server/index.ts` with `tsx` (or `node` for the bundled `server.cjs` in the web archive). Desktop: `npm run desktop:prepare` builds `dist/` and esbuild-bundles `server/index.ts` into CommonJS `desktop/server.cjs`; `desktop/package.mjs` packages Electron with `@electron/packager` using a whitelist that excludes `.env`, `.data`, docs, sources, build caches. `desktop/main.cjs` picks a free loopback port starting at 8787, sets `QUERYFERN_*` env vars, requires the bundled server, waits for `/api/status`, then opens a sandboxed BrowserWindow with navigation locked to the local origin.
- **Linux installer:** `desktop/install-local.sh` copies the packaged app to `~/.local/share/queryfern-app`, installs app-grid + desktop shortcuts, and points `QUERYFERN_DATA_DIR`/`QUERYFERN_ENV_FILE` at the project's `.data`/`.env` by default.
- **Release scripts:** `scripts/build-release-artifacts.sh` builds the web/server tarball (`server.cjs` + `dist/`), Linux desktop tarball, deb/rpm/AppImage via `scripts/package-linux.sh`, and a source zip via `git archive`. `scripts/package-windows.ps1` and `scripts/package-macos.sh` build platform packages.
- **CI/release workflows:** `.github/workflows/ci.yml` runs `npm ci`, typecheck, docs check, tests, Freelancer + Agency builds, compose config validation, and an amd64 Agency Docker image build on every push/PR. `.github/workflows/release.yml` triggers on `v*` tags: Linux, Windows, and macOS (`macos-15-intel`) jobs build Freelancer artifacts; `publish` uploads them to the GitHub release (creating it with generated notes or clobbering assets on an existing release). `.github/workflows/agency-release.yml` triggers on `agency-v*` tags: buildx pushes multi-arch (`linux/amd64`, `linux/arm64`) `ghcr.io/piotrowskiadam/queryfern-agency:<version>` + `:latest`, builds `queryfern-agency-<version>-compose.tar.gz` via `scripts/agency-compose-bundle.sh` (`docker/` compose, Caddyfile, `.env.example`, deployment README, backup/restore scripts), and publishes a GitHub **pre-release** so `/releases/latest` stays on Freelancer desktop downloads.
- **Agency runtime bundle:** `npm run agency:build-server` (esbuild, ESM, external packages) outputs `dist-server/agency.mjs`, `dist-server/cli.mjs`, and `dist-server/data/locations-fallback.json`; `docker/Dockerfile` builds frontend + bundle in a Node 22 build stage and runs `node dist-server/agency.mjs` as non-root `node` with a `/var/lib/queryfern` volume and `/api/health` healthcheck. `docker/docker-compose.yml` runs app + Caddy; `docker/docker-compose.self-proxy.yml` runs app only on loopback for external Nginx/Traefik. Deployment/backup/restore/import CLI guide: `docker/README.md`.
- **Versioning:** single package version (`package.json`, currently `1.8.0`); runtime version comes from `QUERYFERN_APP_VERSION` (desktop sets it from Electron app version) or `package.json`, exposed via `/api/status` and Agency auth/me responses.


## Extension points (summary)

- **New DataForSEO data:** add/extend service in `server/services/*`, normalize in `server/normalize.ts`, cache via `withCache`, route in `server/app-core.ts` (shared) or `server/agency/app.ts` (Agency-only), type in `shared/types.ts`, client in `src/lib/api.ts`, UI + tests.
- **New persisted list/project field:** update `shared/types.ts` and `server/storage/types.ts`, implement in Freelancer JSON store and Agency SQLite store + migration, update routes/UI/tests/import plan.
- **New theme:** add token block in `src/index.css`, metadata in `src/lib/themes.ts`, update `index.html` pre-paint lists, add screenshot/review under `docs/themes/`.
- **New edition:** prefer extending the context/store seam and separate entry points (`src/*-main.tsx`, `server/<edition>/index.ts`) over runtime conditionals; keep shared services edition-agnostic.

See `docs/DEVELOPMENT.md` for step-by-step recipes and `docs/FORKING.md` for fork-specific guidance.
