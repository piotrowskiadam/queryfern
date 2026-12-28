# Queryfern — Claude entry point

Read [`AGENTS.md`](AGENTS.md) first; it is the single canonical guide for coding agents in this repository (guardrails, commands, invariants, repo map, testing expectations, and where to change what).

Then read, depending on the task:

- [`ARCHITECTURE.md`](ARCHITECTURE.md) — system design, editions, data flows, persistence, security, release pipeline.
- [`PRODUCT.md`](PRODUCT.md) — scope, personas, workflows, non-goals.
- [`DESIGN.md`](DESIGN.md) — tokens, themes, components, motion, UX quality floor.
- [`docs/API.md`](docs/API.md) — endpoints, auth/CSRF, payloads, errors.
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — local setup, env vars, tests, recipes, packaging.
- [`GLOSSARY.md`](GLOSSARY.md) — domain vocabulary.
- [`docs/FORKING.md`](docs/FORKING.md) — fork/rebrand/customization guide.
- `docs/AGENCY_PLAN.md` *(on the `agency` branch only)* — Agency design and rollout plan.

Non-negotiables in one line: never commit `.env`/`.data`/secrets; keep the user's live data untouched (use temp dirs in tests); route all DataForSEO calls through `server/dataforseo.ts`; keep credentials server-side; keep `main` stable Freelancer and develop Agency on `agency`; use semantic theme tokens only; respect reduced motion; update the owning docs when behavior changes.
