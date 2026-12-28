# Queryfern usage guide

Detailed workflows for keyword lists, caching, project refresh, and tracked domains. For installation see the [README](../README.md); for DataForSEO mapping, metrics, and costs see [COSTS_AND_METRICS.md](COSTS_AND_METRICS.md); for endpoint details see [API.md](API.md).

## Caching and refresh

- Cache files are keyed by namespace and canonical parameters such as keyword, location, language, and options. Each file stores `{ cachedAt, value }`.
- Responses include `cached`, `cachedAt`, and `cost`. The cost is the actual cost of that request and `0` when the response comes from cache.
- Every report has a refresh button. It asks for confirmation, bypasses the cache, records the new cost, and overwrites the cached entry.
- **Settings → Clear local cache** removes cached API responses. It never deletes lists, recent searches, or settings.

## Keyword lists

- Stored in `.data/lists.json`; max 100 keywords per list; duplicates are ignored case-insensitively.
- Adding keywords from a table does **not** fetch metrics. It only saves the strings.
- Opening a list shows the keyword comparison table immediately. Cached overview metrics and tracked-domain positions are reused for free, and only missing or uncached data is fetched from DataForSEO. There is no separate load metrics screen.
- **Manage keywords** opens a drawer where you can paste or type keywords, rename existing ones inline, and remove them without leaving the list. Duplicates are skipped and the table updates automatically. Removing or renaming a keyword updates the table immediately and reuses cached metrics where possible.

## Refresh all or selected projects

Use **Refresh all projects** in the All lists header or the refresh icon beside the **Keyword lists** heading in the sidebar to fetch new data for every saved keyword across every list and re-check positions for every list with a tracked domain.

On the All lists page you can tick the checkboxes next to one or more lists, or use the header checkbox to select all. When a selection is active, a **Refresh selected** button appears next to **Refresh all projects** and runs the same estimate, confirmation, progress, and result flow for the selected projects. It includes only their unique keywords and tracked-domain position checks.

1. A confirmation dialog shows the **market**, number of active projects, unique keywords, position checks, and an **estimated cost** with a per-project breakdown. You can change the market with the flag-aware location picker. The estimate uses observed DataForSEO pricing: batches of up to 100 unique keywords cost `$0.012` plus `$0.00012` per keyword, and each tracked list adds one SERP Competitors request at about `$0.01212`.
2. Nothing is billed until you press the primary **Refresh …** button. While it runs, the dialog shows a timer and the list of position checks.
3. On completion it reports the **actual** DataForSEO cost, freshly fetched keyword count, position checks completed and found, and per-project results. Partial failures such as a budget cap or a plan restriction on one step are listed without hiding successful steps.
4. The run bypasses the cache for every included keyword and position check and overwrites those cache entries. Projects whose keyword metrics step completed are marked as updated, so the "Updated … ago" label in All lists reflects the refresh. Open a project to view fresh data from cache at no extra cost.
5. The button is also available from the sidebar on any page via `/lists?refresh=all`.

## Track a domain on a list

Each list stores one optional **tracked domain**. Enter a bare domain or full URL; Queryfern strips the protocol, `www.`, and paths automatically. Subdomains count as the same site.

- Configure it in the list page's **"Track your domain on this list"** strip, the **Edit** dialog, or the **New list** dialog.
- With a tracked domain set, opening a list or updating its keywords runs the bulk overview and one **SERP Competitors** request for your domain. This adds about $0.012. Both results are cached locally for 7 days and reused until they expire or you refresh.
- The list table gains a **Position** column with color-coded badges for positions 1 to 3, 4 to 10, 11 to 20, and 21 or lower, or `—` when the domain is not in the top 100 organic results. Hovering a badge shows the exact domain and scope, and a status strip above the table summarises how many keywords the domain ranks for.
- The Overview **Top-ranking pages** preview and the **SERP overview** table highlight matching results with a lime **Your domain** badge and row accent. SERP overview also shows a "Tracked domain" strip with the current position, for example `example.com · Position #2`.
- On a keyword page, tracked domains come from any list containing that keyword, plus an optional `?target=domain` parameter set when navigating from a list. Highlighting also works when the keyword is reopened from recent searches or search.
- Positions are domain-level, organic only, top 100, and dependent on market and language like every other metric. SERP Competitors reports domain positions, not deep-link URLs.
- Lists with a tracked domain use that site's **favicon as their folder icon** in the All lists view and sidebar. Lists without a domain keep the generic folder icon. Icons come from the local `/api/favicon` cache and fall back to a letter tile when unavailable.
