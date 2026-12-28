# Queryfern HTTP API reference

Base URL in development: `http://localhost:8787`. The Vite dev server on `:5173` proxies `/api` to the Express server. In production the same Express process serves both `/api/*` and the built SPA.

All request and response bodies are JSON unless noted. JSON body limit is **2 MB**. TypeScript shapes for most payloads live in `shared/types.ts`; Agency request/response helpers are in `src/lib/api.ts` and `src/agency/AuthProvider.tsx`.

- **Shared endpoints** exist on both editions (`main` Freelancer and `agency` Agency).
- **Freelancer-only endpoints** (`/api/settings/*`) are not registered in Agency.
- **Agency-only endpoints** are marked below and exist only on the `agency` branch.
- **Reports:** Freelancer exposes local report endpoints (`/api/reports*`, stored under `.data/reports.json`); Agency exposes workspace report management plus public tokenized routes (`/api/public/reports*`). See the two dedicated sections below.

## Conventions

### Query flags

Boolean query parameters accept `1`, `true`, `yes`, or `on` (case-insensitive). Missing/false-like values are false.

### Error responses

```json
{
  "error": "Human-readable, actionable message.",
  "code": "STABLE_ERROR_CODE",
  "details": "optional provider/technical detail",
  "needsCredentials": true
}
```

- `error` is always present for handled errors; `code` is normally present.
- `needsCredentials: true` tells the UI to send the user to credential settings.
- Unknown errors are logged server-side and returned as `500 { "error": "Something went wrong on the server.", "code": "INTERNAL_ERROR" }`.
- Unknown `/api/*` paths return `404 { "error": "API endpoint not found.", "code": "NOT_FOUND" }`.

### Authentication

- **Freelancer:** no authentication. Anyone who can reach the server can use the API; keep it on localhost/your own machine.
- **Agency:** all `/api/*` routes require a valid session **except**:
  - `GET /api/health`
  - `GET /api/auth/setup-status`
  - `POST /api/setup`
  - `POST /api/auth/login`
- The session token is sent only as an HttpOnly cookie (`qf_session` on plain HTTP/localhost, `__Host-qf_session` on HTTPS/secure setups). The token is never returned in JSON.
- Login, setup, and `GET /api/auth/me` return a per-session `csrfToken`. Authenticated **non-GET/HEAD/OPTIONS** requests must send it in the `X-CSRF-Token` header or fail with `403 CSRF_FAILED`.
- If the user has a temporary password (`mustChangePassword: true`), all authenticated endpoints except `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/logout-all`, and `POST /api/auth/change-password` fail with `403 PASSWORD_CHANGE_REQUIRED`.
- Admin-only endpoints require `role === "admin"`; editors receive `403 ADMIN_ONLY`.
- Agency workspace IDs are implied by the session. Shared research/list endpoints operate on the signed-in user's workspace; there is no workspace ID parameter.

### Data freshness and cost fields

Paid data responses include `cached` (boolean), `cachedAt` (ISO timestamp), and `cost` (actual USD cost of the live request; `0` when served from cache). Passing `refresh=1` (or `refresh: true` in bodies where supported) bypasses cache reads and performs a paid live fetch. See [`ARCHITECTURE.md`](../ARCHITECTURE.md) and [`docs/COSTS_AND_METRICS.md`](COSTS_AND_METRICS.md) for TTLs and DataForSEO pricing.

## Shared endpoints

### Status, account, settings, cache

#### `GET /api/status`

Returns `StatusResponse`:

```json
{
  "auth": { "configured": true, "source": "settings", "loginMasked": "so•••••@example.com" },
  "settings": { "budgetCap": 0, "cacheTtlHours": 168 },
  "usage": {
    "today": 0.012,
    "month": 0.024,
    "total": 0.5,
    "calls": 12,
    "monthCalls": 3,
    "recent": [{ "ts": "2026-01-01T10:00:00.000Z", "endpoint": "/v3/dataforseo_labs/google/keyword_overview/live", "label": "Keyword overview · seo tools", "cost": 0.012 }]
  },
  "cache": { "entries": 42, "bytes": 1234567 },
  "listsCount": 3,
  "version": "1.8.0"
}
```

- `auth.source` is `"settings" | "env" | "none"` in Freelancer, `"settings" | "none"` in Agency (workspace row).
- In Agency all fields describe the signed-in workspace (workspace credentials/settings/usage, workspace list count, shared cache stats).
- Lists/usage/cache are workspace-scoped in Agency; the cache itself is shared per instance.

#### `GET /api/account?refresh=1`

- **Freelancer:** any caller.
- **Agency:** admin only (`requireAdmin`).

Fetches DataForSEO account info (`GET /v3/appendix/user_data`, free, cached in memory 60 s per credential header). Returns `{ "account": AccountInfo }`:

```json
{
  "account": {
    "loginMasked": "so•••••@example.com",
    "balance": 123.45,
    "totalDeposited": 500,
    "currency": "USD",
    "fetchedAt": "2026-01-01T10:00:00.000Z",
    "dailyLimit": 100,
    "dailyUsed": 0.12
  }
}
```

Errors: `401 NO_CREDENTIALS` / `DFS_UNAUTHORIZED`.

#### Freelancer only: `POST /api/settings/credentials`

- Body: `{ "apiKey": "base64-or-login:password" }` **or** `{ "login": "...", "password": "..." }`.
- Normalizes and **tests the credential live** against DataForSEO before saving to `.data/settings.json`.
- Returns `{ "status": StatusResponse, "account": AccountInfo }`.
- Errors: `400 INVALID_CREDENTIALS`, `401 DFS_UNAUTHORIZED`, `402 DFS_FORBIDDEN`, etc.

#### Freelancer only: `DELETE /api/settings/credentials`

Clears the saved `.data/settings.json` key (environment credentials can then apply again). Returns `{ "status": StatusResponse }`.

#### Freelancer only: `PATCH /api/settings/preferences`

Body: `{ "budgetCap"?: number, "cacheTtlHours"?: number }`.

