# Queryfern Agency — Docker Compose deployment

Self-host Queryfern Agency on your own server — a VPS, dedicated server, home server/NAS, or any machine running Docker — with Docker Compose. The bundle contains everything needed on the server: app image reference, bundled Caddy for automatic HTTPS, environment template, and backup/restore scripts. No Node.js or repository clone is required on the host.

## Requirements

- A Linux server (VPS, dedicated server, home server/NAS, or any Docker-capable machine) with **Docker Engine** and the **Docker Compose v2** plugin (`docker compose version`).
- A domain pointing at that server (an `A`/`AAAA` DNS record, or a local DNS/hostname for a LAN/NAS install) and inbound ports **80** and **443** open in the firewall (for bundled Caddy; or use the self-proxy compose file on any port).
- About 512 MB RAM / 1 GB disk free (SQLite + cache volume; images add a few hundred MB).

> **HTTPS:** Caddy obtains and renews Let's Encrypt certificates automatically for `QUERYFERN_DOMAIN`. Make sure DNS points at the server and ports 80/443 are open before starting. If you use your own Nginx/Traefik, use `docker-compose.self-proxy.yml` instead (see below).

## Quick start

```bash
# On the server
mkdir queryfern && cd queryfern
# Extract the compose bundle (from the GitHub release asset queryfern-agency-<version>-compose.tar.gz):
tar -xzf /path/to/queryfern-agency-<version>-compose.tar.gz --strip-components=1

cp .env.example .env
# Generate the required encryption key once and keep it somewhere safe:
openssl rand -base64 32
# Edit .env:
#   QUERYFERN_PUBLIC_URL=https://seo.example.com
#   QUERYFERN_DOMAIN=seo.example.com
#   QUERYFERN_ENCRYPTION_KEY=<paste generated key>
# Optional: QUERYFERN_SETUP_TOKEN=<random value> to guard first-run setup
nano .env

docker compose up -d
docker compose ps
```

Open `https://seo.example.com`. On first run you will see the **First-time setup** screen: create the workspace and owner admin account. The setup endpoint works only once; afterwards `/setup` is rejected with `409` and you sign in at the normal login screen.

Then as admin:

1. **Settings → DataForSEO connection**: paste and save your workspace DataForSEO API key (encrypted with `QUERYFERN_ENCRYPTION_KEY`).
2. **Settings → Team**: create editor/admin accounts. Temporary passwords are shown once and must be changed at first sign-in.
3. **Settings → Workspace & branding / Usage**: set agency name, budget cap, and cache lifetime.
4. Create keyword lists and use **Publish report** to create read-only client links (`/r/<token>`). Clients need no account.

Check logs and health:

```bash
docker compose logs -f app
docker compose ps         # app should be healthy
curl -fsS https://seo.example.com/api/health
```

## Environment variables (`.env`)

| Variable | Required | Purpose |
|---|---:|---|
| `QUERYFERN_PUBLIC_URL` | yes | Public HTTPS URL. Used to build report share links and secure cookie detection (`__Host-` cookie). |
| `QUERYFERN_DOMAIN` | yes (default compose) | Domain only for Caddy automatic HTTPS (e.g. `seo.example.com`). |
| `QUERYFERN_ENCRYPTION_KEY` | yes | 32 random bytes base64 (`openssl rand -base64 32`). Encrypts workspace DataForSEO credentials. **Keep it safe and backed up separately** — backups do not include it; losing it means re-entering workspace credentials. |
| `QUERYFERN_SETUP_TOKEN` | no | Optional guard for first-run `/setup`. |
| `QUERYFERN_SESSION_DAYS` | no | Session lifetime in days (default 14, max 90). |
| `QUERYFERN_VERSION` | no | Image tag (`latest` by default; pin e.g. `1.5.0` for controlled upgrades). |
| `QUERYFERN_APP_PORT` | no | Loopback port for `docker-compose.self-proxy.yml` (default 3000). |

Do not edit other variables inside `docker-compose.yml` unless you know what you are doing. `TRUST_PROXY=1` is set so cookies/secure detection work behind Caddy or your own proxy.

## Using your own reverse proxy (no Caddy)

If you already run Nginx, Traefik, or another reverse proxy with TLS:

```bash
cp .env.example .env
# set QUERYFERN_PUBLIC_URL, QUERYFERN_ENCRYPTION_KEY (QUERYFERN_DOMAIN can stay filled but is not used)
docker compose -f docker-compose.self-proxy.yml up -d
```

