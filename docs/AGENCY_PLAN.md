# Queryfern Agency — architecture and delivery plan

Status: proposed (planning only — no runtime code changed yet)  
Related editions: **Queryfern Freelancer** (current local-first app) and **Queryfern Agency** (self-hosted team edition)

## 1. Product split

| | **Queryfern Freelancer** | **Queryfern Agency** |
|---|---|---|
| Audience | Solo SEO freelancer / individual researcher | Small agency / team |
| Hosting | Local desktop app or local web server | Self-hosted Docker Compose on a VPS |
| Accounts | None (single local user) | `admin` and `editor` accounts |
| Storage | JSON files under `.data/` | SQLite by default (Postgres-ready schema), files for cache/branding |
| Client access | None | **Shareable read-only report links** — no client accounts |
| API credentials | Local `.env` / `.data/settings.json` | Encrypted per-workspace credentials on the server |
| Budget control | One local usage ledger + monthly cap | Per-workspace usage ledger + monthly cap + per-user attribution |
| Packaging | Existing Linux/Windows/macOS/AppImage/web/source releases | Multi-arch Docker image (`amd64`, `arm64`) + Compose bundle release asset |

The two editions share the React UI, `shared/` domain helpers, DataForSEO services, normalisers, and cache logic. They do **not** fork the repository; they are separate entry points/build targets over a shared core.

### Non-goals for the Agency MVP

- No client accounts, client login, comments, or approval workflows.
- No public sign-up / billing / subscriptions.
- No server-side PDF renderer in v1 (print-optimised report page + browser “Save as PDF” first; server PDF can be added later).
- No scheduled refreshes or position history yet (Phase 2).
- No Postgres requirement for the first release; SQLite is the supported default, with the data layer kept portable.

## 2. Roles and permissions

| Capability | Admin | Editor | Public report link |
|---|---:|---:|---:|
| View research/keyword data | ✓ | ✓ | — |
| Create/edit/delete projects and keywords | ✓ | ✓ | — |
| Load reactions / positions / refresh projects (paid API) | ✓ | ✓ | — |
| Create and publish reports | ✓ | ✓ | — |
| View/revoke all workspace reports | ✓ | own (or all if allowed) | — |
| View report link (token/password) | — | — | read-only |
| Manage workspace members/invites | ✓ | — | — |
| Manage DataForSEO credentials | ✓ | — | — |
| View full usage ledger and set budget cap | ✓ | own usage summary (optional) | — |

Rules:
- Only admins can read/update credentials, budget settings, members, and workspace-wide billing data.
- Clients **never** receive an account and cannot trigger paid actions; a report link only serves an immutable snapshot.
- Expensive actions remain protected by the existing cost-estimate/confirmation flow, now scoped to the workspace budget.
- All repository queries include `workspace_id`; cross-workspace access must return `404` (not `403`) to avoid leaking existence.

## 3. Data model (SQLite / SQL-ready)

IDs: UUID/ULID strings generated server-side. All timestamps are UTC ISO strings. SQLite runs with WAL mode and foreign keys enabled.

### `workspaces`

```sql
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

The first release supports one workspace per Agency installation; keeping `workspace_id` on every table makes multi-workspace instances a later step without migrations.

### `users` and `memberships`

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,       -- Argon2id encoded hash
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  disabled_at TEXT,
  last_login_at TEXT
);

CREATE TABLE memberships (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (workspace_id, user_id)
);
```

Optional follow-up: `invites` (`email`, `role`, `token_hash`, `invited_by`, `expires_at`, `accepted_at`) if email/invite-link flows are added. For MVP an admin can create editor accounts directly (email + temporary password requiring change on first login), or via CLI.

### `sessions`

```sql
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,   -- SHA-256 of the opaque cookie token
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT,
  ip_hash TEXT,
  user_agent TEXT
);
```

Cookie: `__Host-qf_session` (Secure, HttpOnly, SameSite=Lax, Path=/). Token is 32 random bytes; only its SHA-256 hash is stored. Logout deletes the row. Session expiry: 14 days, rotated on login and privilege changes.

