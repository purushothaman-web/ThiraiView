# ThiraiView Deployment & Operations Guide

## Environment Configuration

### Backend (`Backend/.env`)
```env
PORT=5000
TMDB_API_KEY=your_tmdb_v3_api_key
TMDB_BASE_URL=https://api.themoviedb.org/3
NODE_ENV=production
FRONTEND_URL=https://thiraiview.vercel.app
```
Optional telemetry: `SENTRY_DSN`, `LOKI_URL`.

### Frontend (`Frontend/.env`)
```env
VITE_BACKEND_URL=https://your-backend-host.example.com
VITE_FRONTEND_URL=https://thiraiview.vercel.app
VITE_SITE_URL=https://thiraiview.vercel.app
```

## Hosting Setup

1. **Frontend (Vercel)**
   - Set **Root Directory** to `Frontend`.
   - Build command: `npm run build` (runs `scripts/generate-sitemap.mjs` followed by `vite build`).
   - Output directory: `dist`.
   - [Frontend/vercel.json](../Frontend/vercel.json) rewrites all client routes (`/(.*)`) to `/index.html` so direct links and browser refreshes work across all 19 routes.

2. **Backend (Render / Railway / Fly.io)**
   - Set **Root Directory** to `Backend`.
   - Start command: `npm start` (`node server.js`).
   - Set `FRONTEND_URL` to your exact Frontend origin for CORS.
   - Keep `TMDB_API_KEY` strictly on the Backend host.

## Verification

Run the automated quality gates from the repository root:
```sh
cd Frontend && npm run lint && npm run build
cd ..
node --test tests/acceptance/*.test.mjs
```

## Attribution

- Film, series, person, and image data provided by **TMDB**.
- Regional streaming, rental, and purchase availability attributed to **JustWatch** via TMDB.
- Local fonts (**Barlow Condensed** and **Manrope**) are licensed under SIL OFL 1.1 (`Frontend/public/fonts/`).
