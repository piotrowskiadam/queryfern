# Queryfern product brief

## What Queryfern is

A local-first keyword research workspace powered by a user's own **DataForSEO** API credentials. Search a keyword, judge its opportunity, inspect the live Google SERP, explore keyword ideas, save the best terms into project lists, track a domain's organic positions, and export or copy clean tables — with every API request cached locally and its actual DataForSEO cost shown.

## Editions

### Queryfern Freelancer (available now)
For:
- solo SEO freelancers;
- small-business owners managing SEO for their own company;
- people who want to explore the full feature set locally with their own DataForSEO key before deploying the team edition in their company.

Properties: no accounts, no database, JSON `.data/`, local web app + Electron desktop packages for Linux, Windows, and macOS. Includes local report snapshots with print/save-as-PDF export and a self-contained web/API archive for lightweight self-hosting.

### Queryfern Agency (available now — self-hosted, Docker Compose)
For small SEO agencies and teams who need shared projects and accountability without turning clients into users.

Properties:
- self-hosted on your own server — VPS, dedicated server, home server/NAS, or any Docker-capable machine — with Docker Compose (copy `.env`, `docker compose up -d`, open URL, create owner account);
- nearly identical research, lists, tracking, refresh, export, and appearance features as Freelancer;
- accounts + roles: `admin` and `editor` only;
- admin manages the workspace, encrypted DataForSEO credentials, budget/cache settings, and members;
- admin creates users with **temporary passwords** (typed or generated, shown once), users must change them at first sign-in; admin can reset any user's password (revokes sessions) for troubleshooting;
- clients have **no accounts**: they receive read-only report links that serve immutable snapshots without costs, credentials, or internal workspace data;
- audit log for auth/admin/report/credential events;
- per-project scheduled refresh (opt-in 1×/2× daily UTC; keyword overviews, tracked-domain positions, optional fast SERP snapshots; budget-capped);
- hardening: CSP/security headers/HSTS, scrypt passwords, encrypted credentials, CSRF/session protections, per-IP rate limits for setup/login/public report endpoints.

## Personas and jobs to be done

| Persona | Main job | Success looks like |
|---|---|---|
| SEO freelancer | Qualify keywords and find quick wins for client content plans | Fast overview → ideas → SERP → save to project list → copy/export |
| Small-business owner | Understand what their market searches and where they rank | Track their domain per list, refresh costs clearly bounded, read cached results |
| Agency admin | Keep team productive without leaking credentials or overspending | Encrypted workspace key, budget cap, usage ledger, member management, password resets |
| Agency editor | Run research and deliver client reports | Shared workspace research, create projects, publish report link |
| Client (no account) | Read a report from their agency | Open `/r/<token>` read-only page, print/save PDF, no login/cost/credential exposure |

## Core workflows (must stay fast and obvious)

1. **Keyword overview** — volume + 12/24-month trend, KD gauge, traffic potential, global volume, CPC/competition, intent, SERP features, core keyword, top-10 link profile, top pages, PAA, keyword ideas preview.
2. **Keyword ideas** — Matching terms (Terms/Phrase), Related terms (depth 1–3), Search suggestions; filters, sorting, CSV, Copy as table.
3. **SERP overview** — top 10 with resolved publisher links, DR/PR/backlinks, estimated traffic/value, SERP features; tracked-domain highlight.
4. **Bulk overview** — up to 100 keywords in one sortable/filterable table.
5. **Projects/lists** — save keywords, unified comparison table, quick add/edit/remove drawer, optional tracked domain with organic top-100 position column, refresh all/selected with cost estimate.
6. **Monitoring** — refresh projects, cache-aware fetching, actual cost ledger, monthly budget cap. On Agency, admins can schedule automatic 1×/2× daily refreshes **per project** (keywords, tracked positions, optional fast SERP snapshots; UTC, opt-in, budget-capped).
7. **Reports** — turn any keyword list into an immutable summarized snapshot (KPI cards, reorderable sections with organic positions above the keyword table by default, notes, branding, print/PDF). Freelancer stores snapshots locally (`Reports` navigation + `/reports/:id` printable page); Agency publishes them as tokenized read-only links (public `/r/<token>` page with password/expiry/revoke/views). Both use cache-only snapshots by default with optional live refresh.

