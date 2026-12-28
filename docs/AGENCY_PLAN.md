# Queryfern Agency — architecture and delivery plan

Status: MVP implemented and fully merged to `main` — backend/auth, frontend shell, client reports, i18n, per-project scheduled refresh, Docker/Compose delivery + GHCR workflow, Freelancer import, backups/restore, and security hardening (CSP/headers/rate limits) are done. Remaining follow-ups: automated browser E2E in CI and native review of PL/ES/UK translations. See §12 for current progress.  
Related editions: **Queryfern Freelancer** (current local-first app) and **Queryfern Agency** (self-hosted team edition)

## 1. Product split

| | **Queryfern Freelancer** | **Queryfern Agency** |
|---|---|---|
| Audience | Solo SEO freelancer / individual researcher | Small agency / team |
| Hosting | Local desktop app or local web server | Self-hosted Docker Compose on your own server (VPS, dedicated server, home server/NAS) |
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
- Historical position charts are not part of the MVP. Basic **scheduled refresh** of keyword overviews, tracked positions, and optional fast SERP previews (1×/2× daily UTC, opt-in, budget-capped) is implemented in the Agency scheduler.
- No Postgres requirement for the first release; SQLite is the supported default, with the data layer kept portable.

### Positioning and README messaging

**Freelancer** is the entry point for:
- solo SEO freelancers;
- small-business owners managing SEO for their own company;
- anyone who wants to learn the full Queryfern feature set locally with their own DataForSEO key before deploying the team edition in their company.

**Agency** is the self-hosted team edition for small agencies and teams:
- it has the same research workspace and features as Freelancer;
- it adds a server-side user layer: accounts, admin/editor roles, admin-managed users and passwords, encrypted workspace credentials, audit log;
- clients do **not** get accounts — they receive read-only report links;
- it is deployed on your own server (VPS, dedicated server, home server/NAS, etc.) with Docker Compose, with a first-run owner setup in the browser.

Draft README structure (kept on the `agency` branch until the edition ships):

```markdown
## Editions

| Edition | Who it's for | Where it runs |
| Freelancer (available now) | Solo freelancers, small-business owners managing their own SEO, and people exploring the full feature set locally before deploying Agency | Local desktop app or local web server. No account, no database; data stays in `.data/`. |
| Agency (available now, Docker Compose) | Small SEO agencies and teams | Self-hosted on your own server (VPS, dedicated server, home server/NAS, any Docker-capable machine) with Docker Compose. Same research features plus accounts, admin/editor roles, encrypted workspace credentials, per-project scheduled refresh, and shareable read-only client reports (no client accounts). |
```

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

### User lifecycle and admin troubleshooting

The admin is the workspace owner and troubleshooter. Password handling follows the standard temporary-credential pattern:

1. **First-run owner setup** — when the database has no users, the browser shows a one-time `/setup` wizard (email, name, password) that creates the workspace + first admin atomically. The endpoint refuses once a user exists. Optionally require `QUERYFERN_SETUP_TOKEN` from `.env` if the instance is reachable before setup completes; setup is rate-limited.
2. **Admin creates an editor** — in **Settings → Team**, the admin enters name, email, role, and either types an initial password or clicks **Generate password** (strong random value). The password is shown **once** with a copy button; the server stores only its Argon2id hash and sets `must_change_password = 1`. It should be treated as a temporary credential and shared through a secure channel (in-person, password manager, temporary message that is deleted afterwards).
3. **First login forces a change** — after login with a temporary password the UI redirects to `/change-password` and the API only allows `/api/auth/me`, logout, and password change until the user sets their own password. The new password is hashed, `must_change_password` becomes `0`, and all other sessions for that user are revoked.
4. **Admin password reset / troubleshooting** — an admin can reset any user’s password (set a new temporary password or generate one). The server hashes it, sets `must_change_password = 1`, **revokes all of that user’s sessions**, and writes an audit entry. The admin can never read an existing password; the old password stops working immediately.
5. **Enable / disable / role change** — disabling a user or changing their role revokes sessions immediately. An admin cannot disable, delete, or demote the last active admin, preventing accidental lockout.
6. **Self-service credentials** — users can change their own password (requires current password) and sign out of all sessions. Password policy: minimum 12 characters, Argon2id hashing, generic login errors, login rate limiting and temporary lockout after repeated failures.
7. **Emergency admin recovery** — a CLI command for locked-out owners: `docker compose exec app node server/cli.js reset-password <email>` generates a temporary admin password with `must_change_password = 1` and revokes sessions. This is the fallback when no admin can log in.
8. **Audit trail** — log `auth.login.success`, `auth.login.failed` (rate-limited summary), `auth.password.changed`, `user.created`, `user.password_reset`, `user.disabled`, `user.role_changed`, `report.published`, `report.revoked`, `credentials.updated` with actor, target and timestamp — never passwords or tokens.

