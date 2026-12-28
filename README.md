<p align="center">
  <img src="docs/hero.png" alt="Queryfern: Find the keywords worth winning. Local keyword research workspace powered by DataForSEO." width="1080">
</p>

<h1 align="center">Queryfern</h1>
<p align="center"><strong>Find the keywords worth winning.</strong></p>

Queryfern is a keyword research workspace that uses your **DataForSEO** API credentials. Search a keyword to see its volume, difficulty, traffic potential, and 12-month trend, inspect the live Google SERP, explore hundreds of keyword ideas, save keywords to lists, and export to CSV. It runs as a local-first **Freelancer** app with local report snapshots and print or PDF export. The self-hosted **Agency** edition adds Docker Compose deployment, accounts, encrypted credentials, custom branding, and shareable read-only client reports.

## Editions

| Edition | Who it's for | Where it runs |
| --- | --- | --- |
| **Freelancer** | Solo SEO freelancers, small-business owners managing their own SEO, and anyone who wants to try the local app before deploying Agency. | Your desktop or a local web server. No accounts or database; data stays in local `.data/`. |
| **Agency** | Small SEO agencies and teams. | Self-hosted with Docker Compose on a VPS, dedicated server, home server or NAS, or any Docker-capable machine. Adds admin and editor accounts, temporary passwords, encrypted workspace credentials, custom agency logo, audit log, per-project scheduled refresh, and read-only client reports. Clients do not need accounts. |

See [docs/AGENCY_PLAN.md](docs/AGENCY_PLAN.md) for the Agency design and [docker/README.md](docker/README.md) for deployment, backup, and upgrade operations.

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

## Quick start

Requires Node.js 22+.

```bash
git clone https://github.com/piotrowskiadam/queryfern.git
cd queryfern
npm ci
cp .env.example .env
npm run build
npm start
# http://localhost:8787
```

Connect your DataForSEO key in **Settings**, or set `DATAFORSEO_API_KEY` in `.env`. For accepted credential formats, development mode, environment variables, and scripts, see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Highlights

- **Keyword overview.** Search volume, trend, Keyword Difficulty, traffic potential, global volume, CPC, paid competition, search intent, SERP features, core keyword, top pages, and People Also Ask.
- **Ideas, SERPs, and bulk views.** Matching terms, related terms, Google Ads suggestions, CSV export, Copy as table, resizable and reorderable keyword tables, a top-10 SERP overview with resolved links and link metrics, and bulk comparison for up to 100 keywords.
- **Keyword lists and domain tracking.** Save keywords to lists, compare cached and live metrics in one table, track your domain's organic position for every keyword, highlight results in SERPs, and refresh all or selected projects with a cost estimate. Details: [docs/USAGE.md](docs/USAGE.md).
- **Client-ready reports.** Turn any keyword list into an immutable snapshot with KPI cards, keyword table, tracked positions above the keyword table by default, notes, and branding. Reorder sections with drag handles and print or save the report as a PDF. Freelancer stores snapshots locally; Agency publishes password-protected links.
- **API cost controls.** Local cache, actual per-request cost ledger, monthly budget cap, and confirmation prompts before paid requests. Details: [docs/COSTS_AND_METRICS.md](docs/COSTS_AND_METRICS.md).
- **10 built-in themes.** Five light and five dark palettes with live preview and per-mode memory. Details: [DESIGN.md](DESIGN.md#shipped-themes).
- **Interface languages.** English, Polish, Spanish, and Ukrainian with locale-aware formatting. See [Multilingual support](#multilingual-support) and [docs/I18N.md](docs/I18N.md).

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

## Multilingual support

Queryfern supports English, Polish, Spanish, and Ukrainian. English is the default. Choose a language in **Settings → Appearance** and the interface, formatting, and reports update immediately. Polish, Spanish, and Ukrainian are machine translations, marked as unverified until native review. See [docs/I18N.md](docs/I18N.md).

![Queryfern main screen in English, Polish, Spanish and Ukrainian](docs/screenshots/multilingual.png)

*2×2 grid. The main screen with its tagline in English, Polski, Español, and Українська.*

## Desktop app

The optional Electron shell runs the local server in-process on Linux, Windows, and macOS. Prebuilt packages are attached to [GitHub Releases](https://github.com/piotrowskiadam/queryfern/releases). Install instructions, local Linux build steps, wrapper behavior, and desktop commands: [docs/DESKTOP.md](docs/DESKTOP.md).

## Documentation

| Document | What it covers |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Modules, data flows, persistence, security, and release pipeline. |
| [docs/USAGE.md](docs/USAGE.md) | Lists, caching, project refresh, and tracked-domain workflows. |
| [docs/COSTS_AND_METRICS.md](docs/COSTS_AND_METRICS.md) | DataForSEO endpoint mapping, metric definitions, live costs, and cache lifetimes. |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup, environment variables, scripts, testing, recipes, packaging, and debugging. |
| [docs/API.md](docs/API.md) | HTTP endpoints, auth and CSRF rules, payload shapes, error codes, and audit actions. |
| [DESIGN.md](DESIGN.md) | Visual system, themes, components, motion rules, and accessibility. |
| [docs/DESKTOP.md](docs/DESKTOP.md) | Desktop downloads, local build, Electron wrapper, and commands. |
| [AGENTS.md](AGENTS.md) | Guide for coding agents: commands, invariants, and change routing. |

More references, including [PRODUCT.md](PRODUCT.md), [docs/I18N.md](docs/I18N.md), [docs/FORKING.md](docs/FORKING.md), [GLOSSARY.md](GLOSSARY.md), [docs/AGENCY_PLAN.md](docs/AGENCY_PLAN.md), and [docker/README.md](docker/README.md), are indexed in [docs/README.md](docs/README.md).

## Development

```bash
npm run typecheck
npm run docs:check
npm test
npm run e2e      # after npx playwright install chromium and both builds
npm run build
```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for local development, tests, and packaging, and [AGENTS.md](AGENTS.md) for coding-agent rules. Tests are offline: DataForSEO requests are mocked or bypassed and no credentials are needed.

## Privacy and security

- Credentials stay on the local server. Freelancer uses `.env` or `.data/settings.json`; Agency encrypts workspace credentials. Queryfern sends credentials only to DataForSEO over HTTPS and never returns them to the browser.
- Keyword lists, cached reports, settings, and usage history stay local. Freelancer stores them in `.data/`; Agency stores them in SQLite plus the shared cache and favicons on its data volume. There is no telemetry, analytics, or cloud sync.
- `.env` and `.data/` are gitignored. Report vulnerabilities through [SECURITY.md](SECURITY.md).

## Troubleshooting

Common fixes for credential errors, budget caps, slow SERP loads, stale data, and port conflicts are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#debugging).

## Contributing

Bug reports, feature suggestions, and focused pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support Queryfern

If Queryfern helps with your research, you can support development on [Ko-fi](https://ko-fi.com/B5Z022ZL32). Feedback and bug reports are welcome through [GitHub Issues](https://github.com/piotrowskiadam/queryfern/issues).

## Disclaimer

Queryfern is an independent keyword research workspace built for use with a DataForSEO account. It is not affiliated with, endorsed by, or connected to DataForSEO. Figures such as search volume, difficulty, traffic potential, and estimated traffic are estimates and should be validated before making business decisions.

## License

[MIT](LICENSE) © Adam Piotrowski
