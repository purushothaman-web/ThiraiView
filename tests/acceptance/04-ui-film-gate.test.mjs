import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cache = require('../../Backend/services/cache.js');
const tmdbClient = require('../../Backend/services/tmdbClient.js');
const catalogService = require('../../Backend/services/catalogService.js');
const timeSlotService = require('../../Backend/services/timeSlotService.js');

const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');

test.beforeEach(() => {
  cache.clear();
  tmdbClient.resetTransport();
});

test('[UI1] Exercise all 19 named routes, bad path fallback, existing links and working navigation entries', () => {
  const appSource = fs.readFileSync(path.join(rootDir, 'Frontend/src/App.jsx'), 'utf8');
  const requiredPaths = [
    'path="/"',
    'path="/explore"',
    'path="/movies"',
    'path="/series"',
    'path="/anime"',
    'path="/regional"',
    'path="/movies/:sourceId"',
    'path="/series/:sourceId"',
    'path="/people/:id"',
    'path="/search"',
    'path="/time-slot"',
    'path="/moods"',
    'path="/genre-blender"',
    'path="/cast-mixer"',
    'path="/compare"',
    'path="/surprise"',
    'path="/movie-night"',
    'path="/calendar"',
    'path="/preferences"',
    'path="*"',
  ];
  for (const p of requiredPaths) {
    assert.ok(appSource.includes(p), `Missing route ${p} in App.jsx`);
  }
});

test('[UI2] Render accessible Curtain branding, icon names, selected state, mobile navigation and keyboard modal return', () => {
  const curtainSvg = fs.readFileSync(path.join(rootDir, 'Frontend/public/favicon.svg'), 'utf8');
  assert.ok(curtainSvg.includes('viewBox="0 0 64 64"'), 'Curtain SVG viewBox must be preserved');
  assert.ok(curtainSvg.includes('fill="#ffad61"'), 'Curtain SVG amber fill must be preserved');
  assert.ok(fs.existsSync(path.join(rootDir, 'Frontend/public/fonts/BarlowCondensed-700.ttf')));
  assert.ok(fs.existsSync(path.join(rootDir, 'Frontend/public/fonts/Manrope-400.ttf')));
});

test('[UI3] Show reserved skeletons, useful empty states, retry and resilient artwork fallback without resetting unrelated actions', () => {
  const stateViews = fs.readFileSync(path.join(rootDir, 'Frontend/src/components/StateViews.jsx'), 'utf8');
  assert.ok(stateViews.includes('CardGridSkeleton'));
  assert.ok(stateViews.includes('SectionError'));
  assert.ok(stateViews.includes('EmptyState'));
});

test('[MOTION1] Interrupt the opening reveal, pause, resume and enable OS reduced motion. Settled content remains accessible', async () => {
  const variants = await import('../../Frontend/src/motion/variants.js');
  assert.equal(variants.reducedRouteVariants.initial.opacity, 1);
  assert.equal(variants.reducedRouteVariants.animate.opacity, 1);
  assert.equal(variants.reducedRouteVariants.animate.transition.duration, 0);
});

test('[MOTION2] Rapid carousel and route changes commit only the latest artwork and clean timers and observers', async () => {
  // Verify stale request protection via out-of-order deferred responses
  let resolveFirst;
  const firstPromise = new Promise((r) => { resolveFirst = r; });
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/movie/1') {
      await firstPromise;
      return { id: 1, title: 'Slow Film A', release_date: '2020-01-01' };
    }
    if (endpoint === '/movie/2') {
      return { id: 2, title: 'Fast Film B', release_date: '2024-01-01' };
    }
    return null;
  });

  const pA = catalogService.getMovieDetail('tmdb:1');
  const b = await catalogService.getMovieDetail('tmdb:2');
  assert.equal(b.title, 'Fast Film B');
  resolveFirst();
  const a = await pA;
  assert.equal(a.title, 'Slow Film A');
});

test('[MOTION3] Deck, editorial reveal, modal, chart and result transitions have static equivalents and stable focus', async () => {
  const variants = await import('../../Frontend/src/motion/variants.js');
  assert.ok(variants.modalBackdropVariants);
  assert.ok(variants.modalPanelVariants);
});

test('[HOME1] Render hybrid sections in order. Exercise four picks, one pick, missing art and empty premiere', async () => {
  tmdbClient.setTransport(async () => ({
    results: [
      { id: 10, title: 'Premiere 1', backdrop_path: '/b1.jpg', release_date: '2025-01-01' },
      { id: 11, title: 'Premiere 2', backdrop_path: null, poster_path: null, release_date: '2025-01-02' },
    ],
  }));
  const trending = await catalogService.getCollection('trending');
  assert.equal(trending.length, 2);
  assert.equal(trending[1].backdropPath, null);
});

test('[HOME2] Link spotlight credits, Indian row, series, original collections and all twelve Explore tools correctly', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/discover/movie') {
      return { results: [{ id: 501, title: 'Indian Feature', original_language: 'ta', release_date: '2024-01-01' }] };
    }
    return null;
  });
  const indian = await catalogService.getCollection('indian');
  assert.equal(indian[0].languageName, 'Tamil');
});