Future option (not required for MVP): email invite links / self-service forgot-password using SMTP instead of admin-shared temporary passwords.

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
  must_change_password INTEGER NOT NULL DEFAULT 0,
  password_changed_at TEXT,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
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
- `POST /api/setup` — first-run only; creates workspace + first admin atomically; accepts optional `QUERYFERN_SETUP_TOKEN`; returns `409` once any user exists; rate-limited.
- `POST /api/auth/login` — rate-limited per IP+email with temporary lockout; sets session cookie; generic error messages; response includes `mustChangePassword` flag.
- `POST /api/auth/logout` — deletes session + clears cookie.
- `GET /api/auth/me` — current user, memberships, workspace, CSRF token, `mustChangePassword`, edition capabilities.
- `POST /api/auth/change-password` — requires current password; clears `must_change_password`; revokes other sessions.
- `POST /api/auth/logout-all` — revokes all sessions for the current user.

### Workspace and members (admin)
- `GET/PATCH /api/workspace` — name, agency branding name, budget cap, cache TTL.
- `PUT/DELETE /api/workspace/credentials` — test against DataForSEO then store encrypted / disconnect.
- `GET /api/workspace/usage` — balance, monthly/total spend, recent entries.
- `GET /api/workspace/members` — user list with status (`must_change_password`, disabled, last login), never password hashes.
- `POST /api/workspace/members` — create admin/editor with optional initial password (or server-generated temporary password); returns temporary password **once** with `Cache-Control: no-store`; sets `must_change_password = 1`.
- `POST /api/workspace/members/:id/reset-password` — admin sets/generates a new temporary password; sets `must_change_password = 1`; revokes target sessions; returns temporary password once; audit-logged.
- `PATCH /api/workspace/members/:id` — change role or enable/disable; revokes sessions; refuses removing/disabling/demoting the last active admin.
- `DELETE /api/workspace/members/:id` — delete non-last-admin user; revokes sessions; audit-logged.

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

Goal: installing Queryfern Agency on your own server should be simple — create a folder, edit `.env`, run `docker compose up -d`, open the URL, create the owner account in the browser, invite/create the team, done.

### Quick-start experience

```bash
# On the server with Docker + Docker Compose installed
mkdir queryfern && cd queryfern
# copy docker-compose.yml, Caddyfile, .env.example from the release bundle
cp .env.example .env
# set QUERYFERN_PUBLIC_URL, QUERYFERN_ENCRYPTION_KEY, optional QUERYFERN_SETUP_TOKEN
docker compose up -d
# open https://seo.example.com → first-run /setup creates the owner account
```

