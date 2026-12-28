# DataForSEO mapping, metrics, and costs

How Queryfern features map to DataForSEO endpoints, how estimated metrics are defined, and what live requests typically cost. Endpoint reference: [API.md](API.md#dataforseo-endpoint-map). Cache and cost internals: [ARCHITECTURE.md](../ARCHITECTURE.md#dataforseo-integration-and-cost-model).

## Feature to DataForSEO mapping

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

## Metric definitions and approximations

Some keyword-research metrics do not map one-to-one to a DataForSEO field. Queryfern labels each substitute in the UI and on the Settings page:

- **Traffic potential** uses DataForSEO ETV of the #1 page across its **top-10 ranking keywords**, capped to the returned keyword footprint. Other tools may count a larger keyword footprint.
- **Core keyword** uses DataForSEO's synonym clustering. When DataForSEO has no cluster, the UI shows "Not clustered".
- **DR and PR** in the SERP table are DataForSEO Domain Rank and Page Rank scores on a **0–100** scale (`rank_scale=one_hundred`).
- **Estimated traffic** per SERP result is `volume × DataForSEO's CTR coefficient for that position`, multiplied by 0.81 when paid ads are present. **Traffic value** multiplies that estimate by the keyword CPC. Both estimate traffic **from this query only**, not the page's total organic traffic.
- **Search suggestions** are Google Ads keyword suggestions enriched with Labs KD + intent, not Google autocomplete.
- **Global volume / Volume by country** come from DataForSEO's clickstream dataset, so they can differ from Google Ads search volume.
- **SERP features** are the DataForSEO item types present on the page; some rich result types are not available for every keyword.

The endpoints used do not provide paid-ads history, historical SERP-position charts, or page-level total organic traffic. The 12 or 24 month volume chart uses monthly history returned by Keyword Overview.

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

## Why the full SERP overview can take up to two minutes

Google wraps many organic result URLs in redirect links. Resolving all of them reliably requires DataForSEO's `resolve_goto_urls=true`. During testing this took about 127 seconds for 10 results. Queryfern handles it in four steps:

- Tries a quick best-effort HTTP resolution for the first three preview links. Some Google redirects resolve immediately, and resolved destinations are cached for 30 days.
- Shows a **fast snapshot** of top pages and People Also Ask from the $0.004 endpoint on the Overview tab. When redirects remain, a banner says **"N publisher links hidden behind Google redirects"** and shows an **Unlock links** button.
- Loads the **fully resolved SERP and link metrics** when you click **Unlock links** or open the SERP overview tab. A progress screen shows a timer.
- Caches the result for up to 12 hours. Resolved links replace hidden links in the Overview preview and the SERP overview.

Switching tabs does not cancel the in-flight full SERP request on the server; the result is cached when it completes. Clicking a locked title in the Overview preview triggers the same unlock flow. The browser client and API both accept `full=true` and `full=1`, and the same forms for refresh flags.
