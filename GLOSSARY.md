# Queryfern glossary

Domain and codebase vocabulary used across the app, docs, issues, and commits. See `ARCHITECTURE.md` for how the pieces fit together.

## Products and editions

- **Queryfern** — the keyword research workspace powered by the user's own DataForSEO credentials. Renamed from KeyScope; repository `piotrowskiadam/queryfern`.
- **Queryfern Freelancer** — the local-first single-user edition on `main`: no accounts, no database, JSON storage under `.data/`, web/server archive + Electron desktop packages for Linux, Windows, and macOS.
- **Queryfern Agency** — self-hosted team edition developed on the `agency` branch: same research features plus accounts/roles, encrypted workspace credentials, admin user management, audit log, and planned read-only client report links; Docker/Compose delivery planned. No client accounts.
- **Edition** — runtime/build flavor (`freelancer` or `agency`) selected by server entry point and frontend build (`__QUERYFERN_EDITION__`).

## Research data and metrics

- **DataForSEO** — the third-party SEO data provider whose API v3 supplies keyword, SERP, backlink, clickstream, and account data. Queryfern is not affiliated with DataForSEO; users pay DataForSEO directly under their own plan.
- **Labs** — DataForSEO Labs API family used for keyword overview, ideas, difficulty, intent, ranked keywords, SERP competitors, and locations/languages.
- **Keyword** — normalized search query (trimmed, lowercased, max 80 chars in research; up to 120 chars when stored in lists).
- **Market** — `(location, language)` pair for a report. Location is a DataForSEO location code (default US = `2840`); language is a code available for that location (fallback `en` or first available).
- **Location** (`LocationOption`) — `{ code, name, iso, languages[] }`. Loaded from Labs locations/languages (7-day cache) with a bundled 94-country fallback.
- **Keyword overview** — core metrics for one keyword: search volume (12-month average), KD, CPC, competition, intent, trends, SERP features, core keyword, top-10 backlink averages, monthly history (up to 24 months), plus optional traffic potential/global volume loaded separately.
- **Search volume** — average monthly Google searches from Google Ads, for the selected market.
- **KD / Keyword Difficulty** — DataForSEO's 0–100 ranking-difficulty estimate for the top 10 organic results.
- **CPC** — Google Ads cost-per-click estimate in USD.
- **Competition / Competition level** — Google Ads paid competition index (normalized 0–1) and provider level label (e.g. LOW/HIGH).
- **Search intent / foreign intents** — main query intent label and secondary intents returned by DataForSEO.
- **SERP features** — special result types present for the keyword (e.g. featured snippet, PAA, video, local pack), normalized into a string list.
- **Core keyword** — the central keyword DataForSEO associates with an idea/keyword.
- **Trends (monthly/quarterly/yearly %)** — percentage change of the latest monthly volume versus 1/3/12 periods prior, computed in `getIdeas` for suggestion rows and normalized where provided.
- **SERP** (Search Engine Results Page) — Google organic results for a keyword + market. Queryfern fetches top 10 desktop results.
- **Fast SERP / SERP preview** — quick, cheaper SERP snapshot (`serp-fast`) used for Overview top-3 pages and PAA; Google `/goto` links partially resolved (best effort, first 3).
- **Full SERP overview** — slower, richer SERP (`serp-full`) with DataForSEO-resolved publisher URLs and backlinks bulk rank/backlink metrics; cached up to 12 h.
- **People Also Ask (PAA)** — related questions extracted from the SERP payload.
- **Related searches** — related search queries extracted from the SERP payload.
- **Domain rank / Page rank** — 0–100 authority metrics from DataForSEO Backlinks `bulk_ranks/live` (domain-level and page-level).
- **Backlinks** — count of backlinks to a page from Backlinks `bulk_backlinks/live`.
- **Traffic potential** — estimated monthly organic traffic (`ETV`) of the page ranking #1 for the keyword, counting its top-10 ranking keywords (`ranked_keywords/live`, `metrics.organic.etv`).
- **Global volume** — worldwide clickstream search volume plus top country distribution from Clickstream `global_search_volume/live`; cached 30 days.
- **ETV / Estimated Traffic Volume** — DataForSEO's estimated organic visits; Queryfern also computes per-result estimates from a CTR curve in `shared/metrics.ts`.
- **CTR curve / ADS discount** — DataForSEO-published positional click-through coefficients (top 10) used by `shared/metrics.ts`; paid-results presence applies a 0.81 discount.
- **Matching terms** — keyword ideas from Keyword Suggestions (`terms` = broad match, `phrase` = exact/phrase match).
- **Related terms** — keyword ideas from Related Keywords with graph depth 1–3.
- **Search suggestions** — Google Ads "keywords for keywords" suggestions, enriched with Labs KD and search intent.
- **Bulk overview** — comparison of up to 100 keywords in one table; uncached keywords fetched in one DataForSEO task.
- **KeywordRow** — shared normalized shape for a keyword's metrics (`shared/types.ts`), used by overview, ideas, bulk, and list tables.

