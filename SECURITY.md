# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's private vulnerability reporting on this repository (or contact the maintainer through the GitHub profile listed on the repository) with:

- a description of the issue and its impact,
- steps to reproduce or a minimal proof of concept,
- the affected version or commit.

Never include real API keys, account passwords, or private keyword lists in a report. You should receive an acknowledgement within a few days, and a fix or mitigation plan once the report is reviewed.

## Scope and credentials

- **Queryfern Freelancer** runs locally and talks only to the DataForSEO API using credentials you provide. Credentials are stored in `.env` or `.data/settings.json` on your machine, are sent only to DataForSEO over HTTPS, and are never returned to the browser. `.env` and `.data/` are gitignored.
- **Queryfern Agency** is a self-hosted multi-user server. Workspace DataForSEO credentials are encrypted at rest with AES-256-GCM using `QUERYFERN_ENCRYPTION_KEY`, are never returned to any browser (only masked login/balance), and can only be managed by admins. User passwords are stored as scrypt hashes; sessions use HttpOnly cookies with per-session CSRF tokens; login has temporary lockout plus per-IP rate limits; workspace data is isolated by `workspace_id`; client report links are read-only immutable snapshots with no credentials/costs/internal data and optional password/expiry/revocation; responses send CSP/security headers (and HSTS on HTTPS). Report security issues involving these controls, authentication/authorization, CSRF, credential handling, workspace isolation, or report token handling.
- Agency deployment security depends on the operator: use HTTPS (Caddy or equivalent), set a unique `QUERYFERN_ENCRYPTION_KEY`, consider `QUERYFERN_SETUP_TOKEN`, keep the data volume private, back up the encryption key and database securely, and keep the host/packages updated. Never commit `.env`, `.data/`, or real production data.

If you believe a credential has been exposed, revoke it in the DataForSEO dashboard and save a new one in **Settings** or `.env` (Freelancer) or **Settings → DataForSEO connection** (Agency admin). If you believe an Agency encryption key or user session was exposed, rotate `QUERYFERN_ENCRYPTION_KEY` (re-enter workspace credentials), reset user passwords/admins via the Team settings or CLI, and revoke sessions.
