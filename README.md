# ThiraiView

ThiraiView is an account-free cinematic film and TV series discovery platform powered by **TMDB** and a stateless **Node.js / Express** catalog API. It helps viewers choose what to watch tonight using exact time-window planning, explainable mood ranking, Film DNA analysis, genre and cast blending, side-by-side comparison, pass-device group voting, and canonical link sharing.

---

## Features

- **Cinematic Premiere & Hybrid Home (`/`)**: Full-bleed premiere carousel, *Across India* regional highlights, *Director Spotlight*, interactive *What Fits Tonight?* fanned poster deck (90 / 120 / 150 min strict), discovery shortcuts, and *Series in Focus*.
- **Single Film Experience (`/movies/:sourceId`)**: Full-bleed hero, expandable synopsis, decision strip (Share, Compare, Nominate, Play trailer, Check fit), 5-axis **Film DNA** radar chart + numerical table, Director & Cast credits, regional **Where to Watch** offers, production metadata, and related recommendations.
- **TV Series, Episodes & People (`/series/:sourceId`, `/people/:id`)**: Season selector (including Specials), spoiler-concealed episode plots & stills, exact episode runtime checks, and dual-role Acting/Directing filmographies.
- **12 Discovery & Decision Tools (`/explore`)**:
  - **Time Finder (`/time-slot`)**: Duration presets, custom minutes, Start/Finish clock times with midnight rollover, configurable buffers, 15-minute grace toggle, single & double-feature planning, and pinned title checks.
  - **Mood Explorer (`/moods`)**: *Tense*, *Reflective*, *Curious*, *Adrenaline*, and *Uplifting* modes with Energy/Pace controls and transparent score reasons.
  - **Genre Blender (`/genre-blender`)** & **Cast Mixer (`/cast-mixer`)**: Intersection (`All`) and union (`Any`) discovery for up to 4 genres or people.
  - **Compare (`/compare`)**: Side-by-side comparison of 2–4 movies or series with comparable runtime units and local highlights.
  - **Movie Night (`/movie-night`)**: Pass-device private voting for 2–6 voters and 2–4 candidates with tie handling.
  - **Surprise Me (`/surprise`)**: Repeat-free randomizer with Blind Pick mode.
  - **Release Calendar (`/calendar`)**: Monthly regional film releases and original TV premieres.
  - **Search (`/search`)** & **Preferences (`/preferences`)**: Multi-script search, motion pause/resume, preferred language, and provider region.

---

## Architecture

```text
ThiraiView/
├── Backend/                  # CommonJS Express 5 API & TMDB proxy
│   ├── routes/catalog.js     # Validated GET /catalog/* endpoints
│   ├── services/             # tmdbClient (coalescing, max-3 concurrency), cache, normalizers, timeSlot, mood
│   ├── utils/                # Strict input validators & sanitized CatalogError
│   └── server.js             # Helmet, CORS, rate limiting, Prometheus metrics, Sentry
├── Frontend/                 # React 18 + Vite + Tailwind CSS 4 + Framer Motion
│   ├── public/fonts/         # Local Barlow Condensed & Manrope TTFs + OFL licenses
│   ├── scripts/              # Sitemap & robots.txt generator
│   └── src/
│       ├── api/              # Bounded GET cache & typed catalog adapters
│       ├── components/       # CurtainMark, Navbar/BottomNav, MediaCard, ShareAction, RadarChart, TrailerModal
│       ├── context/          # SessionContext (preferences, motion state machine, compare & ballot state)
│       ├── motion/           # Shared Framer Motion variants & easing curves
│       ├── pages/            # All 19 routes + NotFound + ErrorBoundary
│       └── utils/            # Media formatters, canonical share builder, time-slot math
├── monitoring/               # Prometheus, Grafana & Loki configuration
├── tests/acceptance/         # 48 automated acceptance tests (node:test)
└── docs/                     # Architecture, API reference & deployment docs
```

---

## Setup Instructions

### Prerequisites
- **Node.js 24+**
- A free **TMDB v3 API Key**

### 1. Clone the Repository
```sh
git clone https://github.com/purushothaman-web/ThiraiView.git
cd ThiraiView
```

### 2. Backend Setup
```sh
cd Backend
npm ci
cp .env.example .env
# Set TMDB_API_KEY in Backend/.env
npm run dev
```
The API server starts on `http://localhost:5000`.

### 3. Frontend Setup
```sh
cd Frontend
npm ci
cp .env.example .env
npm run dev
```
The app runs at `http://localhost:5173`.

---

## Environment Variables

**`Backend/.env`**
```env
PORT=5000
TMDB_API_KEY=your_tmdb_v3_api_key
TMDB_BASE_URL=https://api.themoviedb.org/3
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```

**`Frontend/.env`**
```env
VITE_BACKEND_URL=http://localhost:5000
VITE_FRONTEND_URL=http://localhost:5173
VITE_SITE_URL=https://thiraiview.vercel.app
```

---

## API Usage

All endpoints are mounted under `/catalog`:
- `GET /catalog/collection/:type` (`trending`, `indian`, `anime`, `top_rated`, `action`, `comedy`, `scifi`, `horror`, `upcoming`, `popular`)
- `GET /catalog/browse` (`type`, `language`, `sort`, `year`, `genre`, `region`, `page`)
- `GET /catalog/movies/:sourceId` & `GET /catalog/dna/:sourceId`
- `GET /catalog/series/:sourceId` & `GET /catalog/series/:sourceId/seasons/:number`
- `GET /catalog/people/search?q=` & `GET /catalog/people/:id`
- `GET /catalog/search` & `GET /catalog/autocomplete`
- `GET /catalog/time-slot`, `GET /catalog/moods`, `GET /catalog/discover/cast`, `GET /catalog/genres`, `GET /catalog/multi`, `GET /catalog/calendar`

---

## Deployment

- **Frontend (Vercel):** Set `Root Directory` to `Frontend`, configure `VITE_BACKEND_URL` and `VITE_SITE_URL`, and use `Frontend/vercel.json` for SPA route rewrites.
- **Backend (Render / Railway / Fly.io):** Set `Root Directory` to `Backend`, configure `TMDB_API_KEY`, `FRONTEND_URL`, and `NODE_ENV=production`. Never expose `TMDB_API_KEY` in `Frontend/.env`.

---

## Verification & Documentation

From the repository root:
```sh
node --test tests/acceptance/*.test.mjs
```

- [Architecture Overview](docs/architecture.md)
- [Catalog API Reference](docs/api.md)
- [Deployment & Operations Guide](docs/deployment.md)
- [Backend API Notes](Backend/readme.md)

---

## Attribution & Licenses

- Film, series, person, and image metadata provided by **The Movie Database (TMDB)**.
- Regional streaming, rental, and purchase availability attributed to **JustWatch** via TMDB.
- Typography: **Barlow Condensed** and **Manrope** under the SIL Open Font License 1.1 (`Frontend/public/fonts/`).
