# Security policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's private vulnerability reporting on this repository (or contact the maintainer through the GitHub profile listed on the repository) with:

- a description of the issue and its impact,
- steps to reproduce or a minimal proof of concept,
- the affected version or commit.

Never include real API keys, account passwords, or private keyword lists in a report. You should receive an acknowledgement within a few days, and a fix or mitigation plan once the report is reviewed.

## Scope and credentials

Queryfern runs locally and talks only to the DataForSEO API using credentials you provide. Credentials are stored in `.env` or `.data/settings.json` on your machine, are sent only to DataForSEO over HTTPS, and are never returned to the browser. `.env` and `.data/` are gitignored.

If you believe a credential has been exposed, revoke it in the DataForSEO dashboard and save a new one in **Settings** or `.env`.
