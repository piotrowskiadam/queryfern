<p align="center">
  <img src="docs/hero.png" alt="Queryfern: Find the keywords worth winning. Local keyword research workspace powered by DataForSEO." width="1080">
</p>

<h1 align="center">Queryfern</h1>
<p align="center"><strong>Find the keywords worth winning.</strong></p>

Queryfern is a keyword research workspace that uses your **DataForSEO** API credentials. Search a keyword to see its volume, difficulty, traffic potential, and 12-month trend, inspect the live Google SERP, explore hundreds of keyword ideas, save keywords to lists, and export to CSV. It runs as a local-first **Freelancer** app with no database or account and local report snapshots with print and PDF export. The self-hosted **Agency** edition adds Docker Compose deployment, accounts, encrypted workspace credentials, and shareable read-only client reports.

## Editions

Queryfern is available in two editions that share the same keyword research workspace:

| Edition | Who it's for | Where it runs |
| --- | --- | --- |
| **Freelancer** | Solo SEO freelancers, small-business owners managing their own SEO, and anyone who wants to try the local app before deploying Agency. | Your desktop or a local web server. No accounts or database; data stays in local `.data/`. |
| **Agency** (Docker Compose) | Small SEO agencies and teams. | Self-hosted on a VPS, dedicated server, home server or NAS, or any Docker-capable machine with Docker Compose. The multi-arch Docker image and Compose bundle are included. Adds accounts with admin and editor roles, admin-managed temporary passwords, encrypted workspace credentials, a custom agency logo in the sidebar and reports, audit log, per-project scheduled refresh, and read-only client reports. Clients do not need accounts. |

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

