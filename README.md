<p align="center">
  <img src="docs/hero.png" alt="Queryfern — Find the keywords worth winning. Local keyword research workspace powered by DataForSEO." width="1080">
</p>

<h1 align="center">Queryfern</h1>
<p align="center"><strong>Find the keywords worth winning.</strong></p>

Queryfern is a keyword research workspace powered by your **DataForSEO** API credentials. Search a keyword to see its volume, difficulty, traffic potential, and 12-month trend, inspect the live Google SERP, explore hundreds of keyword ideas, save the winners to lists, and export everything to CSV. It runs as a local-first **Freelancer** app (no database, no account; local report snapshots with print/PDF export) or as the self-hosted **Agency** team edition with Docker Compose, accounts, encrypted workspace credentials and shareable read-only client reports.

## Editions

Queryfern is available in two editions that share the same keyword research workspace:

| Edition | Who it's for | Where it runs |
| --- | --- | --- |
| **Freelancer** (available now) | Solo SEO freelancers, small-business owners managing SEO for their own company, and anyone who wants to explore the full feature set locally with their own DataForSEO key before deploying Agency in their company. | Your desktop or a local web server — no accounts or database, data stays in local `.data/`. |
| **Agency** (available now — Docker Compose) | Small SEO agencies and teams. | Self-hosted on your own server — VPS, dedicated server, home server/NAS, or any Docker-capable machine running Docker Compose (multi-arch Docker image + compose bundle). Same research features plus login/user accounts (admin/editor), admin-managed temporary passwords, encrypted workspace credentials, custom agency logo in the sidebar and reports, audit log, per-project scheduled refresh, and shareable read-only client reports — no client accounts required. |

See [docs/AGENCY_PLAN.md](docs/AGENCY_PLAN.md) for the Agency architecture and delivery plan, and [`docker/README.md`](docker/README.md) for the Docker Compose deployment, backup/restore, upgrade and scheduled-refresh operations guide.

<p align="center">
  <a href="https://github.com/piotrowskiadam/queryfern/releases/latest"><strong>Download</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/piotrowskiadam/queryfern/issues">Report an issue</a>
  &nbsp;·&nbsp;
  <a href="https://app.dataforseo.com/api-access">DataForSEO API access</a>
  &nbsp;·&nbsp;
  <a href="LICENSE">MIT license</a>
</p>

<p align="center">
  <a href="https://ko-fi.com/B5Z022ZL32">
    <img src="https://storage.ko-fi.com/cdn/brandasset/v2/support_me_on_kofi_blue.png" alt="Support me on Ko-fi" height="36">
  </a>
</p>

## Highlights