### `workspace_settings` and `workspace_credentials`

```sql
CREATE TABLE workspace_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  budget_cap_usd REAL NOT NULL DEFAULT 0,
  cache_ttl_hours INTEGER NOT NULL DEFAULT 168,
  agency_name TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE workspace_credentials (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  login_masked TEXT,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL
);
```

- Credentials are encrypted server-side with AES-256-GCM using `QUERYFERN_ENCRYPTION_KEY` (32 random bytes, base64).
- Credentials are never returned by any API; only masked login + account balance are exposed.
- Losing the encryption key means re-entering the DataForSEO credentials (documented in the deploy guide).

### `projects` and `project_keywords`

The current “keyword list” becomes the Agency `project` domain object while shared UI may keep using list terminology where it reads naturally.

```sql
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_domain TEXT,
  default_location_code INTEGER,
  default_language_code TEXT,
  client_label TEXT,
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (workspace_id, name)
);

CREATE TABLE project_keywords (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  keyword TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  added_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (project_id, keyword)
);
```

Max 100 keywords per project is enforced in one transaction. The `default_location_code`/`default_language_code` fields are optional for MVP but make per-project markets possible without touching the credential/budget model later.

### `usage_entries`

```sql
CREATE TABLE usage_entries (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id),
  endpoint TEXT NOT NULL,
  label TEXT NOT NULL,
  cost_usd REAL NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_usage_workspace_month ON usage_entries (workspace_id, created_at);
```

Every live DataForSEO call records cost against the workspace (and initiating user). Cached responses record no cost, matching current behaviour. Monthly cap checks sum entries for the current UTC month before making live requests.

### `reports` and `report_views`

Each published report is an **immutable snapshot** with its own share token. “Publish new version” creates a new report row; the old link remains valid until revoked/expired (or is revoked manually).

```sql
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id),
  title TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,   -- SHA-256 of the URL token
  token_hint TEXT NOT NULL,          -- last 6 chars for admin UI only
  password_hash TEXT,                -- optional Argon2id hash
  branding_json TEXT,                -- agency name, optional logo asset reference
  snapshot_json TEXT NOT NULL,       -- versioned, whitelisted snapshot payload
  supersedes_report_id TEXT REFERENCES reports(id),
  created_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT,
  revoked_at TEXT
);

CREATE TABLE report_views (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  viewed_at TEXT NOT NULL,
  viewer_key TEXT                    -- optional daily HMAC(IP+UA), never raw IP
);
CREATE INDEX idx_report_views_report ON report_views (report_id, viewed_at);
```

`snapshot_json` is built server-side from a whitelist and must never include:
- DataForSEO credentials, masked login, or API request payloads;
- cost/usage data, cache internals, workspace IDs, user emails, or other projects’ data;
- raw redirect URLs unless explicitly chosen for a public report section.

Version the snapshot shape (`snapshot_version: 1`) so old report links keep rendering when the UI evolves.

### `audit_log` (recommended from MVP)

```sql
CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,              -- e.g. report.published, report.revoked, credentials.updated
  entity_type TEXT,
  entity_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);
```

### Cache strategy

- **Keyword/SERP overview cache** stays global/shared on the filesystem volume (`DATA_DIR/cache`): this data is public provider data and sharing it across editors avoids duplicate DataForSEO spend. Live fetches are still billed/recorded per workspace in `usage_entries`.
- **Tracked-domain positions cache** is scoped by `workspace_id` + `project_id` + market + keyword set in the DB/filesystem so one agency’s tracked domain data is not exposed to another workspace.
- **Favicons** remain in the shared filesystem cache.
- SQLite + local cache is single-node by design. Moving to multiple app replicas later requires Postgres + shared/object storage; explicitly out of scope for MVP but supported by the repository abstraction.

## 4. API surface