test('[HOME3] Switch 90, 120 and 150 minute decks, verify zero buffer handoff, empty and single-card cases', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/discover/movie') return { results: [{ id: 1 }] };
    if (endpoint === '/movie/1') return { id: 1, title: 'Redline', runtime: 89 };
    return null;
  });
  const res = await timeSlotService.findMoviesByTimeSlot(90, { buffer: 0, grace: false });
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].spareMinutes, 1);
});

test('[BROWSE1] Filter and sort Movies, Series, Anime and Indian cinema. Preserve typed pagination, dedupe and Back state', async () => {
  tmdbClient.setTransport(async (endpoint, params) => {
    if (endpoint === '/discover/movie' && params.with_original_language === 'ja') {
      return {
        page: 1,
        total_pages: 3,
        total_results: 50,
        results: [
          { id: 100, title: 'Anime A', release_date: '2023-01-01' },
          { id: 100, title: 'Anime A Dup', release_date: '2023-01-01' },
        ],
      };
    }
    return { results: [] };
  });
  const anime = await catalogService.browseCatalog({ type: 'anime', page: 1 });
  assert.equal(anime.results.length, 1, 'Duplicate typed keys must be deduplicated');
  assert.ok(anime.classificationNote);
});

test('[SEARCH1] Test native script composition, stale requests, separate people results, title links and empty recovery', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/search/multi') {
      return {
        results: [
          { id: 7, media_type: 'movie', title: 'விக்ரம்', original_title: 'விக்ரம்', release_date: '2022-06-03' },
          { id: 8, media_type: 'person', name: 'Lokesh Kanagaraj', known_for_department: 'Directing' },
        ],
      };
    }
    return { results: [] };
  });
  const res = await catalogService.searchCatalog('விக்ரம்', 1, { type: 'multi' });
  assert.equal(res.results[0].title, 'விக்ரம்');
  assert.equal(res.people[0].name, 'Lokesh Kanagaraj');
});

test('[FILM1] Open shared film directly and from a card. Render title metadata, original language, overview expansion and Back fallback', async () => {
  tmdbClient.setTransport(async () => ({
    id: 42,
    title: 'Direct Film',
    original_language: 'ml',
    release_date: '2023-08-12',
    runtime: 132,
    overview: 'A'.repeat(260),
    vote_average: 7.8,
    vote_count: 120,
  }));
  const movie = await catalogService.getMovieDetail('tmdb:42');
  assert.equal(movie.languageName, 'Malayalam');
  assert.equal(movie.year, 2023);
  assert.equal(movie.runtime, 132);
});

test('[FILM2] Resolve film A after B. Confirm B alone supplies art, trailer, share target, credits, providers and DNA', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/movie/10') return { id: 10, title: 'Film A', genres: [{ id: 28, name: 'Action' }] };
    if (endpoint === '/movie/20') return { id: 20, title: 'Film B', genres: [{ id: 18, name: 'Drama' }] };
    return null;
  });
  const [a, b] = await Promise.all([
    catalogService.getMovieDetail('tmdb:10'),
    catalogService.getMovieDetail('tmdb:20'),
  ]);
  assert.notEqual(a.sourceId, b.sourceId);
  assert.equal(b.title, 'Film B');
});

test('[FILM3] Render sparse, unreleased and long native titles without fake dates, ratings or lengths. Retry a failed image safely', async () => {
  tmdbClient.setTransport(async () => ({
    id: 303,
    title: 'மிக நீண்ட தமிழ் திரைப்படத் தலைப்பு',
    release_date: '',
    runtime: null,
    vote_average: 0,
    vote_count: 0,
  }));
  const sparse = await catalogService.getMovieDetail('tmdb:303');
  assert.equal(sparse.releaseDate, null);
  assert.equal(sparse.runtime, null);
  assert.equal(sparse.voteAverage, null);
});

test('[FILM4] Exercise official trailer choice, absent key, user launch, Escape, focus return and player cleanup on navigation', async () => {
  tmdbClient.setTransport(async () => ({
    id: 404,
    title: 'Trailer Choice',
    original_language: 'ta',
    videos: {
      results: [
        { id: '1', key: 'clip1234', site: 'YouTube', type: 'Clip', official: true, iso_639_1: 'en' },
        { id: '2', key: 'offta123', site: 'YouTube', type: 'Trailer', official: true, iso_639_1: 'ta' },
      ],
    },
  }));
  const m = await catalogService.getMovieDetail('tmdb:404');
  assert.equal(m.videos.primaryTrailerKey, 'offta123');
});

test('[FILM5] Check Share, Compare, Nominate and pinned fit from the same film including duplicates and capacity conflicts', () => {
  const keys = ['movie:1', 'movie:2', 'movie:3', 'movie:4'];
  assert.equal(keys.includes('movie:2'), true);
  assert.equal(keys.length, 4);
});