- **Keyword overview** — search volume and 12/24-month trend, Keyword Difficulty gauge, traffic potential, global volume, CPC, paid competition, intent, SERP features, core keyword, top pages, and People Also Ask.
- **Ideas, SERPs, and bulk views** — Matching terms, Related terms, and Google Ads suggestions with filters, CSV export, and **Copy as table** (two columns — Keyword and Search volume, no header row) for pasting selected keywords straight into Sheets, Excel, or Docs; full keyword text wraps instead of being truncated, and every keyword table has resizable, reorderable columns saved locally; a live top-10 SERP overview with resolved links, rank/backlink metrics, estimated traffic, and favicons; bulk comparison for up to 100 keywords.
- **Keyword lists with domain tracking** — save keywords to lists (including a quick-add drawer), open straight into a live comparison table that reuses cached metrics, track your domain's organic position for every keyword, highlight your results in SERPs, and refresh all or selected projects with a cost estimate before anything is billed.
- **Client-ready reports** — turn any keyword list into an immutable, summarized report snapshot with KPI cards, keyword table, tracked positions, notes and branding, then review it and print/save it as a PDF. Freelancer stores report snapshots locally (`.data/reports.json`); Agency also publishes them as password-protected tokenized links.
- **Built for real API costs** — local file cache, actual per-request DataForSEO cost ledger, monthly budget cap, and confirmation prompts before paid requests. Credentials stay on your machine.
- **10 built-in themes** — five light and five dark palettes with instant switching, live preview, and per-mode memory. See [Themes & appearance](#themes--appearance).
- **Desktop app** — optional Electron shell for Linux, Windows, and macOS with a native window, installer/portable packages, and local data and credentials. See [Desktop app](#desktop-app-linux-windows--macos).
- **Interface languages** — English (default), Polish, Spanish, and Ukrainian with locale-aware numbers/dates/currency. Pick the language in **Settings → Appearance**; Polish, Spanish, and Ukrainian are machine translations and clearly marked as unverified until native review (see [`docs/I18N.md`](docs/I18N.md)).

![Keyword overview](docs/screenshots/overview.png)

<details>
<summary>More screenshots</summary>

**Landing page**

![Queryfern landing page](docs/screenshots/landing.png)

**Matching terms**

![Matching terms](docs/screenshots/matching.png)

**SERP overview**

![SERP overview](docs/screenshots/serp.png)

**Settings & usage**

![Settings](docs/screenshots/settings.png)

**Reports**

![Client-ready reports](docs/screenshots/reports.png)

**Printable report**

![Printable report](docs/screenshots/report.png)

</details>

---

## Multilingual support

Queryfern speaks **English** (default/source), **Polish**, **Spanish**, and **Ukrainian**. Pick a language in **Settings → Appearance** (or on Agency auth/public report pages and the Freelancer report view); the whole interface, charts, CSV headers, error states, and report pages update immediately, with locale-aware numbers, dates, currencies, difficulty labels, and search-intent labels (**Informacyjna / Komercyjna / Transakcyjna / Nawigacyjna** in Polish). Polish, Spanish, and Ukrainian are clearly marked as machine translations until native review — see [`docs/I18N.md`](docs/I18N.md).

![Queryfern multilingual support: landing, keyword overview, matching terms and settings in English, Polish, Spanish and Ukrainian](docs/screenshots/multilingual.png)

*4×4 grid — rows: Landing, Keyword overview, Matching terms, Settings; columns: English, Polski, Español, Українська.*

---

## Themes & appearance

Queryfern ships with **10 built-in themes — five light and five dark** — and every screen, chart, table, modal, and tooltip follows the active palette. Open **Settings → Appearance** to switch color mode and theme; each mode remembers its own selection, and the live preview updates instantly.

| Light | Dark |
| --- | --- |
| **Original Queryfern**<br><img src="docs/themes/original.png" alt="Original Queryfern theme" width="100%"> | **Original Queryfern Dark**<br><img src="docs/themes/queryfern-dark.png" alt="Original Queryfern Dark theme" width="100%"> |
| **Solarized Light**<br><img src="docs/themes/solarized-light.png" alt="Solarized Light theme" width="100%"> | **Dracula**<br><img src="docs/themes/dracula.png" alt="Dracula theme" width="100%"> |
| **GitHub Light**<br><img src="docs/themes/github-light.png" alt="GitHub Light theme" width="100%"> | **Monokai**<br><img src="docs/themes/monokai.png" alt="Monokai theme" width="100%"> |
| **Catppuccin Latte**<br><img src="docs/themes/catppuccin-latte.png" alt="Catppuccin Latte theme" width="100%"> | **Nord**<br><img src="docs/themes/nord.png" alt="Nord theme" width="100%"> |
| **Rosé Pine Dawn**<br><img src="docs/themes/rose-pine-dawn.png" alt="Rosé Pine Dawn theme" width="100%"> | **One Dark**<br><img src="docs/themes/one-dark.png" alt="One Dark theme" width="100%"> |

Details:

- **Original Queryfern** (warm paper, ink-green, and lime) and **Original Queryfern Dark** are the default brand palettes; the other eight are adaptations of their well-known palettes to Queryfern's interface tokens.
- **Color mode** — segmented Light / Dark switch; switching Light → Dark → Light returns you to the theme you last used in that mode.
- **Theme dropdown** — lists only the themes for the selected mode, with a live preview card showing sample metric tiles, accent buttons, and chips for the active palette.
- The choice is stored locally in `localStorage` (`queryfern.theme.v2`) and applied by an inline script in `index.html` before first paint, so there is no flash on reload. The desktop app stores it in its Chromium profile.
- Themes are implemented as CSS custom properties under `:root, [data-theme="original"]` and `[data-theme="…"]` blocks at the bottom of `src/index.css`. Components use semantic tokens (`ink`, `paper`, `surface`, `line`, `lime` primary accent, `coral`, `contrast`, `on-accent`, `elevated`, `row-hover`, danger/warning tokens, KD/intent palettes). Charts, gauge rings, sparklines, favicon placeholders, tooltips, modals, sidebar glows, skeleton loaders, scrollbars, native form controls (`color-scheme`), checkboxes, and selects all follow the active theme.
- The Settings page previews all tokens; the rest of the app updates instantly without a reload.
- **Reduce animation** — Settings → Appearance includes a **Reduce animation** toggle that pauses metric count-ups, chart draw-ins, and micro-interactions across the app. It follows your system `prefers-reduced-motion` setting by default, remembers an explicit choice locally (`localStorage` key `queryfern.reduceMotion.v1`), and is applied before first paint.

---

## Quick start

Requires **Node.js 22+**.

```bash
git clone https://github.com/piotrowskiadam/queryfern.git
cd queryfern
npm install

# Add your DataForSEO credentials
cp .env.example .env
# then edit .env — either paste a Base64 API key or login + password

npm run build
npm start
# → http://localhost:8787
```

For development with hot reload:

```bash
npm run dev
# web:    http://localhost:5173
# server: http://localhost:8787 (Vite proxies /api to it)
```

Other scripts:

```bash
npm test          # unit tests (Vitest)
npm run typecheck # TypeScript check
npm run build     # typecheck + production frontend build
```

A fresh clone starts with an empty `.data/` directory and makes no API requests until you search or load a report.

### Credentials

DataForSEO's REST API uses HTTP Basic auth built from your API **login** and **password**. A Base64 API key is simply `Base64(login:password)`. Queryfern accepts any of these:

| Method | Where to set it |
|---|---|
| Base64 API key | `DATAFORSEO_API_KEY` in `.env`, or **Settings → API key** |
| Raw `login:password` | `DATAFORSEO_API_KEY` in `.env`, or **Settings → API key** |
| Login + password separately | `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` in `.env`, or **Settings → Login + password** |

- Credentials saved in the UI are first tested against DataForSEO's account endpoint, then stored server-side in `.data/settings.json` (gitignored). A saved key overrides environment credentials until you disconnect it.
- Credentials never appear in API responses sent to the browser. The UI only ever shows a masked login (`so•••••@example.com`) and the account balance.
- **Never commit `.env` or `.data/`.** Both are already listed in `.gitignore`.

### Environment variables

| Variable | Purpose |
|---|---|
| `DATAFORSEO_API_KEY` | Base64 `login:password` key, or raw `login:password` |
| `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` | Alternative to `DATAFORSEO_API_KEY` |
| `PORT` | API/production server port (default `8787`) |
| `QUERYFERN_DATA_DIR` | Optional override for the `.data` directory |
| `QUERYFERN_ENV_FILE` | Optional path to a `.env` file to load (used by the desktop launcher) |
| `QUERYFERN_STATIC_DIR` | Optional path to the built frontend (`dist`) served by the API server |
| `QUERYFERN_HOST` | Optional bind host; the desktop app uses `127.0.0.1` |
| `QUERYFERN_MONTHLY_BUDGET_CAP` | Optional default monthly USD cap (`0` = no cap) |
| `QUERYFERN_CACHE_TTL_HOURS` | Optional default cache lifetime in hours (default `168`) |

### Desktop app (Linux, Windows & macOS)

Queryfern includes an optional Electron shell that runs the local Express server in-process and opens the UI in its own window. Prebuilt packages are attached to [GitHub Releases](https://github.com/piotrowskiadam/queryfern/releases):

| Platform | Release assets | Install |
| --- | --- | --- |
| Linux x64 | `queryfern_…_amd64.deb`, `queryfern-…-1.x86_64.rpm`, `queryfern-…-x86_64.AppImage`, `queryfern-…-linux-x64.tar.gz` | `sudo apt install ./queryfern_…_amd64.deb`, `sudo dnf install ./queryfern-…-1.x86_64.rpm`, or `chmod +x` and run the AppImage; deb/rpm add a `queryfern` command and app-grid entry. |
| Windows x64 | `Queryfern-Setup-….exe`, `queryfern-…-windows-x64.zip` | Run the installer (per-user install with Start Menu and Desktop shortcuts) or extract the portable zip and run `Queryfern.exe`. |
| macOS (Apple Silicon & Intel) | `Queryfern-…-macos-arm64.dmg`, `Queryfern-…-macos-x64.dmg`, and matching `.zip` builds | Open the DMG and drag **Queryfern** to Applications. |

Windows and macOS builds are **unsigned** (macOS builds are ad-hoc signed) to keep the releases free and open:

- **Windows:** SmartScreen may show “Windows protected your PC” — choose **More info → Run anyway**.
- **macOS:** On first launch, right-click **Queryfern.app → Open**, or run `xattr -dr com.apple.quarantine /Applications/Queryfern.app` if macOS says the app is damaged.

Connect your DataForSEO key in **Settings** on first launch. Cache, lists, and settings are stored in the platform's per-user app data folder, or pass `QUERYFERN_DATA_DIR` / `QUERYFERN_ENV_FILE` to share a specific `.data` and `.env`. A self-contained web/API server archive (`queryfern-…-web.tar.gz`, needs only Node.js 22+, run `node server.cjs`) and a source snapshot are also attached to every release.

#### Build and install locally (Linux)

To build and install the desktop app for the current Linux user:

```bash
npm run desktop:install
```

This builds the frontend, bundles the server with esbuild, packages an unpacked app into `release/Queryfern-linux-x64` with `@electron/packager`, and installs it under `~/.local/share/queryfern-app` with:

| Item | Default path |
|---|---|
| Installed app | `~/.local/share/queryfern-app/queryfern` |
| App-grid launcher | `~/.local/share/applications/queryfern.desktop` |
| Desktop shortcut | `~/Desktop/queryfern.desktop` |
| Icon | `~/.local/share/icons/hicolor/512x512/apps/queryfern.png` |
| Shared data | `<project>/.data` |
| Shared credentials | `<project>/.env` |

Launch it from **GNOME Activities** (search “Queryfern”) or double-click the **Queryfern** icon on the Desktop.

What the desktop wrapper does:

- Runs an Electron window (1440×940, min 1024×700) with the Queryfern icon, a minimal native menu (**File / Edit / View / Help**, plus the standard macOS app menu), and single-instance behavior (launching again focuses the existing window).
- Starts the bundled Queryfern Express server **in-process** on `127.0.0.1:8787`, or the next free port if 8787 is already in use (for example while `npm start` is also running). It waits for `/api/status` before showing the UI.
- Serves the production frontend from the app bundle (no browser tab, no external URLs loaded inside the shell). External links open in your default browser.
- Shares the project's `.data` folder and `.env` credentials through `QUERYFERN_DATA_DIR` and `QUERYFERN_ENV_FILE` in the Linux launcher, so keyword lists, cache, settings, and API credentials stay in sync with the web version. If launched directly without those variables, it falls back to Electron's per-user data directory.
- On Linux, uses `--no-sandbox`, disabled GPU/software-rasterizer, and `--disable-dev-shm-usage` for stability on VMs and setups without working GPU acceleration. All traffic stays on the local loopback interface.

Other desktop commands:

```bash
npm run desktop:prepare       # build frontend + bundle desktop/server.cjs only
npm run desktop:start         # run the Electron shell from the project (development)
npm run desktop:package       # prepare + package Linux x64 into release/Queryfern-linux-x64
npm run desktop:package:win   # prepare + package Windows x64
npm run desktop:package:mac   # prepare + package macOS arm64 and x64
```

Release packaging scripts live in `scripts/`: `build-release-artifacts.sh` (all Linux assets including web/source bundles), `package-linux.sh` (deb/rpm/AppImage), `package-windows.ps1` (NSIS installer + portable zip on Windows), and `package-macos.sh` (ad-hoc signed DMG/zip on macOS). The `Release` GitHub Actions workflow runs them on tag pushes and attaches everything to the GitHub release.

Notes:

- The packaged app is an unpacked Electron x64 build (Electron 45) and lives outside git in `release/`; `~/.local/share/queryfern-app` is a copy of it.
- If you move the project directory, re-run `npm run desktop:install` so the launcher points at the new `.data`/`.env` paths.
- `desktop:install` is optional. The web app works on Linux, macOS, and Windows with Node.js 22+.

---

## Documentation

The README covers installation and features; deeper references live in the repository and are written for contributors, fork authors, and coding agents:

| Document | What it covers |
|---|---|
| [`AGENTS.md`](AGENTS.md) | Canonical guide for coding agents: guardrails, commands, invariants, and where to change what. |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | System diagram, editions/branches, server and frontend modules, data flows, persistence, security, and release pipeline. |
| [`PRODUCT.md`](PRODUCT.md) | Product positioning, editions, personas, core workflows, and non-goals. |
| [`DESIGN.md`](DESIGN.md) | Visual system, design tokens, themes, components, motion rules, and accessibility floor. |
| [`docs/API.md`](docs/API.md) | HTTP endpoint reference, auth/CSRF rules, payload shapes, error codes, and DataForSEO endpoint map. |
| [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) | Local setup, environment variables, testing, how-to recipes, packaging, and debugging. |
| [`docs/FORKING.md`](docs/FORKING.md) | Fork/rebrand checklist, upstream sync, extension seams, and gotchas for fork authors. |
| [`GLOSSARY.md`](GLOSSARY.md) | Domain and codebase vocabulary. |
| [`docs/I18N.md`](docs/I18N.md) | Interface languages, translation workflow, locale-aware formatting, and machine-translation policy. |
| [`docker/README.md`](docker/README.md) | Agency self-hosted server deployment (VPS, dedicated server, home server/NAS, Docker-capable machine): Docker Compose + Caddy or self-proxy, environment variables, upgrades, backups/restores, CLI recovery. |
| [`docs/README.md`](docs/README.md) | Documentation index and ownership map. |
| [`docs/AGENCY_PLAN.md`](docs/AGENCY_PLAN.md) | Queryfern Agency design, delivery plan, and implementation progress. |

`CLAUDE.md` and `.github/copilot-instructions.md` point to `AGENTS.md` so different AI coding harnesses pick up the same context.

---

## Feature → DataForSEO mapping

| Queryfern feature | DataForSEO endpoint(s) | Notes |
|---|---|---|
| Keyword overview | `POST /v3/dataforseo_labs/google/keyword_overview/live` | Volume, CPC, competition, KD, intent, SERP features, top-10 average backlink profile, 12–24 months of monthly history |
| Traffic potential | `POST /v3/dataforseo_labs/google/ranked_keywords/live` | `metrics.organic.etv` for the #1 ranking page, filtered to its **top-10 ranking keywords** |
| Global volume & Volume by country | `POST /v3/keywords_data/clickstream_data/global_search_volume/live` | Clickstream worldwide estimate + country distribution. Loaded on demand, cached 30 days |
| Matching terms | `POST /v3/dataforseo_labs/google/keyword_suggestions/live` | `exact_match=false` = Terms match, `exact_match=true` = Phrase match, `ignore_synonyms=true` to collapse near-duplicates |
| Related terms | `POST /v3/dataforseo_labs/google/related_keywords/live` | Depth 1–3, `ignore_synonyms=true` |
| Search suggestions | `POST /v3/keywords_data/google_ads/keywords_for_keywords/live` + Labs `bulk_keyword_difficulty/live` + Labs `search_intent/live` | Top 100 suggestions by volume, enriched with KD and intent |
| SERP overview (fast preview) | `POST /v3/serp/google/organic/live/advanced` | Used for the Overview tab's top-3 pages and PAA. Google redirect links stay unresolved on this fast path |
| SERP overview (full report) | Same SERP endpoint with `resolve_goto_urls=true` + `POST /v3/backlinks/bulk_ranks/live` + `POST /v3/backlinks/bulk_backlinks/live` | Publisher URLs are resolved by DataForSEO; ranks and backlink counts are then fetched in two bulk calls |
| Bulk overview | `keyword_overview/live` with multiple keywords | One task for all uncached keywords, up to 100 in the UI |
| Locations & languages | `GET /v3/dataforseo_labs/locations_and_languages` | Fetched once and cached 7 days; a bundled 94-country list is the fallback |
| Account & balance | `GET /v3/appendix/user_data` | Free, cached in memory for 60 seconds |
| Keyword lists | Stored locally by Queryfern in `.data/lists.json` — not synced to DataForSEO. |
| List domain positions | `POST /v3/dataforseo_labs/google/serp_competitors/live` with the list's keywords (up to 200), filtered via `domain ilike %domain%`; organic positions only, subdomains merged, top 100. One request per list check. |
| Tracked-domain SERP highlight | The configured list domain is matched client-side against SERP hostnames (`domain` and any `*.domain` subdomain). The keyword page collects tracked domains from lists containing that keyword (and from an explicit `?target=` URL parameter). |
| Refresh all / selected projects | Server-side orchestration of `keyword_overview/live` in batches of up to 100 unique keywords + one `serp_competitors/live` request per list with a tracked domain, all with cache bypass. An optional `listIds` parameter limits the run to selected lists. `GET /api/projects/refresh/estimate` computes scope and cost first. |
| Appearance | Stored locally (`localStorage` key `queryfern.theme.v2`); each theme is a block of CSS custom properties on `<html data-theme="…">` that every Tailwind token references. No external theme assets or network requests. |
| Location flags | Flag emoji derived from the ISO country code bundled with DataForSEO locations; no image assets required. |

### Metric definitions & approximations

Some familiar keyword-research metrics do not map one-to-one to a DataForSEO field. Queryfern labels each substitute clearly in the UI and on the Settings page:

- **Traffic potential** uses DataForSEO ETV of the #1 page across its **top-10 ranking keywords** (capped to the returned keyword footprint). Other tools may count a larger keyword footprint.
- **Core keyword** uses DataForSEO's synonym clustering. When DataForSEO has no cluster, the UI shows “Not clustered”.
- **DR / PR** in the SERP table are DataForSEO Domain Rank and Page Rank scores on a **0–100** scale (`rank_scale=one_hundred`).
- **Estimated traffic** per SERP result is `volume × DataForSEO's CTR coefficient for that position` (×0.81 when paid ads are present). **Traffic value** multiplies that estimate by the keyword CPC. These estimate traffic **from this query only**, not the page's total organic traffic.
- **Search suggestions** are Google Ads keyword suggestions enriched with Labs KD + intent, not Google autocomplete.
- **Global volume / Volume by country** come from DataForSEO's clickstream dataset, so they can differ from Google Ads search volume.
- **SERP features** are the DataForSEO item types present on the page; some rich result types are not available for every keyword.

Not included (no direct equivalent in the endpoints used): paid-ads history, historical SERP-position charts, and true page-level total organic traffic. The 12/24-month volume chart uses monthly history returned by Keyword Overview.

---

## API cost guide

Costs below are what the DataForSEO account reported during development (December 2026, USD). DataForSEO pricing can change — every live request in Queryfern records and displays its **actual** cost.

| Action | Typical live cost | Cache lifetime |
|---|---|---|
| Keyword overview (single) | **$0.01212** | 7 days (configurable 1–720 h) |
| Bulk overview | **$0.01212 per uncached keyword** (+ task fee once per batch) | 7 days |
| Matching terms (300 ideas) | **~$0.048** | 7 days |
| Related terms (depth 2, ~56 items) | **~$0.019** | 7 days |
| Search suggestions (100 ideas) | **~$0.138** | 7 days |
| SERP fast preview (Overview tab) | **$0.004** | ≤ 2 h (or reused from full SERP cache) |
| Traffic potential | **~$0.012** | 7 days |
| SERP overview (full, resolved + link metrics) | **~$0.053** | ≤ 12 h |
| Global volume & by-country | **~$0.18** | 30 days |
| Domain-position check for a list | **~$0.01212** per check (one SERP Competitors request, independent of list size up to 100 keywords) | 7 days |
| Refresh all projects | **$0.012 per batch of up to 100 unique keywords + $0.00012 per unique keyword + ~$0.01212 per tracked list** — e.g. 10 unique keywords in 1 batch + 2 tracked lists ≈ **$0.037** | refreshed entries overwrite the cache |

How Queryfern protects your balance:

1. **Server-side file cache** under `.data/cache` — repeat requests cost $0 and show a green “cached” chip.
2. **Explicit confirmation** for refresh actions, bulk refreshes, global volume, full SERP refreshes, and loading metrics for a list.
3. **Cost previews** on paid buttons (e.g. “Load worldwide data · ~$0.18”, “up to $0.036 for this list”).
4. **Monthly budget cap** in Settings — blocks new live requests once tracked monthly spend reaches the cap; cached responses still work.
5. **Optional page-load estimate** — automatic overview fetch chains only run for the keyword you searched. The Overview tab loads the fast SERP snapshot and traffic potential automatically (about $0.02 incremental on a fresh keyword); the slow full SERP only loads when you open the SERP overview tab.

### Why the full SERP overview can take up to two minutes

Google wraps many organic result URLs in redirect links. Resolving all of them reliably requires DataForSEO's `resolve_goto_urls=true`, which took about 127 seconds for 10 results during testing. Queryfern therefore:

- tries a quick best-effort HTTP resolution for the first three preview links (some Google redirects resolve immediately; resolved destinations are cached for 30 days),
- shows a **fast snapshot** (top pages, PAA) from the $0.004 endpoint on the Overview tab, with a clear **“N publisher links hidden behind Google redirects”** banner and an **Unlock links** button whenever redirects remain,
- loads the **fully resolved SERP + link metrics** when you click **Unlock links** or open the SERP overview tab, showing a progress screen with a timer, and
- caches the result for up to 12 hours so it's instant afterwards. Resolved links then replace the hidden ones in both the Overview preview and the SERP overview.

Switching tabs does not cancel the in-flight full SERP request on the server; the result is cached when it completes. Clicking a locked title in the Overview preview triggers the same unlock flow. The browser client and API both accept `full=true` and `full=1` (and the same for refresh flags).

---

## Architecture

```
queryfern/
├── server/                     Express API + DataForSEO proxy (TypeScript, run with tsx)
│   ├── index.ts                Routes, error handling, production static hosting
│   ├── config.ts               Credential sources, normalisation, masking, settings
│   ├── dataforseo.ts           Authenticated DataForSEO client + usage ledger + budget guard
│   ├── cache.ts                File cache with per-namespace TTLs and "refresh" bypass
│   ├── store.ts                Saved lists, JSON persistence, usage summary
│   ├── locations.ts            Labs locations/languages with bundled fallback
│   ├── normalize.ts            Pure normalisers for keyword payloads, SERP helpers
│   ├── services/explorer.ts    Overview, bulk overview, ideas, SERP, traffic potential, global volume
│   ├── data/locations-fallback.json
│   └── __tests__/              Vitest unit tests
├── shared/                     Types and CTR/ETV helpers used by both server and client
├── src/                        React 19 + Vite + Tailwind CSS v4 frontend
│   ├── pages/                  Landing, keyword research tabs, Bulk overview, Lists, Settings
│   ├── components/             Tables, filters, charts, search, location picker, modals, toasts
│   └── lib/                    API client, formatting, CSV export, query hooks, recent searches
├── desktop/                    Optional Electron wrapper and Linux installer
├── docs/screenshots/
├── .data/                      Local runtime state (gitignored): cache, lists, usage, saved key
├── .env                        Local credentials (gitignored)
└── dist/                       Production frontend build (gitignored)
```

- **Frontend:** React 19, React Router 7, TanStack Query 5, Recharts, Lucide icons, Tailwind CSS 4, bundled Geist + Bricolage Grotesque (Fontsource) so no external font/CDN requests are needed.
- **Backend:** Node 22, Express 5, native `fetch`, file-based cache/JSON storage, TypeScript via `tsx`.
- **No database required.** All state is local under `.data/`.

For full module responsibilities, request flows, cache/storage details, and the Agency edition architecture, see [ARCHITECTURE.md](ARCHITECTURE.md).

### Caching & refresh semantics

- Cache files are keyed by namespace + canonical parameters (keyword, location, language, options) and store `{ cachedAt, value }`.
- Responses include `cached`, `cachedAt`, and `cost` (actual cost of that request; `0` when cached).
- Every report has a refresh button. Refreshing confirms the estimated charge, bypasses the cache, records the new cost, and overwrites the cached entry.
- **Settings → Clear local cache** removes cached API responses. It never deletes lists, recent searches, or settings.

### Lists

- Stored in `.data/lists.json`; max 100 keywords per list; duplicates are ignored case-insensitively.
- Adding keywords from a table does **not** fetch metrics — it just saves the strings.
- Opening a list shows the keyword comparison table immediately: cached overview metrics (and tracked-domain positions) are reused for free, and only missing or uncached data is fetched from DataForSEO. There is no separate “load metrics” screen.
- **Manage keywords** opens a drawer where you can paste or type new keywords, rename existing ones inline, and remove them without leaving the list; duplicates are skipped and the table updates automatically. Removing or renaming a keyword updates the table immediately while reusing cached metrics where possible.

#### Refresh all or selected projects

Use **Refresh all projects** in the All lists header (or the refresh icon beside the “Keyword lists” heading in the sidebar) to fetch new data for every saved keyword across every list, and re-check positions for every list with a tracked domain.

On the All lists page you can also tick the checkboxes next to one or more lists (or use the header checkbox to select all). Once a selection is active, a **Refresh selected** button appears next to **Refresh all projects** and runs the same estimate → confirm → progress → result flow for just the selected projects, including only their unique keywords and tracked-domain position checks.

1. A confirmation dialog shows the **market** (changeable with the same flag-aware location picker), number of active projects, unique keywords, position checks, and an **estimated cost** with a per-project breakdown. The estimate uses observed DataForSEO pricing: batches of up to 100 unique keywords (`$0.012` task fee + `$0.00012` per keyword) plus one SERP Competitors request per tracked list (`~$0.01212`).
2. Nothing is billed until you press the primary **Refresh …** button. While it runs, the dialog shows a timer and the list of position checks.
3. On completion it reports the **actual** DataForSEO cost, freshly fetched keyword count, position checks completed/found, and per-project results. Partial failures (for example a budget cap or a plan restriction on one step) are listed without hiding the successful steps.
4. The run bypasses the cache for every included keyword and position check and overwrites those cache entries. Projects whose keyword-metrics step completed are marked as updated, so “Updated … ago” in All lists reflects the refresh. Open a project to view the fresh data from cache at no extra cost.
5. The button is also available from the sidebar on any page via `/lists?refresh=all`.

#### Tracking your domain on a list

Each list stores one optional **tracked domain** (bare domain or full URL — protocol, `www.` and paths are stripped automatically; subdomains count as the same site).

- Configure it in three places: the **“Track your domain on this list”** strip on the list page (quick add, change, stop tracking), the **Edit** dialog, or the **New list** dialog.
- With a tracked domain set, opening a list (or updating its keywords) runs the bulk overview and one **SERP Competitors** request for your domain (about $0.012 extra, cached 7 days). Both are cached locally and reused until they expire or you refresh.
- The list table gains a **Position** column: `#1`–`#3` (lime), `#4`–`#10` (dark), `#11`–`#20` (amber), `#21+` (muted) or `—` when the domain is not in the top 100 organic results. Hovering a badge shows the exact domain and scope, and a status strip above the table summarises how many keywords the domain ranks for.
- The Overview **Top-ranking pages** preview and the **SERP overview** table highlight matching results with a lime **Your domain** badge and row accent. SERP overview also shows a “Tracked domain” strip with the current position (e.g. `example.com · Position #2`).
- On a keyword page, tracked domains come from any list containing that keyword (plus an optional `?target=domain` parameter set when navigating from a list), so highlighting also works when the keyword is reopened from recent searches or search.
- Positions are domain-level (SERP Competitors reports domain positions, not deep-link URLs), organic only, top 100, and market/language dependent like every other metric.
- Lists with a tracked domain use that site's **favicon as their folder icon** in the All lists view and in the sidebar's keyword-lists section; lists without a domain keep the generic folder icon. Icons come from the same local `/api/favicon` cache and fall back to a letter tile when unavailable.

---

## Development & testing

```bash
npm run typecheck
npm run docs:check
npm test
npm run build
```

78 Vitest tests (53 Freelancer unit tests + 4 i18n tests + 21 Agency integration/CLI tests) cover:

- DataForSEO keyword payload normalisation, null tolerance, monthly ordering/deduplication
- related-keyword unwrapping, question detection, PAA/related-search extraction
- domain/URL helpers and Google redirect detection
- CTR/ETV estimate math (positions, ads discount, null handling)
- keyword filter logic (volume, KD, CPC, intent, include/exclude, SERP feature, questions-only), active filter counting, bulk input parsing, summary statistics
- credential normalisation, masking, and error cases
- query-string flag parsing (`full=true` / `full=1`, refresh flags) used by the browser client and hand-written URLs
- favicon hostname validation and image magic-byte sniffing (PNG/ICO/GIF/JPEG/WebP/SVG, rejecting HTML error pages)
- tracked-domain normalisation and hostname matching (www/subdomains, lookalike-domain rejection)
- SERP Competitors position extraction (subdomain merging, best-position selection, malformed values, lookalike domains)
- Refresh-all-projects scope/cost planning (deduplication, batches of 100, tracked-list position checks, empty lists) and server orchestration with mocked DataForSEO services (success, partial failure, no lists/keywords)
- Interface localization metadata (EN source, PL/ES/UK machine-translated-unverified), English fallback and placeholder interpolation, and placeholder consistency across translation dictionaries
- Agency integration tests through `createAgencyApp` with in-memory SQLite: one-time setup/setup token, temporary-password lifecycle and forced password change, CSRF rejection, admin password reset and last-admin protection, login lockout, workspace-scoped list CRUD, cross-workspace isolation, encrypted workspace credentials and usage attribution
- Agency report tests: immutable cached snapshots and public data whitelist, password unlock, view counting, update/clear password, revoke/expiry, permissions, keyword selection/section validation, and workspace isolation
- Agency import and operations tests: Freelancer `.data` import (timestamps/target domains/credentials/audit/idempotency), SQLite online backup with cache/favicons, restore with previous-DB preservation, and invalid-backup validation
- Agency scheduled refresh tests: UTC slot/due calculation for 1×/2× daily schedules, per-project admin API validation and skip-without-credentials behavior, mocked project-scoped run (overviews + positions + fast SERP snapshots, cost summary, audit, no duplicate runs, and isolation from other projects)
- Agency security hardening tests: CSP/security headers + HSTS, rate-limiter window/retry behavior, and 429 `RATE_LIMITED` on repeated setup attempts

Tests are offline: DataForSEO requests are mocked and no real credentials are needed. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor workflow and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for setup, recipes, and testing details. Coding agents should start with [`AGENTS.md`](AGENTS.md).

---

## Privacy & security

- API credentials are stored only on the local server (`.env` or `.data/settings.json` in Freelancer; encrypted workspace credentials in Agency) and are sent only to DataForSEO over HTTPS. They are never returned to the browser.
- Keyword lists, cached reports, settings, and usage history live in `.data/` on your machine in Freelancer (SQLite + shared cache/favicons on the Agency data volume). There is no telemetry, analytics, or cloud sync.
- `.env` and `.data/` are gitignored. Do not commit real credentials, personal keyword lists, or cache files.
- To report a vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| “Connect your DataForSEO API key” or 401 | Open **Settings** and paste a key, or check `.env`. Queryfern tests credentials before saving. |
| “DataForSEO could not bill this request” | Check your DataForSEO balance/plan. Some endpoints (Backlinks bulk rank/backlinks, Clickstream global volume, SERP advanced) may require specific plan access. |
| Monthly budget cap reached | Raise the cap in **Settings → Spending guardrails**, set it to 0/empty to disable, or wait for the next UTC month. Cached reports remain available. |
| SERP overview is taking a long time | First load of the fully resolved SERP can take up to about two minutes. Leave the tab open or come back later — it is cached for 12h. |
| Keyword not found | Very rare or misspelled queries may be absent from DataForSEO's database. Try a shorter seed or another market. |
| **Volume by country** unavailable | The Clickstream Global Search Volume endpoint may not be enabled for your DataForSEO plan; other features continue to work. |
| Stale data | Use the refresh button on the relevant report (confirms cost first), or clear the local cache in Settings. |
| Port already in use | Set `PORT` in `.env` (server) and update the Vite proxy target if using `npm run dev`. |

---

## Contributing

Bug reports, feature suggestions, and focused pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support Queryfern

If Queryfern helps with your research, you can support its development on [Ko-fi](https://ko-fi.com/B5Z022ZL32). Practical feedback and bug reports are welcome through [GitHub Issues](https://github.com/piotrowskiadam/queryfern/issues).

## Disclaimer

Queryfern is an independent keyword research workspace built for use with a DataForSEO account. It is not affiliated with, endorsed by, or connected to DataForSEO. DataForSEO data is licensed under your own agreement with DataForSEO; figures such as search volume, difficulty, traffic potential, and estimated traffic are estimates and should be validated before making business decisions.

## License

[MIT](LICENSE) © Adam Piotrowski