All `/api/*` routes are authenticated except `/api/health` and `/api/public/*`; mutations require a CSRF token header + same-origin `Origin` check.

### Auth and bootstrap
- `POST /api/setup` — first-run only, requires one-time `QUERYFERN_BOOTSTRAP_TOKEN` (or create admin via CLI); creates workspace + first admin; refuses once any user exists.
- `POST /api/auth/login` — rate-limited per IP+email; sets session cookie; generic error messages.
- `POST /api/auth/logout` — deletes session + clears cookie.
- `GET /api/auth/me` — current user, memberships, workspace, CSRF token, edition capabilities.
- `POST /api/auth/change-password` — requires current password.

### Workspace and members (admin)
- `GET/PATCH /api/workspace` — name, agency branding name, budget cap, cache TTL.
- `PUT/DELETE /api/workspace/credentials` — test against DataForSEO then store encrypted / disconnect.
- `GET /api/workspace/usage` — balance, monthly/total spend, recent entries.
- `GET/POST /api/workspace/members`, `PATCH/DELETE /api/workspace/members/:id` — create/disable editors, change roles (cannot remove the last admin).

### Projects/lists (shared with current UI)
- Keep existing shapes/routes as workspace-scoped equivalents:
  - `GET/POST /api/lists`, `GET/PATCH/DELETE /api/lists/:id`
  - `POST /api/lists/:id/keywords`, `POST /api/lists/:id/keywords/remove`, `PATCH /api/lists/:id/keywords`
  - `GET/POST /api/overview`, `/api/overview/bulk`, `/api/ideas`, `/api/serp`, `/api/global-volume`, `/api/traffic-potential`
  - `GET /api/lists/:id/positions`, `GET/POST /api/projects/refresh*`
- The Express handlers stay shared; storage/services receive a `RequestContext { workspaceId, userId }` instead of reading global `.data` state.

### Reports (admin/editor)
- `GET /api/reports?projectId=` — list published reports with status, expiry, view count, token hint.
- `POST /api/reports` — create/publish snapshot. Body: `projectId`, `title`, `sections` (`summary`, `keywords`, `positions`, `serp`, `notes`), optional `keywordSelection`, `notes`, `branding`, `expiresAt`, `password`, `refresh` (if true confirm cost first). Returns report metadata + one-time share URL.
- `GET /api/reports/:id` — admin preview/details, view stats.
- `PATCH /api/reports/:id` — title/expiry/password (not snapshot data).
- `POST /api/reports/:id/revoke` — revoke link immediately.
- `DELETE /api/reports/:id` — delete report record/views (admin).

### Public report API (no auth)
- `GET /r/:token` — SPA route for the public report page (served from the Agency frontend bundle).
- `GET /api/public/reports/:token` — returns sanitized snapshot for valid token; if password-protected returns `{ passwordRequired: true }` only.
- `POST /api/public/reports/:token/unlock` — verifies password, returns snapshot (or sets short-lived report-scoped cookie).
- All public responses use `Cache-Control: no-store`, strict rate limiting, and generic 404 for invalid/revoked/expired tokens.

### CSRF, headers, and cookies in Agency
- Session cookie: `__Host-qf_session; Secure; HttpOnly; SameSite=Lax; Path=/`.
- CSRF: per-session random token returned by `/api/auth/me`, sent as `X-CSRF-Token` on non-GET `/api/*` and public unlock requests; reject missing/mismatched token and cross-origin `Origin`.
- `helmet` security headers + strict CSP for the Agency frontend; `TRUST_PROXY=1` documented when behind Caddy/Nginx.
- Rate limits: login, setup, public report unlock/view; generic errors to prevent account/report enumeration.

## 5. Report snapshot flow

1. Editor opens a project → **Publish report**.
2. Builder chooses:
   - title and optional agency branding (name, logo already uploaded by admin; validate image type/size),
   - sections and keyword selection/filters,
   - optional notes/recommendations (rendered as plain text/markdown with sanitisation),
   - expiry and optional password.