This starts only the app and binds it to **`127.0.0.1:${QUERYFERN_APP_PORT:-3000}`** on the host (not public). Point your proxy at `http://127.0.0.1:3000`, enable HTTPS, and forward the original `Host`/`X-Forwarded-*` headers. Example Nginx location:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;   # full SERP overviews can take up to ~2 minutes
}
```

> The bundled Caddyfile is not used in this mode. Commands below that use `docker compose` work with `-f docker-compose.self-proxy.yml` too; backup/restore scripts accept `QUERYFERN_COMPOSE_FILE=docker-compose.self-proxy.yml`.

## Scheduled refresh (optional)

Admins can enable **Schedule** on each keyword list/project individually (each project has its own independent schedule) to automatically refresh that project's keyword overviews, tracked-domain positions, and optional fast top-10 SERP snapshots once or twice a day (UTC). This runs inside the `app` container process — no external cron container is needed. Use **Run now** on a project to test it immediately (paid DataForSEO requests).

- The workspace monthly budget cap is enforced; a run is skipped if the cap is already reached, and remaining requests stop if it is hit mid-run.
- Exact costs appear in workspace usage and in the last-run summary card (and `docker compose logs -f app` shows scheduled refresh start/completion lines).
- Schedule runs only while the container is running; if the server is offline at the scheduled time, the next tick after it starts handles the next due slot. The scheduler assumes **one app replica** (do not scale `app` horizontally with this SQLite volume).
- Full SERP reports (resolved publisher links + backlinks) are not part of scheduled runs; those remain on-demand. Scheduled SERP data uses the fast Google top-10 preview cache.

## Persistent data and upgrades

State lives in the named volume **`queryfern-data`** mounted at `/var/lib/queryfern`:

- `agency.sqlite` (+ WAL/SHM) — workspace, users, sessions, projects, reports, usage, audit log
- `cache/` — shared DataForSEO response cache (free cache hits, safe to clear)
- `favicons/` — cached favicons

`docker compose down` does **not** delete the volume (do not run `docker compose down -v` unless you intend to wipe all data).

### Upgrade

```bash
# Always back up first:
./agency-backup.sh
# If you pin QUERYFERN_VERSION, update it in .env first. With `latest`, pull gets the newest release:
docker compose pull
docker compose up -d
docker compose logs -f app
```

Migrations run automatically on app startup before listening. Healthchecks keep `caddy` waiting for the app. To roll back, set `QUERYFERN_VERSION` to the previous version in `.env` and run `docker compose pull && docker compose up -d` (restore the pre-upgrade backup if a migration/state rollback is required).

## Backup and restore

The app image includes a CLI at `dist-server/cli.mjs`. The bundle ships two host-side helpers that use Docker Compose:

### Backup

```bash
./agency-backup.sh
# -> ./backups/queryfern-agency-<UTC-timestamp>.tar.gz
```

The script runs an online SQLite backup (`VACUUM INTO`) inside the container, copies the cache/favicons, and archives them on the host. It does not copy `.env`. Back up separately:

- `QUERYFERN_ENCRYPTION_KEY` (password manager / secure offline copy) — without it, restored credentials cannot be decrypted and must be re-entered.
- Your `.env` file (contains the encryption key and optional setup token).
- Optionally the `caddy-data` volume if you want to preserve certificates (Caddy can re-issue them).

### Restore

> Restore replaces the Agency database. Stop traffic if possible, and verify the archive path.

```bash
./agency-restore.sh backups/queryfern-agency-<timestamp>.tar.gz
# You will be asked to confirm; use --yes for non-interactive restore:
# ./agency-restore.sh backups/queryfern-agency-<timestamp>.tar.gz --yes
```

The script stops the `app` service, restores the SQLite database inside the `queryfern-data` volume with the CLI (which keeps the previous database as `agency.sqlite.before-restore-<timestamp>`), and starts the app again. Check `docker compose logs -f app` and open the site.

### Manual CLI commands (inside the app image)

```bash
# Backup to a directory inside the container/volume:
docker compose exec app node dist-server/cli.mjs backup /var/lib/queryfern/backup-$(date +%s)
# Temporary password reset for a locked-out user:
docker compose exec app node dist-server/cli.mjs reset-password owner@example.com
# Import keyword lists from a Freelancer .data directory mounted into the container (example):
docker compose run --rm -v /path/to/freelancer/.data:/import/freelancer:ro app node dist-server/cli.mjs import /import/freelancer --credentials
# Restore a SQLite backup file (server stopped):
docker compose stop app
docker compose run --rm --no-deps -v "$PWD/agency.sqlite:/restore/agency.sqlite:ro" app node dist-server/cli.mjs restore /restore/agency.sqlite --yes
docker compose up -d
```

`reset-password` prints a temporary password once to the terminal, sets `must_change_password = 1`, revokes all active sessions for that user, and writes an audit entry — it never logs passwords to app logs.

## Operations and troubleshooting

| Symptom | What to check |
|---|---|
| Caddy fails / no certificate | DNS `A`/`AAAA` for `QUERYFERN_DOMAIN` must point at the server; ports 80 and 443 (TCP, and 443/UDP for HTTP/3) must be open; check `docker compose logs caddy`. |
| `app` exits immediately | Usually missing/invalid `QUERYFERN_ENCRYPTION_KEY` (must be 32 bytes base64) or volume permission problem. Check `docker compose logs app`. |
| Login/session immediately expires | Ensure `QUERYFERN_PUBLIC_URL` is your real `https://` URL and you access the instance through that exact HTTPS domain (not raw IP/HTTP). |
| Report links show wrong domain | Set `QUERYFERN_PUBLIC_URL` to the public HTTPS URL and recreate/republish the report if needed. |
| DataForSEO errors (401/402) | Connect/update workspace credentials in Settings → DataForSEO connection (admin); check DataForSEO balance/plan. |
| Setup page says already configured | First-run setup already completed. Use login; recover an owner password via `reset-password` CLI if needed. |
| Full SERP takes ~2 minutes | Expected on first cache miss (DataForSEO resolves publisher links); cached up to 12h. |
| Volume permissions | Container runs as non-root `node` (UID 1000). Named volume is initialized with correct ownership by the image; if you switch to a bind mount, `chown -R 1000:1000` the host directory. |
| Forgot owner password / locked out | `docker compose exec app node dist-server/cli.mjs reset-password <email>`. |
| Need logs for support | `docker compose logs app --tail 200` (never paste credentials, `.env`, or private keyword data). |

## Security notes

- Put the instance behind HTTPS only; never expose the app directly on plain HTTP to the internet.
- Use a unique, long `QUERYFERN_ENCRYPTION_KEY`; store it separately from backups.
- Set `QUERYFERN_SETUP_TOKEN` if the server is reachable before you complete first-run setup.
- Add editors in Settings → Team; clients get read-only report links only (no client accounts).
- Public report links are bearer links with optional password and expiry; revoke old links from **Client reports** when finished.
- Keep Docker Engine, the Caddy image, and the Queryfern image updated; back up before upgrades.
