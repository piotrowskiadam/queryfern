# Contributing to Queryfern

Bug reports, feature suggestions, and focused pull requests are welcome. Open an issue first for larger changes so the approach can be discussed before you invest time in a patch.

Before contributing, skim [`ARCHITECTURE.md`](ARCHITECTURE.md) and the relevant guides in [`docs/README.md`](docs/README.md). Coding agents should start with [`AGENTS.md`](AGENTS.md); fork authors should read [`docs/FORKING.md`](docs/FORKING.md).

## Development setup

Requires Node.js 22+ (Node.js 22.5+ for the Agency edition's built-in SQLite).

See [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for the full command reference, environment variables, testing strategy, how-to recipes, and packaging notes.

```bash
npm ci
npm run typecheck
npm test
npm run build
```

You can run the app locally with `npm run dev` (or `npm run build && npm start`). A DataForSEO account is only needed for live API calls, not for the test suite.

## Guidelines

- Keep changes consistent with the existing structure and naming in `src/`, `server/`, and `shared/`.
- Add or update a Vitest test for changes to normalisation, filtering, credential handling, position extraction, or refresh orchestration.
- Keep provider tests offline: mock DataForSEO responses and never call the live API from tests.
- Do not commit `.env`, `.data/`, build output (`dist/`, `dist-agency/`, `release/`, `desktop/server.cjs`), real credentials, exported keyword lists, or API responses.
- Credentials must never be returned to the browser or written to logs.
- Run `npm run typecheck`, `npm test`, and `npm run build` before opening a pull request.
- For UI changes, include a screenshot or clear description of the before/after state and check both light and dark themes plus a narrow viewport.

## Reporting bugs

Include what you expected, what happened, and steps to reproduce. If a DataForSEO request failed, include the endpoint and error message, but **never paste API keys, login credentials, or private keyword lists**.

## Security

Please report security issues privately as described in [SECURITY.md](SECURITY.md), not in a public issue.