- `budgetCap`: `0`–`10,000` USD, rounded to 2 decimals (`0` disables cap).
- `cacheTtlHours`: `1`–`720`, rounded to integer.

Returns `{ "status": StatusResponse, "stored": { ...StoredSettings } }`. Errors: `400 BAD_SETTINGS`.

#### `POST /api/cache/clear`

- **Freelancer:** any caller. **Agency:** admin only.

Deletes all files in `DATA_DIR/cache/` (not lists, settings, favicons, recent searches, or Agency DB rows). Returns `{ "removed": number, "status": StatusResponse }`.

### Favicons and locations

#### `GET /api/favicon?domain=example.com`

Returns the cached/fetched favicon bytes with `Content-Type` (`image/png`, `image/x-icon`, `image/gif`, `image/jpeg`, `image/webp`, or `image/svg+xml`) and `Cache-Control: public, max-age=2592000, immutable`. On miss/negative cache: `404` with `Cache-Control: public, max-age=1800`. Invalid hostname: `400` empty body, `Cache-Control: no-store`. Not JSON.

#### `GET /api/locations?refresh=1`

Returns `{ "locations": LocationOption[] }`:

```json
{ "code": 2840, "name": "United States", "iso": "US", "languages": [{ "code": "en", "name": "English" }] }
```

Loaded from DataForSEO Labs locations/languages (free) and cached 7 days; falls back to the bundled 94-country list if unavailable. `refresh=1` bypasses cache. `language` parameters elsewhere should use one of the country's language codes; missing/unsupported languages fall back to `en` or the first available language.

### Keyword research

All research endpoints validate `keyword` (trimmed, lowercased, 1–80 chars) and market (`location` numeric location code, default `2840`; `language` code). They require DataForSEO credentials (`401 NO_CREDENTIALS` when absent) and budget allowance (`402 BUDGET_CAP` when cap reached).

#### `GET /api/overview?keyword=&location=&language=&refresh=1`

Returns `OverviewResponse`:

```json
{
  "keyword": "seo tools",
  "row": { "keyword": "seo tools", "volume": 12000, "kd": 45, "cpc": 3.2, "...": "see KeywordRow" },
  "location": { "code": 2840, "name": "United States", "iso": "US", "languages": [] },
  "language": { "code": "en", "name": "English" },
  "cached": false,
  "cachedAt": "2026-01-01T10:00:00.000Z",
  "cost": 0.012
}
```

`KeywordRow` fields: `keyword`, `volume`, `kd`, `cpc`, `competition`, `competitionLevel`, `intent`, `foreignIntents[]`, `trendMonthly`, `trendQuarterly`, `trendYearly`, `monthly[{year,month,volume}]`, `serpFeatures[]`, `coreKeyword`, `lastUpdated`, `lowTopBid`, `highTopBid`, `avgBacklinks`, `avgReferringDomains`, `avgMainDomainRank`, optional `trafficPotential`, `tpKeywordsCount`, `tpTargetUrl`, `categories[]`. Missing provider values are `null`.

Errors: `400 EMPTY_KEYWORD`, `400 KEYWORD_TOO_LONG`, `400 BAD_LOCATION`, `400 BAD_LANGUAGE`, `404 KEYWORD_NOT_FOUND`.

#### `POST /api/overview/bulk`

Body:

```json
{ "keywords": ["seo tools", "keyword research"], "location": 2840, "language": "en", "refresh": false }
```

- Up to **100** unique valid keywords (invalid entries are skipped; zero valid → `400 EMPTY_KEYWORD`; >100 → `400 TOO_MANY_KEYWORDS`).
- Uncached keywords are fetched in one task; `refresh: true` forces all live (boolean `true` only).
- Response `BulkOverviewResponse`:
  - `rows: BulkOverviewRow[]` (`KeywordRow` + optional `cached`)
  - `missing: string[]`
  - `cost`, `cachedCount`, `liveCount`, `fetchedAt`, `location`, `language`.

#### `GET /api/ideas?type=&keyword=&location=&language=&match=&depth=&limit=&refresh=1`

- `type`: `matching` (default) | `related` | `suggestions`; invalid → `400 BAD_IDEA_TYPE`.
- `match` (matching only): `terms` (default) | `phrase`.
- `depth` (related only): 1–3, default 2.
- `limit`: clamped 20–500 (matching default 300), 20–300 (related default 150), 20–200 (suggestions default 100). Suggestions selects top 100 by volume before enrichment.
- Response `IdeasResponse`: `type`, `seedKeyword`, `items: KeywordRow[]`, `totalAvailable`, `itemsCount`, `sourceLabel`, `params`, `cached`, `cachedAt`, `cost`.

#### `GET /api/serp?keyword=&location=&language=&full=1&refresh=1`

- Without `full` (fast preview): cached namespace `serp-fast`, TTL min(cache TTL, 2 h), resolves at most first 3 Google redirect URLs with short network requests; can reuse a cached full result.
- With `full=1`: cached namespace `serp-full`, TTL min(cache TTL, 12 h), asks DataForSEO to resolve redirect URLs and enriches with backlink/rank metrics. Can take 1–2 minutes on a cache miss.
- Response `SerpResponse`: `keyword`, `items: SerpRow[]` (`position`, `title`, `url`, `displayUrl`, `domain`, `description`, `domainRank`, `pageRank`, `backlinks`, `estTraffic`, `trafficValue`, `isVideo?`, `isFeaturedSnippet?`, `breadcrumb?`), `itemTypes`, `seResultsCount`, `peopleAlsoAsk[]`, `relatedSearches[]`, `topUrl`, `fetchedAt`, `datetime`, `cached`, `cachedAt`, `cost`, `checkUrl`, `location`, `language`.

#### `GET /api/global-volume?keyword=&refresh=1`

Worldwide Clickstream search volume and top 24 country distribution. Cached 30 days under `global-volume` independent of cache TTL. Returns `GlobalVolumeResponse`:

```json
{
  "keyword": "seo tools",
  "searchVolume": 250000,
  "countries": [{ "code": "US", "name": "United States", "volume": 80000, "percentage": 32 }],
  "cached": false,
  "cachedAt": "2026-01-01T10:00:00.000Z",
  "cost": 0.012
}
```