3. Server shows/uses a cost estimate if refreshing missing data; generating a snapshot uses cached data when available, otherwise performs live DataForSEO calls charged to the workspace and recorded in `usage_entries`.
4. `POST /api/reports` stores the immutable snapshot + hashed token and returns the share URL **once** (the raw token is not stored).
5. Client opens `/r/<token>`:
   - read-only, mobile-friendly page: KPI summary, keyword table, tracked domain positions, optional SERP snapshot, notes, branding, “Data as of …”;
   - no API credentials, costs, internal notes, edit controls, or workspace navigation;
   - “Print / Save as PDF” uses a print stylesheet.
6. Every view adds a `report_views` row (atomic increment; optional hashed viewer key deduped daily).
7. Admin/editor can copy the link (while token is still recoverable only from the original publish dialog; otherwise create a new link/revoke), extend/change expiry/password, or revoke immediately. Expired/revoked links show a clean unavailable page and return 404 from the public API.

## 6. Code organisation

```
server/
  app.ts                       # createApp({ edition, stores, services, config })
  paths.ts, errors.ts, flags.ts
  services/                    # shared domain services (getOverview, getSerp, positions, projects)
  storage/
    types.ts                   # repository interfaces (Projects, Credentials, Usage, Cache, Users, Sessions, Reports...)
    freelancer/                # JSON-file implementations (current store.ts/config.ts/cache.ts)
    agency/                    # SQLite repositories + migrations
  routes/
    explorer.ts                # shared research/proxy routes (context-scoped)
    lists.ts                   # shared project/list routes
    auth.ts                    # agency only
    workspace.ts               # agency only
    reports.ts                 # agency report management
    public-reports.ts          # agency public token endpoints
  editions/
    freelancer.ts              # current local server entry (wires JSON stores, no auth)
    agency.ts                  # Docker/server entry (SQLite, auth, reports)
src/
  App.tsx                      # shared workspace UI
  components/ pages/ lib/      # shared research UI, motion, tables, etc.
  editions/
    freelancer/                # current local shell/settings wiring
    agency/                    # AuthProvider, login/setup/workspace/users/reports UI, public report page
  main.tsx                     # Freelancer entry (unchanged behaviour)
  agency-main.tsx              # Agency entry (build target)
docs/AGENCY_PLAN.md
```

Build/scripts:
- `npm run build` / `build:freelancer` → existing `dist/` for local web + Electron (unchanged).
- `npm run build:agency` → `dist-agency/` + server bundle for Docker.
- Shared routes/services are injected with repositories; no `allKeywordLists()` globals in Agency paths.
- Prefer explicit edition entry points over scattered runtime `if (agency)` checks; shared components receive capability/auth context.

## 7. Agency deployment (Docker Compose)

```
services:
  app:
    image: ghcr.io/piotrowskiadam/queryfern-agency:1.x.y
    environment:
      QUERYFERN_EDITION: agency
      QUERYFERN_DATA_DIR: /var/lib/queryfern
      QUERYFERN_PUBLIC_URL: https://seo.example.com
      QUERYFERN_ENCRYPTION_KEY: <32-byte base64>
      QUERYFERN_BOOTSTRAP_TOKEN: <one-time setup token>
      TRUST_PROXY: "1"
    volumes:
      - queryfern-data:/var/lib/queryfern
    healthcheck: /api/health
  caddy:
    image: caddy:2
    ports: ["80:80", "443:443"]
    volumes: caddy data/config
```

- Multi-stage Dockerfile: build frontend (Agency entry) + server, runtime `node:22-slim`, non-root user, migrations run on start (`drizzle-kit`/SQL migration runner) before listening.
- Volume contains SQLite DB, global keyword/SERP cache, favicons, uploaded branding assets.
- Backup/restore documented: `sqlite3 .backup` + archive of the data volume; verify restore in a test container.
- Release workflow addition (separate `release-agency.yml` or job in existing release workflow):
  - build and push `ghcr.io/piotrowskiadam/queryfern-agency:<version>` (`linux/amd64`, `linux/arm64`),
  - attach `queryfern-agency-<version>-compose.tar.gz` (compose file + `.env.example` + Caddyfile + migration notes) to the GitHub release,
  - Freelancer release pipeline remains untouched.
