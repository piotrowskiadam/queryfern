# Queryfern — GitHub Copilot instructions

The canonical repository guide for coding agents is [`AGENTS.md`](../AGENTS.md). Read it before making changes.

Key follow-ups:

- [`ARCHITECTURE.md`](../ARCHITECTURE.md) — architecture, editions (`main` Freelancer, `agency` Agency), data flows, persistence, security, delivery.
- [`PRODUCT.md`](../PRODUCT.md) — product scope and workflows.
- [`DESIGN.md`](../DESIGN.md) — design tokens, themes, motion, UI conventions.
- [`docs/API.md`](../docs/API.md) — HTTP API reference.
- [`docs/DEVELOPMENT.md`](../docs/DEVELOPMENT.md) — commands, environment, testing, recipes.
- [`GLOSSARY.md`](../GLOSSARY.md) — domain vocabulary.
- [`docs/FORKING.md`](../docs/FORKING.md) — fork/rebrand/customization guide.
- `docs/AGENCY_PLAN.md` — Agency design/rollout plan (on the `agency` branch).

Core rules: don't commit `.env`, `.data/`, credentials, or real client data; use temporary data directories in tests/E2E; all paid DataForSEO calls go through `server/dataforseo.ts`; credentials never reach the browser; Agency has no client accounts (planned read-only report links only); every Agency query filters by workspace ID; use semantic theme tokens and respect reduced motion; run `npm run typecheck`, `npm test`, and the relevant build (`npm run build` / `npm run build:agency`) before finishing; update the relevant docs when behavior changes.