- `GET /api/global-volume?keyword=&peek=1` reads the cache only: returns a cached `GlobalVolumeResponse` (`cached: true`, `cost: 0`) or `{ "available": false }`; never triggers a paid call.

#### `GET /api/traffic-potential?url=&location=&language=&refresh=1`

Requires an absolute `http(s)` `url` (otherwise `400 BAD_TARGET_URL`). Returns `{ targetUrl, etv, keywordCount, cached, cachedAt, cost }`.

### Lists / projects

On Agency these are backed by workspace-scoped SQLite tables (`projects` + `project_keywords`) and require an authenticated session. In Freelancer they are `.data/lists.json`. The HTTP shapes are identical.

- `KeywordList`: `{ id, name, description, keywords: string[], createdAt, updatedAt, targetDomain: string | null }`.
- `KeywordListSummary`: `{ id, name, description, keywordCount, createdAt, updatedAt, preview: string[4], targetDomain }`.
- Limits: name 1–80 chars, unique case-insensitively per workspace/store; description up to 240 chars; up to 100 keywords per list; keywords trimmed/collapsed, max 120 chars, duplicates skipped case-insensitively; `targetDomain` accepts bare domain or URL, normalized to lowercase hostname without `www.`/path, bare IP rejected (`400 INVALID_TARGET_DOMAIN`). `null` or empty string clears the tracked domain.

| Method & path | Body | Response | Notes |
|---|---|---|---|
| `GET /api/lists` | — | `{ lists: KeywordListSummary[] }` | Sorted by `updatedAt` desc. |
| `POST /api/lists` | `{ name, description?, keywords?, targetDomain? }` | `201 { list, lists }` | Duplicate name → `409 LIST_NAME_EXISTS`; empty name → `400 INVALID_LIST_NAME`. |
| `GET /api/lists/:id` | — | `{ list }` | Missing/other-workspace → `404 LIST_NOT_FOUND`. |
| `PATCH /api/lists/:id` | `{ name?, description?, targetDomain? }` | `{ list, lists }` | Renaming duplicate → `409 LIST_NAME_EXISTS`. |
| `DELETE /api/lists/:id` | — | `{ lists }` | Cascades keywords in Agency; 404 if absent. |
| `POST /api/lists/:id/keywords` | `{ keywords: string[] }` | `{ list, lists }` | `400 NO_KEYWORDS` if none valid; `400 LIST_LIMIT` if exceeding 100 (transactional in Agency). |
| `POST /api/lists/:id/keywords/remove` | `{ keywords: string[] }` | `{ list, lists }` | Case-insensitive removal. |
| `PATCH /api/lists/:id/keywords` | `{ from, to }` | `{ list, lists }` | Rename one keyword. Errors: `NO_KEYWORD`, `INVALID_KEYWORD`, `KEYWORD_NOT_FOUND`, `409 KEYWORD_EXISTS`. |
| `GET /api/lists/:id/positions?location=&language=&refresh=1` | — | `ListPositionsResponse` | Requires tracked domain (`400 NO_TARGET_DOMAIN`) and keywords (`400 NO_KEYWORDS`); see below. |
| `GET /api/tracking/domains?keyword=seo%20tools` | — | `{ domains: TrackedDomain[] }` | Domains from lists containing that exact keyword (case-insensitive), deduped; each `{ domain, listId, listName }`. |

`ListPositionsResponse`:

```json
{
  "listId": "lst_ab12cd34ef",
  "domain": "example.com",
  "items": [{ "keyword": "seo tools", "position": 4 }, { "keyword": "rank tracker", "position": null }],
  "foundCount": 1,
  "totalCount": 2,
  "location": { "code": 2840, "name": "United States", "iso": "US", "languages": [] },
  "language": { "code": "en", "name": "English" },
  "cached": false,
  "cachedAt": "2026-01-01T10:00:00.000Z",
  "cost": 0.01212,
  "source": "DataForSEO Labs · SERP Competitors (organic)"
}
```

Positions are domain-level, organic only, top 100, subdomains merged, best integer position per keyword, `null` when not found. Uses up to 200 keywords.

### Project refresh orchestration

#### `GET /api/projects/refresh/estimate?location=&language=&listIds=lst_a,lst_b`

Computes scope and estimated cost without making any DataForSEO call (only resolves market). `listIds` optional comma-separated list; if provided but none match workspaces lists → `400 NO_SELECTED_LISTS`.

Response `ProjectsRefreshEstimate`:

```json
{
  "location": { "...": "LocationOption" },
  "language": { "...": "LanguageOption" },
  "totals": { "lists": 2, "activeLists": 2, "listsWithDomain": 1, "keywords": 15, "uniqueKeywords": 12, "batches": 1, "positionChecks": 1 },
  "estimate": { "overviewCost": 0.01344, "positionsCost": 0.01212, "totalCost": 0.02556 },
  "lists": [{ "listId": "lst_…", "listName": "…", "keywordCount": 10, "targetDomain": "example.com", "checksPositions": true }]
}
```

Estimate assumes current `PROJECT_REFRESH_PRICING` constants (batches of 100 unique keywords: `$0.012` + `$0.00012`/keyword; one position request per active tracked list: `$0.012` + `$0.00012`).

#### `POST /api/projects/refresh`

Body: `{ "location": 2840, "language": "en", "listIds": ["lst_a"] }` (`listIds` optional; omitted = all lists). This is a **paid, cache-bypassing** operation; the UI calls the estimate endpoint and confirms before calling this.

Response `ProjectsRefreshResult`:

```json
{
  "refreshedAt": "2026-01-01T10:00:00.000Z",
  "location": { "...": "LocationOption" },
  "language": { "...": "LanguageOption" },
  "totals": {
    "lists": 2, "activeLists": 2, "listsWithDomain": 1, "uniqueKeywords": 12,
    "overviewFetched": 12, "overviewMissing": [], "positionChecks": 1,
    "positionsChecked": 1, "positionsFound": 8
  },
  "cost": { "overview": 0.01344, "positions": 0.01212, "total": 0.02556 },
  "lists": [{ "listId": "lst_…", "listName": "…", "keywordCount": 10, "targetDomain": "example.com", "foundCount": 8, "totalCount": 10, "positions": [{ "keyword": "…", "position": 3 }], "error": null }],
  "failures": [{ "scope": "Keyword overviews (batch 1)", "message": "…" }]
}
```

