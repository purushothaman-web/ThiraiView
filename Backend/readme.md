# ThiraiView Backend API

Stateless CommonJS Express 5 API for ThiraiView, proxying and normalizing TMDB data with bounded in-memory caching, request coalescing, and concurrency limits.

## Key Features

- **Typed Normalization**: Distinguishes `movie:<id>`, `tv:<id>`, and `person:<id>` with strict input validation (`utils/validators.js`) and safe error responses (`utils/errors.js`).
- **Resilient TMDB Client**: Coalesces concurrent identical requests, enforces max 3 upstream concurrent fetches, retries transient failures once within deadline, and respects `429 Retry-After`.
- **Time-Slot & Mood Engines**: Deterministic runtime planning (`timeSlotService.js`) including double-feature pairing, and explainable mood scoring (`moodService.js`).
- **Observability**: Helmet, compression, CORS allowlist, rate limiting, Winston logging, Prometheus `/metrics`, and optional Sentry error tracking.

## Setup

```bash
npm ci
cp .env.example .env
# Add TMDB_API_KEY to .env
npm run dev
```

## Endpoints (`/catalog`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/catalog/collection/:type` | Curated movie or TV collections |
| `GET` | `/catalog/browse` | Paginated catalogue (`movie`, `tv`, `anime`, `indian`) |
| `GET` | `/catalog/movies/:sourceId` | Normalized movie detail, credits, videos, offers, similar |
| `GET` | `/catalog/dna/:sourceId` | 5-axis Film DNA vector and percentages |
| `GET` | `/catalog/series/:sourceId` | Normalized TV series detail & season summaries |
| `GET` | `/catalog/series/:sourceId/seasons/:number` | Season episodes with exact runtimes & air dates |
| `GET` | `/catalog/people/search` & `/catalog/people/:id` | People search and merged-role filmography |
| `GET` | `/catalog/search` & `/catalog/autocomplete` | Movie, TV, and multi-entity search |
| `GET` | `/catalog/time-slot` | Single and double-feature time-window planner |
| `GET` | `/catalog/moods` | Explainable mood-ranked titles |
| `GET` | `/catalog/discover/cast` & `/catalog/genres` | Cast/director mixer and genre blender |
| `GET` | `/catalog/multi` | Multi-title lookup (`?keys=movie:42,tv:42`) |
| `GET` | `/catalog/calendar` | Monthly regional film & TV premiere calendar |
