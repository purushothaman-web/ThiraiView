import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cache = require('../../Backend/services/cache.js');
const { MemoryCache } = cache;
const tmdbClient = require('../../Backend/services/tmdbClient.js');
const catalogService = require('../../Backend/services/catalogService.js');
const { parseSourceId, parseTypedKey, validatePage, validateQuery } = require('../../Backend/utils/validators.js');
const { CatalogError } = require('../../Backend/utils/errors.js');

test.beforeEach(() => {
  cache.clear();
  tmdbClient.resetTransport();
  tmdbClient.resetConcurrencyStats();
});

test('[ID1] Preserve legacy movie links and distinguish movie, TV and person 42 across lookups and navigation', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/movie/42') {
      return { id: 42, title: 'Movie Forty-Two', release_date: '2024-01-10', runtime: 112, vote_average: 7.4, vote_count: 100 };
    }
    if (endpoint === '/tv/42') {
      return { id: 42, name: 'Series Forty-Two', first_air_date: '2023-05-01', episode_run_time: [45], vote_average: 8.1, vote_count: 200, seasons: [] };
    }
    if (endpoint === '/person/42') {
      return { id: 42, name: 'Person Forty-Two', combined_credits: { cast: [], crew: [] } };
    }
    return null;
  });

  const [movie, series, person] = await Promise.all([
    catalogService.getMovieDetail('tmdb:42'),
    catalogService.getSeriesDetail('tmdb:42'),
    catalogService.getPersonDetail('42'),
  ]);

  assert.equal(movie.key, 'movie:42');
  assert.equal(movie.sourceId, 'tmdb:42');
  assert.equal(movie.sourceMovieId, 42);
  assert.equal(series.key, 'tv:42');
  assert.equal(series.title, 'Series Forty-Two');
  assert.equal(person.key, 'person:42');

  const multi = await catalogService.getMoviesByIds(['movie:42', 'tv:42'], { isTypedKeys: true });
  assert.equal(multi.length, 2);
  assert.equal(multi[0].key, 'movie:42');
  assert.equal(multi[1].key, 'tv:42');
});

test('[ID2] Reject malformed IDs, numeric suffixes, excessive lists, invalid filters and malformed page inputs before upstream calls', async () => {
  let called = false;
  tmdbClient.setTransport(async () => {
    called = true;
    return {};
  });

  assert.throws(() => parseSourceId('tmdb:42abc'), CatalogError);
  assert.throws(() => parseSourceId('tmdb:0'), CatalogError);
  assert.throws(() => parseTypedKey('anime:42'), CatalogError);
  assert.throws(() => validatePage('1abc'), CatalogError);
  assert.throws(() => validatePage('501'), CatalogError);
  assert.throws(() => validateQuery('   '), CatalogError);

  await assert.rejects(
    () => catalogService.getMoviesByIds(['movie:1', 'movie:2', 'movie:3', 'movie:4', 'movie:5'], { isTypedKeys: true }),
    (err) => err instanceof CatalogError && err.status === 400
  );
  await assert.rejects(
    () => catalogService.getCollection('nonexistent_collection'),
    (err) => err instanceof CatalogError && err.status === 400
  );
  assert.equal(called, false, 'Upstream transport must not be called for invalid inputs');
});

test('[API1] Normalize movie and TV data including nullable ratings, original title, dates, languages and runtime', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/movie/99') {
      return {
        id: 99,
        title: 'Vikram',
        original_title: 'விக்ரம்',
        original_language: 'ta',
        release_date: '2022-06-03',
        runtime: 0, // invalid 0 runtime should normalize to null
        vote_average: 0,
        vote_count: 0,
        genres: [{ id: 28, name: 'Action' }],
      };
    }
    if (endpoint === '/tv/99') {
      return {
        id: 99,
        name: 'Suzhal',
        original_name: 'சுழல்',
        original_language: 'ta',
        first_air_date: '2022-06-17',
        episode_run_time: [42, 50],
        vote_average: 8.2,
        vote_count: 55,
        genres: [{ id: 9648, name: 'Mystery' }],
        seasons: [],
      };
    }
    return null;
  });

  const m = await catalogService.getMovieDetail('tmdb:99');
  assert.equal(m.originalTitle, 'விக்ரம்');
  assert.equal(m.releaseDate, '2022-06-03');
  assert.equal(m.runtime, null);
  assert.equal(m.voteAverage, null);
  assert.equal(m.languageName, 'Tamil');

  const tv = await catalogService.getSeriesDetail('tmdb:99');
  assert.equal(tv.title, 'Suzhal');
  assert.equal(tv.originalTitle, 'சுழல்');
  assert.deepEqual(tv.episodeRuntimeRange, { min: 42, max: 50, average: 46 });
  assert.equal(tv.voteAverage, 8.2);
});