- Deployment guide: VPS prerequisites, DNS, firewall (80/443), generating encryption/bootstrap secrets, first admin setup, updating, backup/restore, logs.

## 8. Migration and import from Freelancer

- CLI command (and optional admin UI upload) `npm run agency:import -- /path/to/freelancer/.data`:
  - imports `lists.json` → projects + project_keywords, preserving names/descriptions/target domains/keywords/timestamps;
  - optionally imports DataForSEO credentials from `.env`/`settings.json` and encrypts them;
  - does not import local cache, recent searches, browser localStorage theme/motion preferences (those remain per browser; defaults apply).
- Import is idempotent by project name or explicit mapping; creates an audit entry.
- Freelancer data remains untouched.

## 9. Testing plan

- **Unit:** password hashing/verification, token generation/hashing, AES-GCM encrypt/decrypt, report snapshot whitelist/versioning, role guard helpers, expiry/password rules.
- **Integration (temp SQLite + Supertest/fetch against app):**
  - setup/bootstrap one-time guard, login/logout/session expiry, CSRF rejection, rate limit;
  - admin/editor permission matrix;
  - cross-workspace isolation on every project/keyword/usage/report query;
  - budget cap enforcement and per-workspace usage attribution;
  - report publish → public fetch → password unlock → revoke/expiry → 404/401; verify no sensitive fields in snapshot;
  - import from a Freelancer `.data` fixture.
- **E2E (Playwright):** first-run setup → login → invite/create editor → project research flow → publish report → open public `/r/<token>` logged out → verify read-only, no costs/keys → print view check → revoke link.
- **Freelancer regression:** existing 53 unit tests, build, desktop packaging and existing E2E paths remain unchanged.

## 10. Delivery order (PR-sized)

1. **PR 1 — foundation refactor:** storage interfaces; wrap current JSON stores behind Freelancer implementations; inject dependencies into Express app factory; no behaviour change; existing tests green.
2. **PR 2 — Agency persistence:** Drizzle/SQLite schema + migrations + repositories; credential encryption; unit/integration tests.
3. **PR 3 — Agency auth & server:** setup/login/session/CSRF/RBAC middleware, workspace/members/usage/credentials routes, `server/editions/agency.ts`, Dockerfile/compose skeleton, health endpoint.
4. **PR 4 — Agency frontend shell:** separate `agency-main.tsx` build, AuthProvider, login/setup, workspace switcher, team + credentials + budget settings, shared research UI wired to context.
5. **PR 5 — Reports backend:** snapshot builder, report create/list/revoke/password/expiry, public token API, view tracking, rate limits.
6. **PR 6 — Reports frontend:** report builder in project page, reports management list, public report page + print stylesheet.
7. **PR 7 — release & docs:** Agency Docker image workflow, compose bundle asset, deploy/backup/import docs, security hardening pass (headers, CSP, audit log review), optional invite emails/2FA later.

MVP cut line: after PR 6 (reports usable); PR 7 prepares public self-hosted distribution.

## 11. Open decisions to confirm before coding

- **Versioning:** keep one shared version number across editions (recommended initially: `Queryfern 1.5.0` release includes Agency Docker image + COMPOSE bundle) or use independent `agency-v*` tags later.
- **Report link stability:** default to immutable snapshots with new link per version (recommended) vs a stable link that always shows the latest version.
- **Branding assets:** agency name only in MVP vs logo upload (small validated PNG/SVG stored on data volume).
- **Editor report sharing:** allow editors to publish/revoke their own reports (recommended) or admin-only publishing.
- **Email/SMTP:** not needed for MVP if admin creates editor accounts and shares report links manually; required only for invites/password resets later.