- **Keyword overview.** Search volume, 12 or 24 month trend, Keyword Difficulty, traffic potential, global volume, CPC, paid competition, search intent, SERP features, core keyword, top pages, and People Also Ask.
- **Ideas, SERPs, and bulk views.** Matching terms, related terms, and Google Ads suggestions include filters, CSV export, and **Copy as table** for pasting keyword and search volume columns into Sheets, Excel, or Docs. Keyword text wraps, keyword tables have resizable and reorderable columns, the SERP overview shows the top 10 with resolved links, rank and backlink metrics, estimated traffic, and favicons, and bulk comparison supports up to 100 keywords.
- **Keyword lists and domain tracking.** Save keywords to lists with a quick-add drawer, open a live comparison table that reuses cached metrics, track your domain's organic position for every keyword, highlight results in SERPs, and refresh all or selected projects with a cost estimate before anything is billed.
- **Client-ready reports.** Turn any keyword list into an immutable report snapshot with KPI cards, keyword table, tracked positions above the keyword table by default, notes, and branding. Reorder sections with drag handles, review the report, and print or save it as a PDF. Freelancer stores snapshots locally in `.data/reports.json`; Agency also publishes password-protected read-only links.
- **API cost controls.** A local file cache, actual per-request DataForSEO cost ledger, monthly budget cap, and confirmation prompts before paid requests keep spending visible. Credentials stay on your machine.
- **10 built-in themes.** Five light and five dark palettes with instant switching, live preview, and per-mode memory. See [Themes & appearance](#themes--appearance).
- **Desktop app.** Optional Electron shell for Linux, Windows, and macOS with a native window, installer and portable packages, and local data and credentials. See [Desktop app](#desktop-app-linux-windows--macos).
- **Interface languages.** English by default, plus Polish, Spanish, and Ukrainian, with locale-aware numbers, dates, and currency. Pick the language in **Settings → Appearance**. Polish, Spanish, and Ukrainian are machine translations and remain marked unverified until native review. See [`docs/I18N.md`](docs/I18N.md).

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

Queryfern supports English, Polish, Spanish, and Ukrainian. English is the default. Choose a language in **Settings → Appearance** and the interface, formatting, and reports update immediately. Polish, Spanish, and Ukrainian are machine translations, marked as unverified until native review. See [`docs/I18N.md`](docs/I18N.md).

![Queryfern main screen in English, Polish, Spanish and Ukrainian](docs/screenshots/multilingual.png)

*2×2 grid. The main screen with its tagline in English, Polski, Español, and Українська.*

---

## Themes & appearance

Queryfern has **10 built-in themes**, five light and five dark. Every screen, chart, table, modal, and tooltip follows the active palette. Open **Settings → Appearance** to switch color mode and theme. Each mode remembers its selection, and the live preview updates instantly.

| Light | Dark |
| --- | --- |
| **Original Queryfern**<br><img src="docs/themes/original.png" alt="Original Queryfern theme" width="100%"> | **Original Queryfern Dark**<br><img src="docs/themes/queryfern-dark.png" alt="Original Queryfern Dark theme" width="100%"> |
| **Solarized Light**<br><img src="docs/themes/solarized-light.png" alt="Solarized Light theme" width="100%"> | **Dracula**<br><img src="docs/themes/dracula.png" alt="Dracula theme" width="100%"> |
| **GitHub Light**<br><img src="docs/themes/github-light.png" alt="GitHub Light theme" width="100%"> | **Monokai**<br><img src="docs/themes/monokai.png" alt="Monokai theme" width="100%"> |
| **Catppuccin Latte**<br><img src="docs/themes/catppuccin-latte.png" alt="Catppuccin Latte theme" width="100%"> | **Nord**<br><img src="docs/themes/nord.png" alt="Nord theme" width="100%"> |
| **Rosé Pine Dawn**<br><img src="docs/themes/rose-pine-dawn.png" alt="Rosé Pine Dawn theme" width="100%"> | **One Dark**<br><img src="docs/themes/one-dark.png" alt="One Dark theme" width="100%"> |

- **Original Queryfern** uses warm paper, ink-green, and lime. **Original Queryfern Dark** is the default dark palette. The other eight themes adapt well-known palettes to Queryfern's interface tokens.
- **Color mode.** The segmented Light and Dark switch remembers the last theme used in each mode.
- **Theme dropdown.** Lists themes for the selected mode and shows a live preview with sample metric tiles, accent buttons, and chips.
- The choice is stored in `localStorage` under `queryfern.theme.v2` and applied before first paint by an inline script in `index.html`, so reloads do not flash. The desktop app stores it in its Chromium profile.
- Themes use CSS custom properties under `:root, [data-theme="original"]` and `[data-theme="…"]` blocks at the bottom of `src/index.css`. Components use semantic tokens such as `ink`, `paper`, `surface`, `line`, `lime`, `coral`, `contrast`, `on-accent`, `elevated`, `row-hover`, danger and warning tokens, and the KD and intent palettes. Charts, gauge rings, sparklines, favicon placeholders, tooltips, modals, sidebar glows, skeleton loaders, scrollbars, native form controls with `color-scheme`, checkboxes, and selects follow the active theme.
- The Settings page previews all tokens, and the rest of the app updates without a reload.
- **Reduce animation.** The toggle in Settings → Appearance pauses metric count-ups, chart draw-ins, and micro-interactions. It follows the system `prefers-reduced-motion` setting by default, stores an explicit choice under `queryfern.reduceMotion.v1`, and applies before first paint.

---

## Quick start

Requires **Node.js 22+**.

```bash
git clone https://github.com/piotrowskiadam/queryfern.git
cd queryfern
npm install

# Add your DataForSEO credentials
cp .env.example .env
# then edit .env with a Base64 API key or login and password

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

DataForSEO's REST API uses HTTP Basic auth built from your API **login** and **password**. A Base64 API key is `Base64(login:password)`. Queryfern accepts any of these:

| Method | Where to set it |
|---|---|
| Base64 API key | `DATAFORSEO_API_KEY` in `.env`, or **Settings → API key** |
| Raw `login:password` | `DATAFORSEO_API_KEY` in `.env`, or **Settings → API key** |
| Login + password separately | `DATAFORSEO_LOGIN` / `DATAFORSEO_PASSWORD` in `.env`, or **Settings → Login + password** |

- Credentials saved in the UI are first tested against DataForSEO's account endpoint, then stored server-side in `.data/settings.json`, which is gitignored. A saved key overrides environment credentials until you disconnect it.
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
| Windows x64 | `Queryfern-Setup-….exe`, `queryfern-…-windows-x64.zip` | Run the installer or extract the portable zip and run `Queryfern.exe`. The installer creates Start Menu and Desktop shortcuts for the current user. |
| macOS (Apple Silicon & Intel) | `Queryfern-…-macos-arm64.dmg`, `Queryfern-…-macos-x64.dmg`, and matching `.zip` builds | Open the DMG and drag **Queryfern** to Applications. |

Windows and macOS builds are **unsigned** to keep the releases free and open. macOS builds are ad-hoc signed:

- **Windows.** SmartScreen may show "Windows protected your PC". Choose **More info → Run anyway**.
- **macOS.** On first launch, right-click **Queryfern.app → Open**, or run `xattr -dr com.apple.quarantine /Applications/Queryfern.app` if macOS says the app is damaged.

Connect your DataForSEO key in **Settings** on first launch. Cache, lists, and settings are stored in the platform's per-user app data folder, or pass `QUERYFERN_DATA_DIR` and `QUERYFERN_ENV_FILE` to share a specific `.data` and `.env`. Every release also includes a source snapshot and a self-contained web and API server archive, `queryfern-…-web.tar.gz`, which needs only Node.js 22+ and starts with `node server.cjs`.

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

Launch it from **GNOME Activities** by searching for Queryfern, or double-click the **Queryfern** icon on the Desktop.

What the desktop wrapper does:

- Runs an Electron window at 1440×940 with a minimum size of 1024×700. It uses the Queryfern icon, a minimal native menu with File, Edit, View, and Help plus the standard macOS app menu, and single-instance behavior. Launching it again focuses the existing window.
- Starts the bundled Express server in-process on `127.0.0.1:8787`, or the next free port when 8787 is in use. It waits for `/api/status` before showing the UI.
- Serves the production frontend from the app bundle. No browser tab or external URL loads inside the shell. External links open in your default browser.
- Shares the project `.data` folder and `.env` credentials through `QUERYFERN_DATA_DIR` and `QUERYFERN_ENV_FILE` in the Linux launcher, so keyword lists, cache, settings, and API credentials stay in sync with the web version. Without those variables it falls back to Electron's per-user data directory.
- On Linux it passes `--no-sandbox`, disables GPU and software rasterization, and sets `--disable-dev-shm-usage` for stability on VMs and machines without working GPU acceleration. All traffic stays on the local loopback interface.

Other desktop commands:

```bash
npm run desktop:prepare       # build frontend + bundle desktop/server.cjs only
npm run desktop:start         # run the Electron shell from the project (development)
npm run desktop:package       # prepare + package Linux x64 into release/Queryfern-linux-x64
npm run desktop:package:win   # prepare + package Windows x64
npm run desktop:package:mac   # prepare + package macOS arm64 and x64
```

Release packaging scripts live in `scripts/`. `build-release-artifacts.sh` builds all Linux assets including web and source bundles, `package-linux.sh` builds deb, rpm, and AppImage packages, `package-windows.ps1` builds the NSIS installer and portable zip on Windows, and `package-macos.sh` builds ad-hoc signed DMG and zip files on macOS. The `Release` GitHub Actions workflow runs them on tag pushes and attaches everything to the GitHub release.

Notes:

- The packaged app is an unpacked Electron 45 x64 build and lives outside git in `release/`. `~/.local/share/queryfern-app` is a copy of it.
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

`CLAUDE.md` and `.github/copilot-instructions.md` point to `AGENTS.md` so coding agents share the same context.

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
| Keyword lists | Stored locally by Queryfern in `.data/lists.json`. Not synced to DataForSEO. |
| List domain positions | `POST /v3/dataforseo_labs/google/serp_competitors/live` with the list's keywords (up to 200), filtered via `domain ilike %domain%`; organic positions only, subdomains merged, top 100. One request per list check. |
| Tracked-domain SERP highlight | The configured list domain is matched client-side against SERP hostnames (`domain` and any `*.domain` subdomain). The keyword page collects tracked domains from lists containing that keyword (and from an explicit `?target=` URL parameter). |
| Refresh all / selected projects | Server-side orchestration of `keyword_overview/live` in batches of up to 100 unique keywords + one `serp_competitors/live` request per list with a tracked domain, all with cache bypass. An optional `listIds` parameter limits the run to selected lists. `GET /api/projects/refresh/estimate` computes scope and cost first. |
| Appearance | Stored locally (`localStorage` key `queryfern.theme.v2`); each theme is a block of CSS custom properties on `<html data-theme="…">` that every Tailwind token references. No external theme assets or network requests. |
| Location flags | Flag emoji derived from the ISO country code bundled with DataForSEO locations; no image assets required. |

### Metric definitions & approximations

Some keyword-research metrics do not map one-to-one to a DataForSEO field. Queryfern labels each substitute in the UI and on the Settings page:

- **Traffic potential** uses DataForSEO ETV of the #1 page across its **top-10 ranking keywords**, capped to the returned keyword footprint. Other tools may count a larger keyword footprint.
- **Core keyword** uses DataForSEO's synonym clustering. When DataForSEO has no cluster, the UI shows "Not clustered".
- **DR and PR** in the SERP table are DataForSEO Domain Rank and Page Rank scores on a **0–100** scale (`rank_scale=one_hundred`).
- **Estimated traffic** per SERP result is `volume × DataForSEO's CTR coefficient for that position`, multiplied by 0.81 when paid ads are present. **Traffic value** multiplies that estimate by the keyword CPC. Both estimate traffic **from this query only**, not the page's total organic traffic.
- **Search suggestions** are Google Ads keyword suggestions enriched with Labs KD + intent, not Google autocomplete.
- **Global volume / Volume by country** come from DataForSEO's clickstream dataset, so they can differ from Google Ads search volume.
- **SERP features** are the DataForSEO item types present on the page; some rich result types are not available for every keyword.

The endpoints used do not provide paid-ads history, historical SERP-position charts, or page-level total organic traffic. The 12 or 24 month volume chart uses monthly history returned by Keyword Overview.

---

## API cost guide

Costs below are what the DataForSEO account reported during development in December 2026, in USD. DataForSEO pricing can change. Every live request in Queryfern records and displays its **actual** cost.

| Action | Typical live cost | Cache lifetime |
|---|---|---|
| Keyword overview (single) | **$0.01212** | 7 days, configurable from 1 to 720 hours |
| Bulk overview | **$0.01212 per uncached keyword** (+ task fee once per batch) | 7 days |
| Matching terms (300 ideas) | **~$0.048** | 7 days |
| Related terms (depth 2, ~56 items) | **~$0.019** | 7 days |
| Search suggestions (100 ideas) | **~$0.138** | 7 days |
| SERP fast preview (Overview tab) | **$0.004** | Up to 2 h, or reused from full SERP cache |
| Traffic potential | **~$0.012** | 7 days |
| SERP overview (full, resolved + link metrics) | **~$0.053** | Up to 12 h |
| Global volume & by-country | **~$0.18** | 30 days |
| Domain-position check for a list | **~$0.01212** per check. One SERP Competitors request, independent of list size up to 100 keywords | 7 days |
| Refresh all projects | **$0.012 per batch of up to 100 unique keywords + $0.00012 per unique keyword + ~$0.01212 per tracked list**. Example: 10 unique keywords in 1 batch and 2 tracked lists cost about **$0.037** | Refreshed entries overwrite the cache |

How Queryfern protects your balance:

1. **Server-side file cache.** Responses are stored under `.data/cache`. Repeat requests cost $0 and show a green cached chip.
2. **Explicit confirmation.** Refresh actions, bulk refreshes, global volume, full SERP refreshes, and metric loads for a list ask before spending.
3. **Cost previews.** Paid buttons show estimates such as "Load worldwide data · ~$0.18" and "up to $0.036 for this list".
4. **Monthly budget cap.** The cap in Settings blocks new live requests once tracked monthly spend reaches it. Cached responses still work.
5. **Page-load estimate.** Automatic overview requests run only for the keyword you searched. The Overview tab loads the fast SERP snapshot and traffic potential automatically, about $0.02 extra on a fresh keyword. The slow full SERP loads only when you open the SERP overview tab.

### Why the full SERP overview can take up to two minutes

Google wraps many organic result URLs in redirect links. Resolving all of them reliably requires DataForSEO's `resolve_goto_urls=true`. During testing this took about 127 seconds for 10 results. Queryfern handles it in four steps:

- Tries a quick best-effort HTTP resolution for the first three preview links. Some Google redirects resolve immediately, and resolved destinations are cached for 30 days.
- Shows a **fast snapshot** of top pages and People Also Ask from the $0.004 endpoint on the Overview tab. When redirects remain, a banner says **"N publisher links hidden behind Google redirects"** and shows an **Unlock links** button.
- Loads the **fully resolved SERP and link metrics** when you click **Unlock links** or open the SERP overview tab. A progress screen shows a timer.
- Caches the result for up to 12 hours. Resolved links replace hidden links in the Overview preview and the SERP overview.

Switching tabs does not cancel the in-flight full SERP request on the server; the result is cached when it completes. Clicking a locked title in the Overview preview triggers the same unlock flow. The browser client and API both accept `full=true` and `full=1`, and the same forms for refresh flags.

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

- **Frontend:** React 19, React Router 7, TanStack Query 5, Recharts, Lucide icons, Tailwind CSS 4, and bundled Geist and Bricolage Grotesque fonts from Fontsource, so the app makes no external font or CDN requests.
- **Backend:** Node 22, Express 5, native `fetch`, file-based cache/JSON storage, TypeScript via `tsx`.
- **No database required.** All state is local under `.data/`.

For full module responsibilities, request flows, cache/storage details, and the Agency edition architecture, see [ARCHITECTURE.md](ARCHITECTURE.md).

### Caching & refresh semantics

- Cache files are keyed by namespace and canonical parameters such as keyword, location, language, and options. Each file stores `{ cachedAt, value }`.
- Responses include `cached`, `cachedAt`, and `cost`. The cost is the actual cost of that request and `0` when the response comes from cache.
- Every report has a refresh button. It asks for confirmation, bypasses the cache, records the new cost, and overwrites the cached entry.
- **Settings → Clear local cache** removes cached API responses. It never deletes lists, recent searches, or settings.

### Lists

- Stored in `.data/lists.json`; max 100 keywords per list; duplicates are ignored case-insensitively.
- Adding keywords from a table does **not** fetch metrics. It only saves the strings.
- Opening a list shows the keyword comparison table immediately. Cached overview metrics and tracked-domain positions are reused for free, and only missing or uncached data is fetched from DataForSEO. There is no separate load metrics screen.
- **Manage keywords** opens a drawer where you can paste or type keywords, rename existing ones inline, and remove them without leaving the list. Duplicates are skipped and the table updates automatically. Removing or renaming a keyword updates the table immediately and reuses cached metrics where possible.

#### Refresh all or selected projects

Use **Refresh all projects** in the All lists header or the refresh icon beside the **Keyword lists** heading in the sidebar to fetch new data for every saved keyword across every list and re-check positions for every list with a tracked domain.

On the All lists page you can tick the checkboxes next to one or more lists, or use the header checkbox to select all. When a selection is active, a **Refresh selected** button appears next to **Refresh all projects** and runs the same estimate, confirmation, progress, and result flow for the selected projects. It includes only their unique keywords and tracked-domain position checks.

1. A confirmation dialog shows the **market**, number of active projects, unique keywords, position checks, and an **estimated cost** with a per-project breakdown. You can change the market with the flag-aware location picker. The estimate uses observed DataForSEO pricing: batches of up to 100 unique keywords cost `$0.012` plus `$0.00012` per keyword, and each tracked list adds one SERP Competitors request at about `$0.01212`.
2. Nothing is billed until you press the primary **Refresh …** button. While it runs, the dialog shows a timer and the list of position checks.
3. On completion it reports the **actual** DataForSEO cost, freshly fetched keyword count, position checks completed and found, and per-project results. Partial failures such as a budget cap or a plan restriction on one step are listed without hiding successful steps.
4. The run bypasses the cache for every included keyword and position check and overwrites those cache entries. Projects whose keyword metrics step completed are marked as updated, so the "Updated … ago" label in All lists reflects the refresh. Open a project to view fresh data from cache at no extra cost.
5. The button is also available from the sidebar on any page via `/lists?refresh=all`.

#### Tracking your domain on a list

Each list stores one optional **tracked domain**. Enter a bare domain or full URL; Queryfern strips the protocol, `www.`, and paths automatically. Subdomains count as the same site.

- Configure it in the list page's **"Track your domain on this list"** strip, the **Edit** dialog, or the **New list** dialog.
- With a tracked domain set, opening a list or updating its keywords runs the bulk overview and one **SERP Competitors** request for your domain. This adds about $0.012. Both results are cached locally for 7 days and reused until they expire or you refresh.
- The list table gains a **Position** column with color-coded badges for positions 1 to 3, 4 to 10, 11 to 20, and 21 or lower, or `—` when the domain is not in the top 100 organic results. Hovering a badge shows the exact domain and scope, and a status strip above the table summarises how many keywords the domain ranks for.
- The Overview **Top-ranking pages** preview and the **SERP overview** table highlight matching results with a lime **Your domain** badge and row accent. SERP overview also shows a "Tracked domain" strip with the current position, for example `example.com · Position #2`.
- On a keyword page, tracked domains come from any list containing that keyword, plus an optional `?target=domain` parameter set when navigating from a list. Highlighting also works when the keyword is reopened from recent searches or search.
- Positions are domain-level, organic only, top 100, and dependent on market and language like every other metric. SERP Competitors reports domain positions, not deep-link URLs.
- Lists with a tracked domain use that site's **favicon as their folder icon** in the All lists view and sidebar. Lists without a domain keep the generic folder icon. Icons come from the local `/api/favicon` cache and fall back to a letter tile when unavailable.

---

## Development & testing

```bash
npm run typecheck
npm run docs:check
npm test
npm run e2e      # after npx playwright install chromium and both builds
npm run build
```

80 Vitest tests across 21 files cover:

- DataForSEO payload normalisation, keyword filtering, bulk parsing, URL and domain helpers, CTR and ETV math, credential handling, query flags, favicons, tracked domains, position extraction, refresh planning, clipboard and table layout, motion helpers, and i18n fallback and placeholder checks.
- Freelancer local report snapshots: create, list, detail, delete, whitelist, section order, and credential failure on live refresh.
- Agency integration tests through `createAgencyApp` with in-memory SQLite: setup and setup token, temporary-password lifecycle, CSRF, admin password reset, last-admin protection, login lockout, workspace list CRUD, cross-workspace isolation, encrypted credentials, and usage attribution.
- Agency reports, import, backup and restore, per-project scheduled refresh, security hardening, and workspace logo upload validation, access control, and report embedding.

The Playwright suite in `e2e/` adds four browser tests for Freelancer local reports and language switching, plus Agency setup, logo upload, reports, per-project schedule, and editor restrictions. All tests are offline: DataForSEO requests are mocked or bypassed and no real credentials are needed. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor workflow and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for setup, recipes, and testing details. Coding agents should start with [`AGENTS.md`](AGENTS.md).

---

## Privacy & security

- API credentials stay on the local server. Freelancer uses `.env` or `.data/settings.json`; Agency encrypts workspace credentials. Queryfern sends credentials only to DataForSEO over HTTPS and never returns them to the browser.
- Keyword lists, cached reports, settings, and usage history stay local. Freelancer stores them in `.data/`; Agency stores them in SQLite plus the shared cache and favicons on its data volume. There is no telemetry, analytics, or cloud sync.
- `.env` and `.data/` are gitignored. Do not commit real credentials, personal keyword lists, or cache files.
- To report a vulnerability, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Connect your DataForSEO API key" or 401 | Open **Settings** and paste a key, or check `.env`. Queryfern tests credentials before saving. |
| "DataForSEO could not bill this request" | Check your DataForSEO balance or plan. Some endpoints, including Backlinks bulk rank and backlinks, Clickstream global volume, and SERP advanced, may require specific plan access. |
| Monthly budget cap reached | Raise the cap in **Settings → Spending guardrails**, set it to 0 or empty to disable, or wait for the next UTC month. Cached reports remain available. |
| SERP overview is taking a long time | First load of the fully resolved SERP can take up to about two minutes. Leave the tab open or come back later. It is cached for 12 hours. |
| Keyword not found | Very rare or misspelled queries may be absent from DataForSEO's database. Try a shorter seed or another market. |
| Volume by country unavailable | The Clickstream Global Search Volume endpoint may not be enabled for your DataForSEO plan. Other features continue to work. |
| Stale data | Use the refresh button on the relevant report, which confirms the cost first, or clear the local cache in Settings. |
| Port already in use | Set `PORT` in `.env` and update the Vite proxy target if using `npm run dev`. |

---

## Contributing

Bug reports, feature suggestions, and focused pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support Queryfern

If Queryfern helps with your research, you can support its development on [Ko-fi](https://ko-fi.com/B5Z022ZL32). Practical feedback and bug reports are welcome through [GitHub Issues](https://github.com/piotrowskiadam/queryfern/issues).

## Disclaimer

Queryfern is an independent keyword research workspace built for use with a DataForSEO account. It is not affiliated with, endorsed by, or connected to DataForSEO. DataForSEO data is licensed under your own agreement with DataForSEO; figures such as search volume, difficulty, traffic potential, and estimated traffic are estimates and should be validated before making business decisions.

## License

[MIT](LICENSE) © Adam Piotrowski