## Lists, tracking, and refresh

- **List** (UI term) / **Project** (Agency/domain term) — saved set of up to 100 unique keywords with a name, optional description, and optional tracked domain. Stored in `.data/lists.json` (Freelancer) or `projects`/`project_keywords` tables (Agency, workspace-scoped). HTTP API uses `/api/lists`.
- **Tracked domain** (`targetDomain`) — optional site associated with a list; normalized hostname (lowercase, no protocol/`www.`/path, bare IP rejected). Subdomains count as the same site.
- **Position** — best organic Google position (1–100) of the tracked domain for a keyword in the list's market, from SERP Competitors (`serp_competitors/live`); `null` when not found. Domain-level, not deep-link level.
- **SERP Competitors** — DataForSEO Labs endpoint returning competitor domains and their keyword positions for a keyword set.
- **Tracked-domain highlighting** — client-side highlight of SERP rows matching a tracked domain from lists containing the keyword (or `?target=` hint).
- **Refresh all / Refresh selected** — paid orchestration that bypasses cache to refresh unique keywords across all or selected lists (batched by 100) and re-checks positions for each active tracked list. Includes estimate → confirm → progress → result flow.
- **Estimate** — pure scope/cost calculation before refresh (`computeProjectsRefreshPlan`, `PROJECT_REFRESH_PRICING` constants); not a final bill.
- **Usage ledger** — record of actual DataForSEO costs (`usage.json` in Freelancer; `usage_entries` table in Agency with workspace/user attribution). Entries with cost `0` (cached/free) are not recorded.
- **Budget cap** — optional monthly USD limit (`0` = disabled, max `$10,000`) checked before live non-free requests against current UTC month spend; cached data remains readable after cap is hit.
- **Cache TTL** — configurable data cache lifetime in hours (1–720, default 168); some namespaces have fixed TTLs (global volume 30 days, locations 7 days, SERP full ≤12 h, SERP fast ≤2 h, goto 30 days, favicons 30 days, account info 60 s in memory, locations fallback).
- **Cache hit / cached response** — data served from local cache with `cached: true` and `cost: 0`.
- **Refresh flag** (`refresh=1` / `refresh: true`) — bypasses cache reads, performs live paid request, overwrites the cache entry, records actual cost.
- **Favicon cache** — `.data/favicons/` store populated from Google/DuckDuckGo providers with magic-byte validation; 30-day TTL.
- **Recent searches / market preference** — browser-only localStorage state (`queryfern.recentSearches.v1`, `queryfern.market.v1`).
- **Clipboard table / Copy as table** — copies two-column keyword + search-volume TSV/HTML without headers for spreadsheets/docs.
- **Keyword table layout** — user-resizable/reorderable columns persisted in `localStorage` key `queryfern.keywordTable.v1`.

## Agency accounts, workspace, and security