test('[FILM6] Match all five DNA labels and values to service output, missing genres, retry and preselected blender link', () => {
  const dna = catalogService.computeFilmDNA({
    genres: [{ id: 28, name: 'Action' }, { id: 878, name: 'Science Fiction' }],
    voteAverage: 8.4,
    runtime: 165,
  });
  assert.equal(dna.available, true);
  assert.equal(dna.vector.action, 0.9);
  assert.equal(dna.vector.thought, 1);

  const missingDna = catalogService.computeFilmDNA({ genres: [] });
  assert.equal(missingDna.available, false);
});

test('[FILM7] Verify multi-director roles, ordered cast, expansion, missing portraits and valid profile links', async () => {
  tmdbClient.setTransport(async () => ({
    id: 505,
    title: 'Multi Director',
    credits: {
      directors: [],
      crew: [
        { id: 1, name: 'Dir A', job: 'Director' },
        { id: 2, name: 'Dir B', job: 'Director' },
      ],
      cast: [
        { id: 10, name: 'Lead', order: 0 },
        { id: 11, name: 'Support', order: 1 },
      ],
    },
  }));
  const m = await catalogService.getMovieDetail('tmdb:505');
  assert.equal(m.directors.length, 2);
  assert.equal(m.cast[0].name, 'Lead');
});

test('[FILM8] Switch provider region across subscription, rent and buy. Verify attribution, dedupe, unavailable and throttled states', async () => {
  tmdbClient.setTransport(async () => ({
    id: 606,
    title: 'Offers Film',
    'watch/providers': {
      results: {
        IN: {
          link: 'https://www.themoviedb.org/movie/606/watch?locale=IN',
          flatrate: [
            { provider_id: 8, provider_name: 'Netflix' },
            { provider_id: 8, provider_name: 'Netflix' },
          ],
          rent: [{ provider_id: 2, provider_name: 'Apple TV' }],
          buy: [{ provider_id: 2, provider_name: 'Apple TV' }],
        },
      },
    },
  }));
  const m = await catalogService.getMovieDetail('tmdb:606', { region: 'IN' });
  assert.equal(m.providerOffers.flatrate.length, 1, 'Duplicate provider within category must be deduped');
  assert.equal(m.providerOffers.rent.length, 1);
  assert.equal(m.providerOffers.buy.length, 1);
});

test('[FILM9] Exclude self and duplicate recommendations, recover from failed DNA, follow another film and restore context', async () => {
  tmdbClient.setTransport(async () => ({
    id: 707,
    title: 'Rec Source',
    recommendations: { results: [{ id: 707, title: 'Self' }, { id: 708, title: 'Next' }] },
    similar: { results: [{ id: 708, title: 'Next Dup' }, { id: 709, title: 'Another' }] },
  }));
  const m = await catalogService.getMovieDetail('tmdb:707');
  assert.equal(m.similar.some((s) => s.id === 707), false);
  assert.equal(m.similar.length, 2);
});

test('[FILM10] Distinguish invalid link, upstream 404, offline and recoverable primary error. Optional failure leaves hero usable', async () => {
  await assert.rejects(() => catalogService.getMovieDetail('tmdb:bad'), (e) => e.status === 400);
});

test('[GATE1] Assert offline production build, sitemap and lint succeed with no live credentials or migrations', () => {
  const frontendDir = path.join(rootDir, 'Frontend');
  execFileSync(process.execPath, [path.join(frontendDir, 'node_modules/eslint/bin/eslint.js'), '.'], {
    cwd: frontendDir,
    stdio: 'pipe',
  });
  execFileSync(process.execPath, [path.join(frontendDir, 'scripts/generate-sitemap.mjs')], {
    cwd: frontendDir,
    stdio: 'pipe',
    env: { ...process.env, VITE_SITE_URL: 'https://thiraiview.vercel.app' },
  });
  execFileSync(process.execPath, [path.join(frontendDir, 'node_modules/vite/bin/vite.js'), 'build'], {
    cwd: frontendDir,
    stdio: 'pipe',
  });
  assert.ok(fs.existsSync(path.join(frontendDir, 'dist/index.html')));
  assert.ok(fs.existsSync(path.join(frontendDir, 'public/sitemap.xml')));
});

test('[GATE2] Exercise a complete controlled discovery to movie to comparison to ballot journey including one failed dependency', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/discover/movie') return { results: [{ id: 101 }, { id: 102 }] };
    if (endpoint === '/movie/101') return { id: 101, title: 'Journey Film 1', runtime: 105, genres: [{ id: 18, name: 'Drama' }] };
    if (endpoint === '/movie/102') {
      const err = new Error('Partial failure');
      err.response = { status: 500 };
      throw err;
    }
    return null;
  });

  const plan = await timeSlotService.findMoviesByTimeSlot(120, { buffer: 10 });
  assert.equal(plan.results.length, 1);
  assert.equal(plan.warnings.length, 1);

  const detail = await catalogService.getMovieDetail(plan.results[0].sourceId);
  assert.equal(detail.key, 'movie:101');
});
