# ThiraiView Architecture

ThiraiView is an account-free cinema discovery platform built as a decoupled **React 18 + Vite** frontend and a stateless **Node.js + Express 5** catalog API.

## System Overview

- **Frontend (`Frontend/`)**: React 18, Vite, Tailwind CSS 4, React Router, Axios, Framer Motion, and Lucide React.
- **Backend (`Backend/`)**: CommonJS Express 5 server proxying TMDB v3 endpoints with input validation, request coalescing, bounded concurrency, and normalized JSON contracts.
- **Observability (`monitoring/`)**: Helmet, compression, CORS allowlist, rate limiting, Winston logging, Prometheus `/metrics`, and optional Sentry error tracking.

## Typed Media Identity

Movie, TV series, and person IDs can share identical numeric TMDB IDs (for example `42`), so ThiraiView uses typed keys internally and in shared group URLs:

- **Movies**: `movie:<id>` internally, `/movies/tmdb:<id>` in routes.
- **TV Series**: `tv:<id>` internally, `/series/tmdb:<id>` in routes (with optional `?season=<n>&episode=<n>`).
- **People**: `person:<id>` internally, `/people/<id>` in routes.

## Frontend Application Routes

| Route | Page | Purpose |
| :--- | :--- | :--- |
| `/` | `Home` | Premiere carousel, *Across India*, *Director Spotlight*, *What Fits Tonight?* deck, discovery shortcuts, and *Series in Focus* |
| `/explore` | `Explore` | Hub for all 12 discovery tools, release-year archive, and curated collections |
| `/movies` | `Movies` | Paginated feature film catalogue with language, sort, and year filters |
| `/series` | `Series` | Paginated TV series catalogue |
| `/anime` | `Anime` | Japanese animation films and series (`ja`, genre `16`) |
| `/regional` | `Regional` | Indian cinema across Tamil, Malayalam, Hindi, Telugu, and Kannada |
| `/movies/:sourceId` | `MovieDetail` | Hero, decision strip, 5-axis Film DNA, credits, watch offers, metadata, and recommendations |
| `/series/:sourceId` | `SeriesDetail` | Series hero, season tabs, spoiler-concealed episodes, creators/cast, and offers |
| `/people/:id` | `PersonDetail` | Biography, merged-role filmography filters, and Cast Mixer handoff |
| `/search` | `Search` | Debounced multi-script search grouped by People, Movies, and Series |
| `/time-slot` | `TimeSlotPicker` | Exact duration, clock-time, buffer, 15m grace, and double-feature planner |
| `/moods` | `MoodExplorer` | Explainable mood ranking (*Tense*, *Reflective*, *Curious*, *Adrenaline*, *Uplifting*) |
| `/genre-blender` | `GenreBlender` | Separate Movie/TV genre dictionaries with All (intersection) / Any (union) modes |
| `/cast-mixer` | `CastMixer` | Shared credits across up to 4 actors or directors |
| `/compare` | `MovieComparator` | Side-by-side comparison of 2–4 movies or series |
| `/surprise` | `Surprise` | Repeat-free randomizer with Blind Pick mode |
| `/movie-night` | `MovieNight` | Pass-device private voting for 2–6 voters and 2–4 candidates |
| `/calendar` | `Calendar` | Monthly regional film releases and original TV premieres |
| `/preferences` | `Preferences` | Motion pause/resume, preferred language, provider region, and session reset |
| `*` | `NotFound` | 404 fallback |

## State & Motion Architecture

- **Session State (`SessionContext.jsx`)**: Stores non-sensitive preferences (`motionPaused`, `preferredLanguage`, `region`) in `sessionStorage` with an in-memory fallback if storage is denied. Comparison keys, Movie Night candidates, and private ballots are kept in memory; private ballot votes are never written to storage, URLs, or logs.
- **Motion State Machine**: Effective motion is enabled only when OS `prefers-reduced-motion` is off, session `motionPaused` is false, and the document is visible.
- **Request Policy**: Client GET responses are cached in a bounded in-memory map (max 100 entries, 5-minute absolute TTL) with a single transient retry owner and `AbortController` cancellation on route or selection changes.