- **Agency / `agency` branch** — long-lived development branch for the self-hosted team edition; not yet released.
- **Workspace** — the single tenant container created at first-run setup (`workspaces`); all projects, usage, credentials, settings, reports, and audit entries carry `workspace_id`. MVP supports one workspace per installation.
- **Member / user** — account in a workspace with one membership role. Public member shape never includes password hashes.
- **Admin** — workspace owner/manager role: full research access plus manage workspace/branding/budget/cache, DataForSEO credentials, members, usage/account, cache clear.
- **Editor** — workspace role with shared research/list/positions/refresh access (paid actions included, attributed to workspace/user usage) and own-password/logout; no admin routes.
- **Client** — external report reader with **no account**; planned access is via read-only immutable report links (`/r/<token>`).
- **Setup / first-run setup** — one-time creation of workspace + owner admin when `users` table is empty (`POST /api/setup`), optionally guarded by `QUERYFERN_SETUP_TOKEN`; returns `409 ALREADY_SETUP` afterwards.
- **Temporary password** — admin-created or generated initial/reset password shown once; stored as scrypt hash; forces `must_change_password = 1`.
- **`must_change_password` / password change guard** — DB flag and middleware preventing workspace use until the user changes the temporary password via `/api/auth/change-password` (allowed endpoints: me, logout, logout-all, change-password).
- **scrypt** — Node built-in memory-hard password hashing used for user passwords (`N=16384, r=8, p=1`, random salt, timing-safe verify); chosen over Argon2id to avoid native dependencies.
- **Session** — opaque random cookie token stored hashed (SHA-256) in `sessions` with expiry (`QUERYFERN_SESSION_DAYS`, default 14, max 90) and per-session CSRF token. Cookie is `__Host-qf_session` (Secure) on HTTPS/secure config, otherwise `qf_session`.
- **CSRF token** — per-session secret returned by login/setup/me and required as `X-CSRF-Token` on authenticated non-GET/HEAD/OPTIONS `/api` requests.
- **Login lockout** — 5 consecutive failed logins lock the account for 15 minutes (`429 ACCOUNT_LOCKED`); stored in `failed_login_count`/`locked_until`.
- **Last-admin protection** — server guard preventing disabling, demoting, or deleting the last active admin (`LAST_ADMIN`), plus `CANNOT_DELETE_SELF`.
- **Encrypted workspace credentials** — DataForSEO Basic auth header encrypted at rest with AES-256-GCM using `QUERYFERN_ENCRYPTION_KEY` (32 bytes base64, required at Agency startup); only masked login + balance are exposed.
- **Audit log** — `audit_log` table of best-effort security/admin events (setup, logins, password changes/resets, member changes, workspace/credential updates, project changes); never stores passwords/tokens.
- **Report link** — read-only `/r/<token>` link to an immutable versioned snapshot (`reports`/`report_views`), optionally password-protected (scrypt), expiring, revocable; counts hashed views. Token returned once at publish (only hash stored); no client accounts; snapshot whitelist excludes credentials/costs/internal IDs/user emails. Implemented on `agency`; public rate limiting still planned.
- **Report snapshot** — versioned (`snapshotVersion: 1`) whitelisted public payload built at publish time by `buildReportSnapshot`: market, branding, project summary, keyword metrics, optional positions, notes, timestamps. `refresh: true` at publish fetches live data first; default is cache-only.
- **Request context** *(agency branch)* — `RequestContext` in `server/context.ts` stored in `AsyncLocalStorage`, carrying workspace/user/role/session/CSRF/credentials/settings and scoped stores for a request.
- **Store facade** — `server/store.ts` and `server/config.ts` dispatch to the active request context on Agency and fall back to Freelancer JSON/env behavior when no context exists.
- **Storage contracts** — `ProjectStore` and `UsageStore` interfaces in `server/storage/types.ts`, implemented by JSON fallback and Agency SQLite stores.

## Architecture, UI, and delivery terms

- **Freelancer JSON fallback** — original file-based `store.ts`/`config.ts` behavior used when no Agency request context exists.
- **SQLite / `node:sqlite`** — built-in Node 22.5+ database used by Agency (`agency.sqlite`, WAL, foreign keys, append-only migrations). No native npm dependency.
- **Migration** — versioned SQL entry in `server/agency/db.ts` tracked in `schema_migrations`; never edit an applied migration, append a new one.
- **Data directory** (`DATA_DIR`) — runtime state directory (`QUERYFERN_DATA_DIR` or `./.data`): cache, favicons, JSON stores or SQLite.
- **Theme / tokens** — one of 10 built-in light/dark palettes defined as semantic CSS custom properties in `src/index.css` and metadata in `src/lib/themes.ts`; persisted in `localStorage` `queryfern.theme.v2`.
- **Reduce animation** — explicit local preference (`queryfern.reduceMotion.v1`) or OS `prefers-reduced-motion` that disables/shortens motion; applied pre-paint via `data-reduce-motion`.
- **Desktop shell** — Electron wrapper (`desktop/main.cjs`) that runs the bundled Express server in-process on a loopback port and opens a sandboxed BrowserWindow.
- **Release channels** — Freelancer tags `v*` (GitHub releases with desktop packages/web archive/source zip); planned Agency releases use `agency-v*` tags (GHCR multi-arch image + Compose bundle).
- **i18n** — interface localization: English (source/default), Polish (`pl`), Spanish (`es`), Ukrainian (`uk`). PL/ES/UK are currently `machine_translation_unverified` and labelled in the UI; locale is persisted in `localStorage` key `queryfern.locale.v1`; see `docs/I18N.md`.
- **Machine translation (unverified)** — status of PL/ES/UK UI catalogs (generated translations without native-speaker review yet); the UI badges this status in the language selector. English source strings are the fallback when a key is missing.
- **Source string key** — Queryfern's i18n uses the exact English UI string as the dictionary key (`t('Publish report')`); translation catalogs map those keys to localized text and must preserve `{placeholders}`.