## Product principles and constraints

- **Cost transparency first.** Cache hits are free and clearly marked; live requests show actual DataForSEO cost; paid actions ask before spending; budget caps protect workspaces.
- **Local data ownership.** Credentials never go to the browser; keyword lists/cache live on the user's machine or their own Agency server.
- **No artificial friction.** Don't add extra screens when cached data can already render; lists open straight into the working table.
- **Calm, analytical craft.** Dense data without clutter; purposeful motion only; themes and reduced motion respected.
- **No client accounts.** Reports are shared as read-only snapshots; clients never access the internal API or trigger paid requests.
- **Freelancer stays lightweight.** Agency features live behind edition entry points so the local desktop build does not gain database/auth weight.

## Explicit non-goals (for now)

- No public sign-up, billing/subscription system, or multi-tenant SaaS onboarding.
- No client login/comment/approval workspace in the Agency MVP.
- No historical position charts yet. Agency workspace **scheduled refresh** (1×/2× daily UTC for keyword overviews, tracked positions, and optional fast SERP snapshots, bounded by budget cap) is implemented; other background jobs are out of scope for now.
- No server-side PDF rendering in report MVP (print stylesheet + browser Save as PDF first in both editions).
- Not yet fully native-reviewed translations: interface languages are English (source/default), Polish, Spanish, and Ukrainian; the latter three are **machine translations, not verified** and are labelled as such in the UI (`docs/I18N.md`). Detailed technical explanations may still fall back to English.

## Current status snapshot

- Freelancer v1.8.0 ships with Linux/Windows/macOS/web/source release assets; Agency v1.8.0 ships as a Docker image + Compose bundle pre-release. v1.8.0 adds Agency workspace logo upload (PNG/JPEG/WebP, up to 1 MB — shown in the sidebar and embedded in report snapshots/PDF), an automated Playwright E2E suite in CI (Freelancer local reports + i18n, Agency setup/logo/reports/schedule/editor restrictions), refreshed English README screenshots plus a 2×2 multilingual landing-screen grid, and inclusive self-hosted wording (VPS, dedicated server, home server/NAS, or any Docker-capable machine). v1.7.0 added Freelancer local report snapshots with Print / Save as PDF and completed UI translation coverage; v1.6.0 added per-project scheduled refresh, reports, i18n and security hardening.
- Agency edition is fully integrated on `main`: SQLite auth/session/CSRF/RBAC, temporary-password lifecycle, workspace/member/credential/usage APIs, encrypted credentials, workspace logo branding in the sidebar/reports, scoped research/lists/positions/refresh, client reports, per-project scheduled refresh, Docker/Compose + Caddy deployment, Freelancer `.data` import, SQLite backup/restore, CLI recovery, security hardening (CSP/headers/rate limits).

- Internationalization: English source + machine-translated Polish, Spanish, and Ukrainian UI with locale-aware number/date/currency formatting and a language selector in Appearance (Agency auth/public report pages and Freelancer's standalone local report page). UI coverage audit completed for the DataForSEO metric legend, chart/tooltips, hints, CSV headers, placeholders, and report views; native review of PL/ES/UK remains a follow-up.
- Agency delivery: Dockerfile + Compose/Caddy bundle + self-proxy compose file, GHCR multi-arch `agency-v*` pre-release workflow, Freelancer `.data` import CLI, SQLite online backup/restore scripts, and deployment guide (`docker/README.md`).
- Next milestones: native review of PL/ES/UK translations and optional follow-ups (invite emails/self-service reset, additional report sections, historical position charts). Automated browser E2E now runs in CI.