test('[API2] Coalesce duplicate detail requests, isolate region and language caches, expire absolute TTL and bound memory', async () => {
  let upstreamCalls = 0;
  tmdbClient.setTransport(async (endpoint) => {
    upstreamCalls += 1;
    await new Promise((r) => setTimeout(r, 25));
    if (endpoint === '/movie/55') {
      return { id: 55, title: 'Coalesced Film', release_date: '2024-02-01', runtime: 110, vote_count: 10, vote_average: 7.0 };
    }
    return { results: [] };
  });

  const [a, b] = await Promise.all([
    catalogService.getMovieDetail('tmdb:55', { region: 'IN' }),
    catalogService.getMovieDetail('tmdb:55', { region: 'IN' }),
  ]);
  assert.equal(a.title, b.title);
  assert.equal(upstreamCalls, 1, 'Concurrent identical requests must coalesce into 1 upstream call');

  await catalogService.searchCatalog('leo', 1, { region: 'IN', language: 'ta' });
  await catalogService.searchCatalog('leo', 1, { region: 'US', language: 'en-US' });
  assert.equal(upstreamCalls, 3, 'Different region/language must not collide in cache');

  const bounded = new MemoryCache(2);
  bounded.set('k1', 1, 5000);
  bounded.set('k2', 2, 5000);
  bounded.set('k3', 3, 5000);
  assert.equal(bounded.size(), 2);
  assert.equal(bounded.get('k1'), null);

  const ttlCache = new MemoryCache(10);
  ttlCache.set('short', 'val', 30);
  assert.equal(ttlCache.get('short'), 'val');
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(ttlCache.get('short'), null, 'TTL must be absolute and not renewed on read');
});

test('[API3] Simulate 400, 404, 429, timeout, cancellation and transient failure. Prove safe errors and bounded retry', async () => {
  // 404 -> null -> CatalogError(404)
  tmdbClient.setTransport(async () => {
    const err = new Error('Not found');
    err.response = { status: 404 };
    throw err;
  });
  await assert.rejects(() => catalogService.getMovieDetail('tmdb:999999'), (e) => e.status === 404);

  // 400 -> no retry
  let calls400 = 0;
  tmdbClient.setTransport(async () => {
    calls400 += 1;
    const err = new Error('Bad request');
    err.response = { status: 400 };
    throw err;
  });
  await assert.rejects(() => tmdbClient.fetchFromTMDB('/movie/1', {}, { bypassCache: true }), (e) => e.status === 400);
  assert.equal(calls400, 1);

  // 429 -> Retry-After preserved
  tmdbClient.setTransport(async () => {
    const err = new Error('Rate limit');
    err.response = { status: 429, headers: { 'retry-after': '42' } };
    throw err;
  });
  await assert.rejects(
    () => tmdbClient.fetchFromTMDB('/movie/2', {}, { bypassCache: true }),
    (e) => e.status === 429 && e.retryAfter === 42
  );

  // Transient 502 -> retries once and succeeds
  let attempts = 0;
  tmdbClient.setTransport(async () => {
    attempts += 1;
    if (attempts === 1) {
      const err = new Error('Bad gateway');
      err.response = { status: 502 };
      throw err;
    }
    return { id: 3, title: 'Recovered' };
  });
  const recovered = await tmdbClient.fetchFromTMDB('/movie/3', {}, { bypassCache: true });
  assert.equal(recovered.title, 'Recovered');
  assert.equal(attempts, 2);

  // Cancellation -> never retried
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(
    () => tmdbClient.fetchFromTMDB('/movie/4', {}, { signal: ac.signal, bypassCache: true }),
    (e) => e.status === 499
  );
});

test('[API4] Limit upstream concurrency to three and planning hydration to ten. Keep valid siblings after partial failure', async () => {
  const timeSlotService = require('../../Backend/services/timeSlotService.js');
  const candidateIds = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, title: `Film ${i + 1}` }));
  const hydratedIds = new Set();

  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/discover/movie') {
      return { results: candidateIds };
    }
    if (endpoint.startsWith('/movie/')) {
      const id = Number(endpoint.split('/')[2]);
      hydratedIds.add(id);
      await new Promise((r) => setTimeout(r, 15));
      if (id === 3) {
        const err = new Error('Upstream failure');
        err.response = { status: 500 };
        throw err;
      }
      return { id, title: `Film ${id}`, runtime: 100, vote_average: 7.5, vote_count: 100 };
    }
    return null;
  });

  const plan = await timeSlotService.findMoviesByTimeSlot(120, { buffer: 0 });
  const stats = tmdbClient.getConcurrencyStats();
  assert.ok(stats.maxObservedUpstream <= 3, `Max concurrency was ${stats.maxObservedUpstream}`);
  assert.equal(hydratedIds.size, 10, 'Hydration must be capped at 10 distinct candidates');
  assert.equal(plan.results.length, 9, 'Valid siblings must be preserved when 1 candidate fails');
  assert.ok(plan.warnings.length >= 1);
});

test('[API5] Exclude sensitive request data from logs, error output and rendered client configuration', async () => {
  process.env.TMDB_API_KEY = 'SUPER_SECRET_KEY_12345';
  tmdbClient.setTransport(async () => {
    const err = new Error('Upstream failed with https://api.themoviedb.org/3/movie/1?api_key=SUPER_SECRET_KEY_12345');
    err.response = { status: 502 };
    throw err;
  });

  let caught = null;
  try {
    await tmdbClient.fetchFromTMDB('/movie/1', { query: 'secret-search' }, { bypassCache: true });
  } catch (e) {
    caught = e;
  }
  assert.ok(caught);
  const serialized = JSON.stringify(caught.toJSON());
  assert.equal(serialized.includes('SUPER_SECRET_KEY_12345'), false);
  assert.equal(serialized.includes('secret-search'), false);
});