Errors: `400 NO_LISTS`, `400 NO_KEYWORDS`, `400 NO_SELECTED_LISTS`. Partial failures are reported in `failures`; list `updatedAt` is only bumped when all overview batches succeed.

## Agency-only endpoints (`agency` branch)

All routes below are implemented in `server/agency/app.ts`. Except for health, setup-status, setup, and login, they require a session cookie + CSRF header for mutations as described above.

### Security headers and rate limits (Agency)

- Responses include `Content-Security-Policy` (`default-src 'self'`; inline scripts/styles allowed for the pre-paint script and React inline styles; `frame-ancestors 'none'`, `object-src 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`; `Strict-Transport-Security` is sent when `QUERYFERN_PUBLIC_URL` is HTTPS or the request is secure behind a trusted proxy.
- In-memory per-IP fixed-window limits (single-node; reset on restart) return `429 RATE_LIMITED` with `Retry-After`: setup `POST /api/setup` 10 per 15 min; login `POST /api/auth/login` 40 per 15 min (account lockout after 5 failures remains); public report `GET /api/public/reports/:token` 180 per 5 min; public report `POST .../unlock` 20 per 15 min.

### Bootstrap and auth

| Method & path | Auth | Body / params | Success response | Notable errors |
|---|---|---|---|---|
| `GET /api/health` | Public | — | `{ ok: true }` | — |
| `GET /api/auth/setup-status` | Public | — | `{ needsSetup: boolean, setupTokenRequired: boolean }` | — |
| `POST /api/setup` | Public, only while zero users | `{ workspaceName, name, email, password, setupToken? }` (token may also be `X-Setup-Token` header) | `201 AgencyMe` + session cookie; `mustChangePassword: false`, `role: "admin"` | `403 INVALID_SETUP_TOKEN`, `409 ALREADY_SETUP`, `400 INVALID_WORKSPACE_NAME/INVALID_NAME/INVALID_EMAIL/WEAK_PASSWORD` |
| `POST /api/auth/login` | Public | `{ email, password }` | `200 AgencyMe` + session cookie | `401 INVALID_CREDENTIALS`, `429 ACCOUNT_LOCKED`, `403 NO_WORKSPACE` |
| `GET /api/auth/me` | Session | — | `AgencyMe` | `401 UNAUTHENTICATED` / `SESSION_EXPIRED` |
| `POST /api/auth/logout` | Session | `{}` | `{ ok: true }` + clears cookie | `401` |
| `POST /api/auth/logout-all` | Session | `{}` | `{ ok: true }` + clears cookie; deletes all sessions for user | `401` |
| `POST /api/auth/change-password` | Session | `{ currentPassword, newPassword }` | `{ ok: true, mustChangePassword: false }`; revokes other sessions | `400 INVALID_CURRENT_PASSWORD`, `400 WEAK_PASSWORD`, `400 PASSWORD_UNCHANGED` |

`AgencyMe` shape (setup, login, `/api/auth/me`):

```json
{
  "user": { "id": "usr_…", "email": "owner@example.com", "name": "Owner" },
  "workspace": { "id": "ws_…", "name": "Example SEO", "agencyName": "Example SEO" },
  "role": "admin",
  "csrfToken": "…",
  "mustChangePassword": false,
  "version": "1.8.0"
}
```

- Setup response `workspace` currently contains `{ id, name }`; login/me include `agencyName`. Setup response `mustChangePassword` is `false`; login/me reflect the DB flag.
- Cookie lifetime: `QUERYFERN_SESSION_DAYS` (default 14, max 90). Session cookie is `__Host-qf_session; Secure` when `QUERYFERN_PUBLIC_URL` is `https://…`, `QUERYFERN_COOKIE_SECURE=1|true`, or trusted proxy + secure request; otherwise `qf_session` without `Secure`.
- Login lockout: 5 consecutive failures lock the account for 15 minutes (`429 ACCOUNT_LOCKED`). Failures and success are audit-logged.

### Workspace and credentials (admin only)

All routes below return `403 ADMIN_ONLY` for editors.

| Method & path | Body | Response |
|---|---|---|
| `GET /api/workspace` | — | `{ workspace: AgencyWorkspaceInfo, auth: { configured, source: 'settings' \| 'none', loginMasked }, memberCount }` |
| `PATCH /api/workspace` | `{ name?, agencyName?, budgetCap?, cacheTtlHours? }` | `{ workspace }` |
| `GET /api/workspace/usage` | — | `{ usage: UsageSummary }` (workspace totals/recent) |
| `GET /api/account?refresh=1` | — | `{ account: AccountInfo }` (same account shape as shared endpoint; admin only in Agency) |
| `PUT /api/workspace/credentials` | `{ apiKey? }` or `{ login?, password? }` | `{ ok: true, loginMasked }` |
| `DELETE /api/workspace/credentials` | — | `{ ok: true }` |
| `POST /api/cache/clear` | — | `{ removed, status: StatusResponse }` |

- `AgencyWorkspaceInfo`: `{ id, name, agencyName: string | null, budgetCap, cacheTtlHours, createdAt }`.
- `PATCH` validation: `name` 1–80 chars, `agencyName` ≤120 chars (empty clears), `budgetCap` 0–10,000 (`BAD_SETTINGS`), `cacheTtlHours` 1–720 (`BAD_SETTINGS`).
- `PUT` credentials normalizes input, tests it live against DataForSEO before saving, encrypts with AES-256-GCM (`QUERYFERN_ENCRYPTION_KEY`), stores masked login, invalidates account cache, audit-logs `credentials.updated`. Raw credentials are never returned. If the encryption key is missing/invalid the server fails to start (`ENCRYPTION_KEY_MISSING`/`ENCRYPTION_KEY_INVALID`) and decryption errors return `CREDENTIALS_DECRYPT_FAILED`.

### Scheduled refresh per project (admin only)

Each keyword list/project has its own independent schedule. Scheduled refresh runs inside the Agency server process (no external cron required). All routes require an admin session and CSRF header on mutations; `:id` is the project/list id in the session's workspace.

| Method & path | Body | Response |
|---|---|---|
| `GET /api/lists/:id/schedule` | — | `{ schedule: AgencyRefreshSchedule }` |
| `PATCH /api/lists/:id/schedule` | `{ enabled?, runsPerDay?, startHourUtc?, includeSerp?, locationCode?, languageCode? }` | `{ schedule: AgencyRefreshSchedule }` |
| `POST /api/lists/:id/schedule/run` | `{}` | `202 { "started": true }` (runs that project in background; returns `409 SCHEDULE_RUNNING` if already running) |

`AgencyRefreshSchedule` fields: `enabled` (default `false`), `runsPerDay` (`1` or `2`; default 1), `startHourUtc` (0–23 UTC, default 3; twice-daily runs 12 hours apart), `includeSerp` (default `true`), `locationCode` (default `2840`), `languageCode` (default `en`), `lastRunAt`, `lastStatus` (`idle | running | success | partial | skipped | failed`), `lastMessage`, `lastSummary` (or null), `nextRunAt` (ISO or null when disabled).

- A run refreshes **only that project** for the configured market: its keyword overviews in batches of 100 (via `refreshAllProjects` with `listIds: [projectId]`, including one SERP Competitors position check if the project has a tracked domain) and, when `includeSerp` is true, one **fast top-10 SERP preview snapshot** per unique keyword in that project (`GET /api/serp`-equivalent fast path, `refresh` true, cached up to 2h; full SERP reports with resolved links/backlinks stay on-demand). Projects with disabled schedules are never touched by other projects' runs.
- The due check runs about once a minute across all enabled project schedules; UTC slots are `startHourUtc` (and `startHourUtc + 12h` when `runsPerDay=2`). Changing a project's schedule arms its next future slot (does not fire immediately). `POST .../run` triggers an immediate paid run for that project (still subject to credentials/budget cap). Unknown/cross-workspace project id → `404 LIST_NOT_FOUND`.
- **Cost controls:** runs require configured workspace DataForSEO credentials (otherwise status `skipped`); the workspace monthly budget cap is checked before starting (`skipped` if already reached) and enforced per request by `server/dataforseo.ts` (remaining requests stop when hit). Exact costs are recorded in `usage_entries` and in `lastSummary.cost`; audit action `project.schedule.refresh_completed` records project id/name/status/counts/cost. Project schedule changes audit `project.schedule_updated`.
- `lastSummary` contains `projectId`, `projectName`, market, keyword counts, `overviewFetched`, `overviewMissing`, `positionsChecked`, `positionsFound`, `serpFetched`, `serpFailed`, `cost {overview,positions,serp,total}`, duration, failures (max 50) and warnings.
- Single-node design: the scheduler lives in the app process and assumes one Agency replica. Schedules are stored in `project_refresh_schedules` (migration 3, keyed by project/workspace; deleted with the project). On restart, interrupted `running` statuses are marked `failed`; the next slot continues normally.

### Team members (admin only)

All routes below return `403 ADMIN_ONLY` for editors. `AgencyMember`: `{ id, email, name, role: 'admin' | 'editor', mustChangePassword, disabled, createdAt, updatedAt, lastLoginAt: string | null }`.

| Method & path | Body | Response | Notes / errors |
|---|---|---|---|
| `GET /api/workspace/members` | — | `{ members: AgencyMember[] }` | Never includes password hashes. |
| `POST /api/workspace/members` | `{ email, name, role?: 'admin' \| 'editor', password? }` | `201 { user: AgencyMember, temporaryPassword: string \| null }`, `Cache-Control: no-store` | New user always starts with `mustChangePassword: true`. If `password` omitted/blank, server generates a 16-char temporary password and returns it once; if supplied, `temporaryPassword` is `null` (admin already knows it). Errors: `EMAIL_EXISTS` (409), `INVALID_EMAIL`, `INVALID_NAME`, `INVALID_ROLE`, `WEAK_PASSWORD` (password must be 12–200 chars). Audit `user.created`. |
| `POST /api/workspace/members/:id/reset-password` | `{ password? }` | `{ user, temporaryPassword: string \| null }`, `Cache-Control: no-store` | Sets `mustChangePassword: true`, clears failed login/lockout, revokes all target sessions, audit `user.password_reset`. Admin never sees old password. `404 USER_NOT_FOUND`. |
| `PATCH /api/workspace/members/:id` | `{ role?, disabled? }` | `{ user }` | Role change or disable revokes target sessions. Cannot disable/demote the last active admin (`400 LAST_ADMIN`). `404 USER_NOT_FOUND`, `400 INVALID_ROLE`. Audit `user.updated`. |
| `DELETE /api/workspace/members/:id` | — | `{ ok: true }` | Cascades sessions/memberships, nulls references. Cannot delete self (`400 CANNOT_DELETE_SELF`); cannot delete last active admin (`400 LAST_ADMIN`). Audit `user.deleted`. |

### Shared research/list routes in Agency

All shared endpoints listed above are available with these differences:

- Authenticated + workspace-scoped.
- `/api/status` returns workspace-scoped `auth`/`settings`/`usage`/`listsCount` and shared cache stats.
- `/api/settings/credentials`, `/api/settings/preferences` are **not registered**; use `/api/workspace*`.
- `/api/account` and `/api/cache/clear` are admin-only.
- All list routes operate only on the signed-in user's workspace; IDs from another workspace behave as not found.
- Live DataForSEO usage is recorded against `workspace_id` and `user_id`; budget cap checks use workspace monthly spend.

## Freelancer local reports endpoints

Implemented in `server/local-reports.ts` and wired only in the Freelancer server (`server/index.ts`). No accounts, share tokens, passwords, or expiry; snapshots are immutable and stored in `.data/reports.json`.

| Method & path | Body | Success response |
|---|---|---|
| `GET /api/reports` | — | `{ reports: LocalReportMetadata[] }` (newest first) |
| `POST /api/reports` | `CreateLocalReportInput` | `201 { report: LocalReportMetadata, snapshot: ReportSnapshot }` |
| `GET /api/reports/:id` | — | `{ report: LocalReportMetadata, snapshot: ReportSnapshot }` |
| `DELETE /api/reports/:id` | — | `{ ok: true }` |

`CreateLocalReportInput`: `{ projectId, title, location?, language?, sections?, keywordSelection?, notes?, branding?: { agencyName? }, refresh? }`. Validation and snapshot whitelist match Agency reports (`server/services/report-snapshot.ts`); `branding.agencyName` defaults to `Queryfern` (max 120 chars), `workspaceName` is `Freelancer`. `refresh: false` (default) is cache-only; `refresh: true` uses the regular budget-checked DataForSEO services and fails without creating a report if credentials/cap/network fail. `LocalReportMetadata`: `{ id, projectId, projectName, title, createdAt, dataAsOf, refreshed, sections, keywordCount, snapshotVersion }`. Missing IDs return `404 REPORT_NOT_FOUND`; snapshots are capped at the 200 newest entries. The SPA routes `/reports` (list), `/reports/:id` (standalone printable report) and the "Create report" action on `/lists/:id` use `src/components/ReportDocument.tsx` and Print / Save as PDF (`window.print()`).

## Agency workspace logo endpoints

| Method & path | Role | Body | Success response |
|---|---|---|---|
| `GET /api/workspace/logo` | any authenticated user | — | binary image (`Content-Type: image/png\|image/jpeg\|image/webp`, `Cache-Control: private, max-age=300`) |
| `PUT /api/workspace/logo` | **admin only** + CSRF | `{ "dataUrl": "data:image/png;base64,..." }` | `{ workspace: AgencyWorkspaceInfo }` |
| `DELETE /api/workspace/logo` | **admin only** + CSRF | — | `{ workspace: AgencyWorkspaceInfo }` |

- Accepted formats: PNG, JPEG, or WebP only (no SVG), verified by magic bytes and limited to **1 MB** decoded. Errors: `400 INVALID_LOGO_TYPE`, `400 INVALID_LOGO`, `400 LOGO_TOO_LARGE`; missing logo on `GET` returns `404 LOGO_NOT_FOUND`.
- Logo metadata is included in `/api/auth/me` (`workspace.hasLogo`, `workspace.logoUrl`) and `/api/workspace` (`workspace.hasLogo`, `logoUpdatedAt`, `logoUrl`); the URL includes `?v=<updatedAt>` for cache busting after replace.
- New Agency report snapshots include `branding.logoDataUrl` (data URL) when a logo exists at publish time; existing snapshots keep the branding captured when they were published. Audit actions: `workspace.logo_updated`, `workspace.logo_cleared`.
- In the UI the logo replaces the Queryfern mark in the Agency sidebar and appears in the `ReportDocument` header on public `/r/<token>` reports and Print / Save as PDF output; upload/replace/remove lives in **Settings → Workspace & branding** (admins only).

## Agency reports endpoints (`agency` branch)

Reports are implemented in `server/agency/reports.ts` and wired in `server/agency/app.ts`. Management routes require an authenticated session + CSRF header on mutations. Public routes are registered **before** the Agency auth middleware and require no session.

### Management routes (authenticated)

| Method & path | Role | Body / params | Success response |
|---|---|---|---|
| `GET /api/reports?projectId=` | admin, editor | optional `projectId` filter | `{ reports: ReportMetadata[] }` (workspace-scoped, newest first; includes any project in the workspace) |
| `POST /api/reports` | admin, editor | `CreateReportInput` (below) | `201 { report: ReportMetadata, shareUrl }`, `Cache-Control: no-store` |
| `GET /api/reports/:id` | admin, editor | — | `{ report: ReportMetadata, snapshot: ReportSnapshot }` (preview of the immutable snapshot) |
| `PATCH /api/reports/:id` | admin or report creator | `{ title?, expiresAt?, password? }` | `{ report: ReportMetadata }` |
| `POST /api/reports/:id/revoke` | admin or report creator | `{}` | `{ report: ReportMetadata }` (`status: "revoked"`) |
| `DELETE /api/reports/:id` | **admin only** | — | `{ ok: true }` (deletes report + its view history) |

`CreateReportInput`:

```json
{
  "projectId": "lst_…",
  "title": "Q1 SEO Keyword Report",
  "location": 2840,
  "language": "en",
  "sections": ["summary", "keywords", "positions", "notes"],
  "keywordSelection": ["seo tools", "keyword research"],
  "notes": "Focus on quick wins first.",
  "branding": { "agencyName": "Example SEO Studio" },
  "expiresAt": "2026-06-30T23:59:59.000Z",
  "password": "client-pass",
  "refresh": false,
  "supersedesReportId": null
}
```

- `projectId` must be a list/project in the caller's workspace; empty projects fail with `400 NO_KEYWORDS`.
- `title` required, 1–140 chars (`INVALID_REPORT_TITLE`). `notes` optional plain text up to 4000 chars (`INVALID_REPORT_NOTES`); rendered as plain text (no HTML/markdown injection).
- `location`/`language` use the same resolution as research endpoints (default US / `en`).
- `sections` defaults to `["summary","positions","keywords","notes"]` when a tracked domain exists (organic positions above the keyword table), otherwise `["summary","keywords","notes"]`. The array order is preserved and controls the render/PDF order of report sections; `positions` is removed automatically if the project has no tracked domain; at least one valid section is required (`INVALID_REPORT_SECTIONS`).
- `keywordSelection` optional subset of project keywords (case-insensitive, project order preserved); omitted = all keywords. Empty/invalid selection → `INVALID_KEYWORD_SELECTION`.
- `password` optional: non-empty must be 4–200 chars (`INVALID_REPORT_PASSWORD`); hashed with scrypt. Empty/null = unprotected.
- `expiresAt` optional ISO/date string in the future (`INVALID_REPORT_EXPIRY`); null/empty = no expiry.
- `branding.agencyName` optional ≤120 chars; falls back to workspace `agencyName` or workspace name.
- `refresh: false` (default) is **cache-only**: never calls DataForSEO; uses cached overview rows/positions where available and still lists keywords without cached metrics (with empty metrics and `dataAsOf: null`). `refresh: true` uses the regular paid, budget-checked services (`getBulkOverview` + `getListPositions` with refresh), charges workspace usage, and fails (e.g. `NO_CREDENTIALS`, `BUDGET_CAP`) without creating a report. Use `GET /api/projects/refresh/estimate?location=&language=&listIds=<projectId>` for a pre-publish estimate.
- `supersedesReportId` optional: must reference an existing report in the same workspace and same project (`INVALID_SUPERSEDES_REPORT`); publishing a new version never revokes the old link automatically.
- Each publish creates a new random share token (32 bytes base64url); only its SHA-256 hash and last-6-char `tokenHint` are stored. `shareUrl` is `${QUERYFERN_PUBLIC_URL || request origin}/r/<token>` and is returned **only once**.
- Snapshot version 1 payload (`ReportSnapshot`) includes `title`, `generatedAt`, `dataAsOf`, `refreshed`, `market` (`location {code,name,iso}` + `language {code,name}`), `sections`, `project {name,description,targetDomain}`, `branding {agencyName,workspaceName}`, `keywords` (explicit whitelist: keyword, volume, kd, cpc, competition, competitionLevel, intent, foreignIntents, trends, monthly, serpFeatures, coreKeyword, lastUpdated, lowTopBid, highTopBid, avgBacklinks, avgReferringDomains, avgMainDomainRank, trafficPotential), optional `positions {domain, items[{keyword,position}], foundCount, totalCount}`, and `notes`. It never contains costs, credentials, workspace/user/record IDs, emails, raw tokens, or data from other projects.
- `ReportMetadata`: `{ id, projectId, projectName, title, createdBy: { id, name } | null, tokenHint, passwordProtected, status: "active" | "revoked" | "expired", createdAt, publishedAt, expiresAt, revokedAt, viewCount, lastViewedAt, supersedesReportId, snapshotVersion }`. `status` is computed from `revokedAt` and `expiresAt`.
- `PATCH` updates only title, expiry, and password (never snapshot keyword data). Setting `password: null`/`""` clears protection; a non-empty password hashes a new one. Changing title also updates `snapshot.title`. `expiresAt: null`/`""` clears expiry. Extending an expired report's expiry makes the original link active again unless it was revoked. `404 REPORT_NOT_FOUND`; editor editing someone else's report → `403 REPORT_FORBIDDEN`.
- Editors can list/preview all workspace reports and manage (edit/revoke) only reports they created; admins can manage all and delete. Deleting or revoking requires a CSRF header. Audit actions: `report.published`, `report.updated`, `report.revoked`, `report.deleted` (no passwords/tokens in metadata).

### Public routes (no authentication)

| Method & path | Body | Response |
|---|---|---|
| `GET /api/public/reports/:token` | — | `{ passwordRequired: true }` or `{ passwordRequired: false, snapshot: ReportSnapshot }` |
| `POST /api/public/reports/:token/unlock` | `{ password: string }` | `{ passwordRequired: false, snapshot: ReportSnapshot }` |

- Any unknown, revoked, expired, or malformed token returns the same generic `404 { "error": "This report link is unavailable.", "code": "REPORT_UNAVAILABLE" }` with `Cache-Control: no-store`.
- For password-protected reports, `GET` returns only `{ passwordRequired: true }` (no snapshot/metadata leak). `POST .../unlock` verifies the scrypt hash; wrong/missing password → `401 REPORT_PASSWORD_INVALID`; unprotected reports return the snapshot for any unlock body.
- Every successful public snapshot response (direct GET for an unprotected report, or successful password unlock) records a `report_views` row and increments the management `viewCount`. `viewer_key` is a SHA-256 hash of report ID + UTC day + IP + user-agent; raw IPs are never stored. `Cache-Control: no-store` is set on all public report responses.
- The browser SPA route `GET /r/:token` serves the Agency frontend, which renders the read-only report document (KPI summary, keyword table, optional positions/notes, branding, print/save-as-PDF button and `@media print` styles). It shows a compact language selector, never the workspace shell, credentials, costs, or edit controls.

## Error code reference

### General and credentials

| Status | Code | Meaning |
|---|---|---|
| 400 | `BAD_SETTINGS` | Budget cap/cache TTL outside allowed range. |
| 400 | `INVALID_CREDENTIALS` | Missing/malformed API key or login/password input. |
| 401 | `NO_CREDENTIALS` | No DataForSEO credentials configured (`needsCredentials: true`). |
| 401 | `DFS_UNAUTHORIZED` | DataForSEO rejected credentials (`needsCredentials: true`). |
| 402 | `DFS_FORBIDDEN` | DataForSEO could not bill / plan restriction. |
| 402 | `BUDGET_CAP` | Workspace/local monthly budget cap reached. |
| 429 | `DFS_RATE_LIMIT` | DataForSEO rate limit. |
| 400 | `DFS_INVALID_FIELD` | DataForSEO task rejected a field. |
| 502 | `DFS_TASK_ERROR`, `DFS_NETWORK`, `DFS_BAD_RESPONSE`, `DFS_HTTP_ERROR`, `DFS_ACCOUNT_EMPTY` | Provider/network/response failures. |
| 404 | `NOT_FOUND` | Unknown `/api` endpoint. |
| 500 | `INTERNAL_ERROR` | Unexpected server error. |

### Research and lists

| Status | Code | Meaning |
|---|---|---|
| 400 | `EMPTY_KEYWORD`, `KEYWORD_TOO_LONG`, `BAD_KEYWORDS`, `TOO_MANY_KEYWORDS` | Invalid keyword input. |
| 404 | `KEYWORD_NOT_FOUND` | No keyword data for that market. |
| 400 | `BAD_LOCATION`, `BAD_LANGUAGE` | Unsupported market. |
| 400 | `BAD_IDEA_TYPE` | Unknown ideas report type. |
| 400 | `BAD_TARGET_URL` | Traffic potential URL invalid. |
| 400 | `NO_TARGET_DOMAIN`, `NO_KEYWORDS` | Positions/refresh prerequisite missing. |
| 400 | `NO_LISTS`, `NO_SELECTED_LISTS` | Refresh has nothing to refresh / selected IDs unknown. |
| 400 | `INVALID_LIST_NAME`, `INVALID_TARGET_DOMAIN`, `NO_KEYWORDS`, `LIST_LIMIT`, `NO_KEYWORD`, `INVALID_KEYWORD` | List mutation validation. |
| 404 | `LIST_NOT_FOUND`, `KEYWORD_NOT_FOUND` | Missing list/keyword (also cross-workspace in Agency). |
| 409 | `LIST_NAME_EXISTS`, `KEYWORD_EXISTS` | Duplicate name/keyword. |

### Agency auth and workspace

| Status | Code | Meaning |
|---|---|---|
| 400 | `INVALID_EMAIL`, `INVALID_NAME`, `INVALID_WORKSPACE_NAME`, `INVALID_AGENCY_NAME`, `INVALID_ROLE`, `WEAK_PASSWORD`, `INVALID_CURRENT_PASSWORD`, `PASSWORD_UNCHANGED` | Input/profile validation. |
| 400 | `LAST_ADMIN`, `CANNOT_DELETE_SELF` | Member safety guards. |
| 401 | `UNAUTHENTICATED`, `SESSION_EXPIRED`, `INVALID_CREDENTIALS` | Missing/expired session or bad login. |
| 403 | `CSRF_FAILED`, `ADMIN_ONLY`, `PASSWORD_CHANGE_REQUIRED`, `INVALID_SETUP_TOKEN`, `NO_WORKSPACE` | Authorization/guard failures. |
| 404 | `USER_NOT_FOUND`, `WORKSPACE_NOT_FOUND`, `LIST_NOT_FOUND`, `REPORT_NOT_FOUND` | Missing resource in the session's workspace (or local/Agency report ID missing, or unavailable public report token → `REPORT_UNAVAILABLE`). |
| 400 | `INVALID_REPORT_TITLE`, `INVALID_REPORT_NOTES`, `INVALID_REPORT_EXPIRY`, `INVALID_REPORT_PASSWORD`, `INVALID_REPORT_SECTIONS`, `INVALID_KEYWORD_SELECTION`, `INVALID_PROJECT`, `INVALID_SUPERSEDES_REPORT` | Report create/update validation. |
| 400 | `BAD_SCHEDULE` | Invalid scheduled-refresh field (runs per day must be 1 or 2; start hour 0–23; booleans must be true/false). |
| 409 | `SCHEDULE_RUNNING` | A scheduled refresh is already running for this project (`POST /api/lists/:id/schedule/run`). |
| 400/401 | `REPORT_PASSWORD_INVALID` (401), `REPORT_UNAVAILABLE` (404), `REPORT_SNAPSHOT_INVALID` (500), `REPORT_FORBIDDEN` (403) | Public unlock / report access errors. |
| 409 | `ALREADY_SETUP`, `EMAIL_EXISTS` | Setup already completed / duplicate email. |
| 429 | `ACCOUNT_LOCKED` | Login lockout active. |
| 429 | `RATE_LIMITED` | Per-IP rate limit exceeded (setup/login/public report endpoints); check `Retry-After` header. |
| 500 | `ENCRYPTION_KEY_MISSING`, `ENCRYPTION_KEY_INVALID`, `CREDENTIALS_DECRYPT_FAILED`, `USER_CREATE_FAILED` | Server crypto/state errors. |

### Audit log actions

Written by Agency code (best effort, never blocks the primary action): `workspace.setup`, `workspace.updated`, `credentials.updated`, `credentials.cleared`, `auth.login.success`, `auth.login.failed`, `auth.logout`, `auth.logout_all`, `auth.password.changed`, `user.created`, `user.password_reset`, `user.password_reset_cli`, `user.updated`, `user.deleted`, `project.created`, `project.updated`, `project.deleted`, `report.published`, `report.updated`, `report.revoked`, `report.deleted`, `workspace.imported` (CLI Freelancer import; metadata contains counts only, no credentials), `project.schedule_updated`, `project.schedule.refresh_completed` (project id/name/status/counts/cost only). Passwords/tokens are never written to metadata.

## DataForSEO endpoint map

| Feature | DataForSEO API v3 endpoint(s) |
|---|---|
| Keyword overview / bulk overview | `POST /v3/dataforseo_labs/google/keyword_overview/live` |
| Traffic potential | `POST /v3/dataforseo_labs/google/ranked_keywords/live` |
| Global volume + countries | `POST /v3/keywords_data/clickstream_data/global_search_volume/live` |
| Matching terms | `POST /v3/dataforseo_labs/google/keyword_suggestions/live` |
| Related terms | `POST /v3/dataforseo_labs/google/related_keywords/live` |
| Search suggestions | `POST /v3/keywords_data/google_ads/keywords_for_keywords/live`, `POST /v3/dataforseo_labs/google/bulk_keyword_difficulty/live`, `POST /v3/dataforseo_labs/google/search_intent/live` |
| SERP fast/full | `POST /v3/serp/google/organic/live/advanced` |
| SERP link metrics (full) | `POST /v3/backlinks/bulk_ranks/live`, `POST /v3/backlinks/bulk_backlinks/live` |
| List domain positions | `POST /v3/dataforseo_labs/google/serp_competitors/live` |
| Locations & languages | `GET /v3/dataforseo_labs/locations_and_languages` (free) |
| Account balance | `GET /v3/appendix/user_data` (free) |

Pricing displayed in estimates uses observed Labs pricing constants (`server/services/projects.ts`); actual `cost` values come from DataForSEO responses and are authoritative.