- Ship a **compose bundle** in the GitHub release (`queryfern-agency-<version>-compose.tar.gz`) with `docker-compose.yml`, `Caddyfile`, `.env.example`, `README` and backup script. No repo clone or Node.js install on the host required.
- Multi-stage Dockerfile: build Agency frontend + server, runtime `node:22-slim`, non-root user, migrations run automatically on startup before listening.
- Prebuilt multi-arch image on GHCR: `ghcr.io/piotrowskiadam/queryfern-agency:<version>` (`linux/amd64`, `linux/arm64`).
- First-run `/setup` creates the workspace and owner account atomically on a one-time owner account screen; once an admin exists the endpoint returns `409` and `/setup` redirects to `/login`.
- Optional HTTPS profile with bundled **Caddy** (automatic Let's Encrypt certificates); advanced users can put their own Nginx/Traefik in front and disable the profile.
- Persistent named volume `queryfern-data` at `/var/lib/queryfern` contains SQLite DB, global cache, favicons, branding files. All state survives `docker compose pull && docker compose up -d`.
- Healthcheck `GET /api/health` (unauthenticated, returns only `{ ok: true }`).
- Logs to stdout/stderr (`docker compose logs -f app`); container runs as non-root; graceful shutdown on SIGTERM.

### Compose shape

```yaml
services:
  app:
    image: ghcr.io/piotrowskiadam/queryfern-agency:1.x.y
    restart: unless-stopped
    environment:
      QUERYFERN_EDITION: agency
      QUERYFERN_DATA_DIR: /var/lib/queryfern
      QUERYFERN_PUBLIC_URL: ${QUERYFERN_PUBLIC_URL}
      QUERYFERN_ENCRYPTION_KEY: ${QUERYFERN_ENCRYPTION_KEY}
      QUERYFERN_SETUP_TOKEN: ${QUERYFERN_SETUP_TOKEN:-}
      TRUST_PROXY: "1"
    volumes:
      - queryfern-data:/var/lib/queryfern
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
      timeout: 5s
      retries: 3
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
      - caddy-config:/config
volumes:
  queryfern-data:
  caddy-data:
  caddy-config:
```

`.env.example` documents every required/optional value:
- `QUERYFERN_PUBLIC_URL` — public HTTPS URL used in report links, cookies and origin checks;
- `QUERYFERN_ENCRYPTION_KEY` — 32 random bytes base64 (`openssl rand -base64 32`); required to encrypt DataForSEO credentials; losing it means re-entering credentials;
- `QUERYFERN_SETUP_TOKEN` — optional one-time guard for `/setup` before the first owner exists;
- `QUERYFERN_SESSION_DAYS` — optional session lifetime (default 14);
- `TRUST_PROXY=1` when running behind Caddy/Nginx.

### Operations and troubleshooting

- **Upgrade:** `docker compose pull && docker compose up -d`; migrations run automatically; document backup-first step.
- **Backup/restore:** provide `scripts/agency-backup.sh` (SQLite online backup + archive data volume) and a documented restore procedure; test restore in CI or release checklist.
- **Password recovery:** `docker compose exec app node server/cli.js reset-password <email>` generates a temporary password with `must_change_password = 1`, revokes target sessions, prints it once to the terminal (never logs into app logs).
- **Health/readiness:** `/api/health` for Docker/Kubernetes healthchecks.
- **Release workflow:** extend release automation to build/push the multi-arch GHCR image and attach the compose bundle to the Agency release. Use a separate tag convention (`agency-v*`) or a dedicated job so Freelancer desktop releases on `main` are untouched.
- **Deployment guide:** server prerequisites (VPS, dedicated, home server/NAS), DNS, firewall (80/443), generating secrets, first-run setup, team management, reports, updating, backups, logs, troubleshooting (ports, DNS, Caddy, volume permissions).

## 8. Migration and import from Freelancer

- CLI command (and optional admin UI upload) `npm run agency:import -- /path/to/freelancer/.data`:
  - imports `lists.json` → projects + project_keywords, preserving names/descriptions/target domains/keywords/timestamps;
  - optionally imports DataForSEO credentials from `.env`/`settings.json` and encrypts them;
  - does not import local cache, recent searches, browser localStorage theme/motion preferences (those remain per browser; defaults apply).
- Import is idempotent by project name or explicit mapping; creates an audit entry.
- Freelancer data remains untouched.

## 9. Testing plan

- **Unit:** password hashing/verification, temporary-password generation, token generation/hashing, AES-GCM encrypt/decrypt, report snapshot whitelist/versioning, role guard helpers, expiry/password rules.
- **Integration (temp SQLite + Supertest/fetch against app):**
  - setup/bootstrap one-time guard, login/logout/session expiry, CSRF rejection, rate limit/lockout;
  - admin lifecycle: create user with temporary password → first login must-change → password change clears flag → admin reset revokes sessions → cannot remove/demote last admin; admin never sees password hashes;
  - admin/editor permission matrix;
  - cross-workspace isolation on every project/keyword/usage/report query;
  - budget cap enforcement and per-workspace usage attribution;
  - report publish → public fetch → password unlock → revoke/expiry → 404/401; verify no sensitive fields in snapshot;
  - import from a Freelancer `.data` fixture.
- **E2E (Playwright):** first-run setup owner → create editor with temporary password → forced password change on first login → admin password reset/session revocation → project research flow → publish report → open public `/r/<token>` logged out → verify read-only, no costs/keys → print view check → revoke link.
- **Freelancer regression:** existing 53 unit tests, build, desktop packaging and existing E2E paths remain unchanged.

## 10. Delivery order (PR-sized)

1. **PR 1 — foundation refactor:** storage interfaces; wrap current JSON stores behind Freelancer implementations; inject dependencies into Express app factory; no behaviour change; existing tests green.
2. **PR 2 — Agency persistence:** Drizzle/SQLite schema + migrations + repositories; credential encryption; unit/integration tests.
3. **PR 3 — Agency auth & server:** setup/login/session/CSRF/RBAC middleware, workspace/members/usage/credentials routes, `server/editions/agency.ts`, Dockerfile/compose skeleton, health endpoint.
4. **PR 4 — Agency frontend shell:** separate `agency-main.tsx` build, AuthProvider, first-run `/setup`, login/forced password change, workspace switcher, team management (create user with temporary password, reset password, disable/role changes), credentials + budget settings, shared research UI wired to context.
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

## 12. Implementation progress (`agency` branch)

Completed in the first backend foundation pass:

- **Shared runtime seams:** `server/context.ts` (AsyncLocalStorage request context) + `server/storage/types.ts` repository contracts; `server/store.ts` and `server/config.ts` are now context-aware facades with the existing JSON implementation preserved as the Freelancer fallback.
- **Express split:** shared route registration extracted into `server/app-core.ts`; Freelancer entry (`server/index.ts`) stays behaviourally unchanged; Agency entry is `server/agency/index.ts` / `createAgencyApp()`.
- **SQLite foundation:** `server/agency/db.ts` uses Node's built-in `node:sqlite` (Node 22.5+, no native dependency) with WAL mode, foreign keys, and a migration runner; schema includes workspaces, users, memberships, sessions, workspace settings/credentials, projects, project_keywords, usage_entries, reports, report_views, audit_log.
- **Crypto/auth:** AES-256-GCM credential encryption (`QUERYFERN_ENCRYPTION_KEY`), scrypt password hashing via `node:crypto` (OWASP-approved; Argon2id can be swapped later), opaque session cookies, CSRF protection, login lockout/rate limiting fields, forced temporary-password change, admin create/reset password, last-admin protection, session revocation, audit log entries.
- **Workspace API:** setup/status/login/logout/me/change-password/logout-all; admin workspace, credentials, usage, members; shared research/list/positions/refresh routes scoped via request context; `/api/projects/refresh` and tracked-domain APIs read workspace-scoped projects and record usage per workspace.
- **Troubleshooting CLI:** `npm run agency:reset-password -- <email>` generates a temporary password, sets `must_change_password = 1`, revokes sessions and prints the password once.
- **Tests:** 8 Agency integration tests (setup/token, temporary password flow, CSRF, admin reset/last-admin, lockout, workspace-scoped list CRUD, cross-workspace isolation, encrypted credentials/usage) alongside the existing 53 Freelancer tests.

Completed in the frontend shell pass:

- **Edition build target:** `src/main.tsx` dispatches to `src/freelancer-main.tsx` or `src/agency-main.tsx` using the build-time `__QUERYFERN_EDITION__` constant (`vite.config.ts`); `npm run build` keeps output in `dist/` and `npm run build:agency` outputs `dist-agency/`; `npm run dev:agency` runs both halves; added `src/lib/queryClient.ts` and `src/env.d.ts`.
- **Agency auth UI:** `src/agency/AuthProvider.tsx` bootstraps setup status/session, stores CSRF token for API mutations (`src/lib/api.ts` attaches `X-CSRF-Token` and dispatches `queryfern:unauthorized` on 401); `src/agency/AuthPages.tsx` provides first-run workspace/owner setup, login, and forced password change; `AgencyApp` gates the workspace on loading/error/setup/login/password-change states.
- **Role-aware workspace UI:** `AgencyAppShell` reuses shared research/list pages with workspace/role header and logout; `AgencySettingsPage` gives admins appearance + workspace/branding/budget/cache + encrypted DataForSEO connection + team management (add user with optional/generated one-time temporary password, reset password, role changes, disable, delete) + usage/spending controls + own account password; editors see appearance, workspace summary, and own account only. Shared `Sidebar` accepts `accountEnabled` so only admins query the account balance.
- **Frontend E2E smoke (manual Playwright):** first-run setup → owner creates editor → temporary password shown once → editor forced password change → editor restricted settings → admin reset password flow, run against `dist-agency` with a temp `QUERYFERN_DATA_DIR` and test encryption key.
- **Agent/contributor documentation:** added `AGENTS.md`, `ARCHITECTURE.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/API.md`, `docs/DEVELOPMENT.md`, `docs/FORKING.md`, `docs/README.md`, `CLAUDE.md`, `.github/copilot-instructions.md`, and `npm run docs:check` (also run in CI).

Completed in the reports + i18n pass:

- **Reports backend (`server/agency/reports.ts`):** immutable snapshot builder with explicit whitelist (`buildReportSnapshot`, `toSnapshotKeyword`), scrypt-hashed optional report password, hashed share token + hint (raw URL returned once), title/expiry/revoke/delete, view tracking with hashed viewer keys, audit events. Cache-only publish by default; `refresh: true` uses budget-checked, usage-recorded `getBulkOverview`/`getListPositions`. Public `GET /api/public/reports/:token` + `POST .../unlock` registered before auth with `Cache-Control: no-store` and generic `404 REPORT_UNAVAILABLE`. Routing matches the planned endpoint surface; tests added in `server/__tests__/agency-reports.test.ts`.
- **Reports frontend:** Publish report button/dialog on keyword lists (sections, market, keyword count, notes, expiry, optional password, live-refresh checkbox with estimate, one-time share link with copy/open), `/reports` management page (status, visibility, preview, edit settings, revoke, admin delete), read-only public `/r/<token>` page with password gate, report document (KPI summary, keyword table, positions, notes, branding), print/Save-as-PDF button and `@media print` CSS. Public page renders outside the Agency auth shell and never exposes workspace nav/credentials/costs.
- **i18n (`docs/I18N.md`):** English source + Polish/Spanish/Ukrainian dictionaries (marked `machine_translation_unverified`), `I18nProvider`, `LocaleSelect` in Settings → Appearance and on Agency auth/public report pages, locale-aware `Intl` number/currency/date/relative formatting, persisted `queryfern.locale.v1`, pre-paint `<html lang>` handling, placeholder-consistency tests. Core UI and Agency auth/settings/reports are translated; some deep technical explanations may still fall back to English.
- **Docs:** `docs/I18N.md`, updated `AGENTS.md`, `ARCHITECTURE.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/API.md`, `docs/DEVELOPMENT.md`, `docs/FORKING.md` (docs:check runs in CI).

Completed in the Docker delivery + import + backup pass:

- **Docker image (`docker/Dockerfile`):** multi-stage build; `npm run build:agency` + `npm run agency:build-server` (esbuild bundles `dist-server/agency.mjs`, `dist-server/cli.mjs`, fallback locations JSON); runtime `node:22-bookworm-slim`, `npm ci --omit=dev`, non-root `node`, `/var/lib/queryfern` volume, port 3000, healthcheck `/api/health`, `QUERYFERN_APP_VERSION` build arg, graceful SIGTERM/SIGINT shutdown in `server/agency/index.ts`.
- **Compose deployment:** `docker/docker-compose.yml` (app + bundled Caddy automatic HTTPS, persistent `queryfern-data` volume, healthcheck, `depends_on: service_healthy`), `docker/docker-compose.self-proxy.yml` (app only bound to `127.0.0.1:${QUERYFERN_APP_PORT:-3000}` for Nginx/Traefik), `docker/Caddyfile`, `docker/.env.example`, `docker/README.md` (VPS deploy, upgrades, backups, restore, password reset, troubleshooting), `.dockerignore`.
- **Backups / restore:** `server/agency/operations.ts` (`VACUUM INTO` online SQLite backup + cache/favicons copy/manifest; validation + restore keeping previous DB as `.before-restore-*`), CLI commands `backup` / `restore`, host scripts `scripts/agency-backup.sh` / `scripts/agency-restore.sh` using Docker Compose, documented in `docker/README.md`.
- **Freelancer import:** `server/agency/import.ts` (`npm run agency:import -- <data-dir> [--credentials] [--replace-credentials]`): imports lists → projects/keywords preserving names/descriptions/target domains/keywords/timestamps; idempotent by project name; optional credentials from `settings.json`/`.env` encrypted via workspace credentials; audit `workspace.imported`; source directory untouched; ignores cache. `server/__tests__/agency-import-operations.test.ts` covers import/idempotency/credentials/backup/restore.
- **Agency release workflow (`.github/workflows/agency-release.yml`):** triggered by `agency-v*` tags; builds/pushes multi-arch (`linux/amd64`, `linux/arm64`) `ghcr.io/piotrowskiadam/queryfern-agency:<version>` + `:latest` via buildx; builds `queryfern-agency-<version>-compose.tar.gz` via `scripts/agency-compose-bundle.sh`; publishes a GitHub **pre-release** (keeps Freelancer `/releases/latest` on desktop `v*` releases). CI also validates compose configs and builds the image on pushes/PRs.

Completed in the scheduled refresh pass:

- **Migration 3:** `project_refresh_schedules` table keyed by project/workspace (`enabled/runs_per_day/hour_utc/include_serp/location_code/language_code/set_at/last_run_at/last_status/last_message/last_summary_json/updated_at`, cascade on project delete). Migration 2 workspace-level schedule columns are superseded/unused.
- **Scheduler (`server/agency/scheduler.ts`):** in-process ticker started by `server/agency/index.ts` (minute interval; disable with `QUERYFERN_DISABLE_SCHEDULER=1`); independent per-project UTC slots once or twice daily; `runProjectScheduledRefresh` builds a synthetic workspace request context (`AsyncLocalStorage`), guards credentials + budget cap, calls `refreshAllProjects({ listIds: [projectId] })` (that project's overview batches + tracked-domain positions) and optional fast SERP previews (`getSerp` fast, refresh=true, full=false) for that project's unique keywords; persists per-project last status/message/summary and audit `project.schedule.refresh_completed`; interrupted `running` state marked failed on start. `POST /api/lists/:id/schedule/run` starts an immediate background run with per-project overlap guard.
- **Admin API + UI:** `GET/PATCH /api/lists/:id/schedule`, `POST /api/lists/:id/schedule/run`; **Schedule** button on each keyword list/project (admin) opening a modal (enable toggle, 1×/2× per day, UTC start hour, market picker, include-SERP toggle, cost warning, last/next run status, summary metrics + failures, Run now). Removed the earlier workspace-wide schedule panel from Settings so schedules are strictly per project.
- **Tests:** `server/__tests__/agency-scheduler.test.ts` (slot/due helpers, admin API/validation + skip without credentials, mocked successful run with 2 SERP snapshots + summary/cost/audit + due/no-rerun checks).

Completed in the security hardening + full merge pass:

- **Rate limiting (`server/agency/app.ts`):** in-memory fixed-window limiter (`createRateLimiter`) with `Retry-After` and `429 RATE_LIMITED` on setup (10/15min/IP), login (40/15min/IP; per-account lockout remains), public report views (180/5min/IP), and public report unlock attempts (20/15min/IP). Single-node design; limiter resets on restart.
- **Security headers:** CSP (`default-src 'self'`; scripts/styles allow inline for the pre-paint theme script and React inline styles; `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, and `Strict-Transport-Security` when HTTPS/public URL is configured.
- **Tests:** `server/__tests__/agency-hardening.test.ts` (headers/HSTS, limiter unit behavior, setup 429).
- **Full merge + release:** Agency branch fully merged into `main`; shared version `1.6.0`; Freelancer `v1.6.0` desktop/web/source release and Agency `agency-v1.6.0` Docker image + compose bundle pre-release.
- **1.7.0:** Freelancer local report snapshots with Print / Save as PDF (`/reports`, `/reports/:id`), shared `server/services/report-snapshot.ts` builder, completed UI translation coverage across PL/ES/UK (metric legend, chart, hints, CSV headers, placeholders, report views).
- **1.8.0:** Agency workspace logo upload (PNG/JPEG/WebP ≤1 MB, migration 4 workspace_settings logo columns; admin-only PUT/DELETE `/api/workspace/logo`, authenticated GET; sidebar replacement and report snapshot `branding.logoDataUrl` on public reports/PDF; audit actions). Automated Playwright E2E suite in `e2e/` + CI `e2e` job; refreshed English README screenshots/themes, hero and 2×2 multilingual landing-screen grid; broader self-hosted server wording.

Follow-ups: automated browser E2E suite in CI, native review of PL/ES/UK translations, optional invite email/self-service reset, branding logo upload, historical position charts.
