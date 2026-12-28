# Queryfern documentation

This folder contains deep reference docs. The repository root also has top-level context files meant to be read first by contributors and coding agents.

## Start here

| If you are… | Read in this order |
|---|---|
| **A new contributor** | [`README.md`](../README.md) → [`ARCHITECTURE.md`](../ARCHITECTURE.md) → [`docs/DEVELOPMENT.md`](DEVELOPMENT.md) → [`CONTRIBUTING.md`](../CONTRIBUTING.md) |
| **A coding agent / LLM harness** | [`AGENTS.md`](../AGENTS.md) → [`ARCHITECTURE.md`](../ARCHITECTURE.md) → [`PRODUCT.md`](../PRODUCT.md) → [`DESIGN.md`](../DESIGN.md) → [`docs/API.md`](API.md) → [`docs/DEVELOPMENT.md`](DEVELOPMENT.md) → [`GLOSSARY.md`](../GLOSSARY.md); plus [`docs/AGENCY_PLAN.md`](AGENCY_PLAN.md) |
| **Forking or rebranding** | [`LICENSE`](../LICENSE) → [`docs/FORKING.md`](FORKING.md) → [`ARCHITECTURE.md`](../ARCHITECTURE.md) → [`docs/DEVELOPMENT.md`](DEVELOPMENT.md) |
| **Integrating with the API** | [`docs/API.md`](API.md) → [`shared/types.ts`](../shared/types.ts) → [`ARCHITECTURE.md`](../ARCHITECTURE.md) |
| **Designing UI or themes** | [`DESIGN.md`](../DESIGN.md) → [`src/index.css`](../src/index.css) → [`src/lib/themes.ts`](../src/lib/themes.ts) |
| **Deploying Agency** | [`docker/README.md`](../docker/README.md) → [`docs/AGENCY_PLAN.md`](AGENCY_PLAN.md) → [`docs/API.md`](API.md) |

## Document map

### Root context files

- [`AGENTS.md`](../AGENTS.md) — canonical engineering guardrails, commands, invariants, "where to change what", and doc routing for agents. `CLAUDE.md` and `.github/copilot-instructions.md` point here so different harnesses converge on one source of truth.
- [`ARCHITECTURE.md`](../ARCHITECTURE.md) — system diagram, editions/branches, server/frontend modules, data flows, persistence, security model, external dependencies, build/release pipelines.
- [`PRODUCT.md`](../PRODUCT.md) — what Queryfern is, edition positioning, personas, core workflows, non-goals, current status.
- [`DESIGN.md`](../DESIGN.md) — visual identity, typography, design tokens, components, themes, motion rules, accessibility floor, copy voice.
- [`GLOSSARY.md`](../GLOSSARY.md) — domain and codebase vocabulary.
- [`README.md`](../README.md) — short user-facing overview, quick start, feature highlights, screenshots, and links to detailed docs.
- [`CONTRIBUTING.md`](../CONTRIBUTING.md) — contributor workflow and PR expectations.
- [`SECURITY.md`](../SECURITY.md) — vulnerability reporting and credential scope.

### `docs/`

- [`docs/API.md`](API.md) — HTTP endpoint reference for shared, Freelancer-only, and Agency-only endpoints; conventions, auth/CSRF, payload shapes, error codes, audit actions, DataForSEO endpoint map.
- [`docs/USAGE.md`](USAGE.md) — detailed user workflows for keyword lists, caching, project refresh, and tracked domains.
- [`docs/COSTS_AND_METRICS.md`](COSTS_AND_METRICS.md) — feature-to-DataForSEO endpoint mapping, metric definitions, API cost guide, and full SERP timing.
- [`docs/DESKTOP.md`](DESKTOP.md) — desktop downloads, local Linux build/install, Electron wrapper behavior, and desktop commands.
- [`docs/DEVELOPMENT.md`](DEVELOPMENT.md) — setup, credentials, env vars, scripts, testing, how-to recipes for features/storage/auth/UI/themes/packaging, debugging, docs maintenance.
- [`docs/I18N.md`](I18N.md) — supported interface languages (EN source, PL/ES/UK machine-translated-unverified), translation keys, formatting, and workflow.
- [`docs/FORKING.md`](FORKING.md) — upstream sync, rebrand checklist, extension seams, recipes, gotchas for forks.
- [`docker/README.md`](../docker/README.md) *(Agency)* — Self-hosted server deployment with Docker Compose + Caddy or self-proxy, upgrades, backup/restore, CLI troubleshooting.
- [`docs/AGENCY_PLAN.md`](https://github.com/piotrowskiadam/queryfern/blob/agency/docs/AGENCY_PLAN.md) — Agency architecture, data model, API, report flow, Docker deployment, delivery history, and progress notes.
- `docs/hero.png`, `docs/screenshots/`, `docs/themes/` — reference screenshots used in the README and design docs.

## Keeping docs in sync

When behavior changes, update the owning doc in the same change:

1. Endpoint/shape/error → `docs/API.md`.
2. Module/data flow/persistence/security boundary → `ARCHITECTURE.md`.
3. Scope/persona/workflow → `PRODUCT.md`.
4. Tokens/themes/motion/UI conventions → `DESIGN.md`.
5. Commands/env/testing/packaging/debugging → `docs/DEVELOPMENT.md` (+ user-facing `README.md`).
6. Domain term → `GLOSSARY.md`.
7. Interface languages/translations → `docs/I18N.md` (+ `src/i18n/`).
8. User workflows, costs, metrics, desktop details → `docs/USAGE.md`, `docs/COSTS_AND_METRICS.md`, `docs/DESKTOP.md`.
9. Fork/rebrand/extension guidance → `docs/FORKING.md`.
10. Agent rules/commands/routing → `AGENTS.md`.
11. Agency design/roadmap → `docs/AGENCY_PLAN.md`.

Avoid duplicating long explanations across files; link to the owner doc instead. Run `npm run docs:check` to verify relative Markdown links/images (also enforced in CI). Keep secrets, real `.data` contents, and private keyword lists out of all documentation and screenshots.
