# ThiraiView Catalog API Reference

All endpoints are mounted under `/catalog` on the Express backend (`Backend/routes/catalog.js`). All requests are `GET` and keep `TMDB_API_KEY` strictly server-side.

## Endpoints

| Method | Path | Key Query Params | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/catalog/collection/:type` | `mediaType`, `region`, `page` | Curated lists (`trending`, `indian`, `anime`, `top_rated`, `action`, `comedy`, `scifi`, `horror`, `upcoming`, `popular`) |
| `GET` | `/catalog/browse` | `type`, `language`, `sort`, `year`, `genre`, `country`, `region`, `page` | Paginated discovery for `movie`, `tv`, `anime`, and `indian` |
| `GET` | `/catalog/movies/:sourceId` | `region` | Normalized movie detail, credits, videos, regional watch offers, and similar titles |
| `GET` | `/catalog/dna/:sourceId` | — | 5-axis Film DNA vector (`action`, `emotion`, `tension`, `thought`, `lighthearted`) and percentages |
| `GET` | `/catalog/series/:sourceId` | `region` | Normalized TV series detail, creators, networks, and season summaries |
| `GET` | `/catalog/series/:sourceId/seasons/:number` | — | Selected season episodes with exact runtimes and upcoming flags |
| `GET` | `/catalog/people/search` | `q` | People search for actors and directors |
| `GET` | `/catalog/people/:id` | — | Person profile and merged-role filmography |
| `GET` | `/catalog/search` | `q`, `type`, `page`, `region`, `language`, `year` | Movie, TV, or `multi` search with discriminated people hits |
| `GET` | `/catalog/autocomplete` | `q`, `type` | Quick title suggestions for Compare and Movie Night |
| `GET` | `/catalog/time-slot` | `minutesAvailable`, `buffer`, `grace`, `mode`, `region`, `language`, `pinnedKey` | Single and double-feature runtime fitting (hydrates max 10 candidates) |
| `GET` | `/catalog/moods` | `mood`, `energy`, `pace`, `language`, `genres`, `type` | Deterministic, explainable mood ranking |
| `GET` | `/catalog/discover/cast` | `ids`, `match`, `type` | Shared credits for 1–4 person IDs (`all` or `any`) |
| `GET` | `/catalog/genres` | `ids`, `match`, `type`, `page` | Genre intersection (`all`) or union (`any`) using media-specific dictionaries |
| `GET` | `/catalog/multi` | `keys` (or legacy `ids`), `region` | Multi-title lookup for up to 4 distinct keys (`movie:42,tv:42`) with per-item error isolation |
| `GET` | `/catalog/calendar` | `month`, `region`, `page` | Monthly regional theatrical releases and original TV air dates |

## Reliability & Error Policy

- **Concurrency & Caching**: `tmdbClient.js` coalesces identical in-flight requests, caps upstream concurrency at `3`, and caches responses in a bounded `MemoryCache` (500 entries, absolute TTL).
- **Error Responses**: Malformed IDs, invalid filters, or out-of-range pages return `400` before any upstream call. Upstream statuses map safely to `404` (not found), `429` (with `Retry-After`), `502` (upstream unavailable), and `504` (timeout) without leaking API keys or query strings.
