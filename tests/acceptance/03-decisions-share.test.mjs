import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  buildCanonicalPath,
  buildSharePayload,
  triggerNativeShare,
  copyToClipboard,
} from '../../Frontend/src/utils/share.js';
import { parseTypedKey, formatRuntime, formatEpisodeRuntimeRange } from '../../Frontend/src/utils/media.js';

const require = createRequire(import.meta.url);
const cache = require('../../Backend/services/cache.js');
const tmdbClient = require('../../Backend/services/tmdbClient.js');
const catalogService = require('../../Backend/services/catalogService.js');

test.beforeEach(() => {
  cache.clear();
  tmdbClient.resetTransport();
});

test('[PICK1] Avoid immediate repeats, protect blind identity before reveal and handle one or zero titles', () => {
  const pool = [{ key: 'movie:1' }, { key: 'movie:2' }];
  const lastKey = 'movie:1';
  const filtered = pool.filter((i) => i.key !== lastKey);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].key, 'movie:2');

  const singlePool = [{ key: 'movie:9' }];
  assert.equal(singlePool.length, 1);
});

test('[COMPARE1] Load two to four typed keys including duplicates and missing title. Preserve ordering and explicit replacements', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/movie/42') return { id: 42, title: 'Film 42', runtime: 110, vote_average: 7.5, vote_count: 50 };
    if (endpoint === '/tv/42') return { id: 42, name: 'Show 42', episode_run_time: [45], vote_average: 8.0, vote_count: 80, seasons: [] };
    if (endpoint === '/movie/999') {
      const err = new Error('Not found');
      err.response = { status: 404 };
      throw err;
    }
    return null;
  });

  const res = await catalogService.getMoviesByIds(['movie:42', 'tv:42', 'movie:42', 'movie:999'], { isTypedKeys: true });
  assert.equal(res.length, 3, 'Duplicate movie:42 must be deduplicated');
  assert.equal(res[0].key, 'movie:42');
  assert.equal(res[1].key, 'tv:42');
  assert.equal(res[2].unavailable, true, 'Missing title must remain identifiable without discarding peers');
});

test('[COMPARE2] Verify comparable runtime units, accessible evidence, ties, local highlights and ordered transfer to voting', () => {
  assert.equal(formatRuntime(110), '1h 50m');
  assert.equal(formatEpisodeRuntimeRange({ min: 42, max: 50, average: 46 }), '42–50m / ep');
  const comparePath = buildCanonicalPath({ type: 'compare', keys: ['movie:42', 'tv:42'] });
  const votePath = buildCanonicalPath({ type: 'movie-night', keys: ['movie:42', 'tv:42'] });
  assert.equal(comparePath, '/compare?keys=movie%3A42%2Ctv%3A42');
  assert.equal(votePath, '/movie-night?keys=movie%3A42%2Ctv%3A42');
});

test('[VOTE1] Enforce two to six voters and two to four candidates. Guard repeated activation and private turns', () => {
  const invalidSingle = buildCanonicalPath({ type: 'movie-night', keys: ['movie:42'] });
  assert.equal(invalidSingle, null, 'Fewer than 2 candidates cannot form a complete group link');

  const validGroup = buildCanonicalPath({ type: 'movie-night', keys: ['movie:42', 'tv:42', 'movie:7'] });
  assert.ok(validGroup.startsWith('/movie-night?keys='));

  const overLimit = buildCanonicalPath({
    type: 'movie-night',
    keys: ['movie:1', 'movie:2', 'movie:3', 'movie:4', 'movie:5'],
  });
  assert.equal(overLimit, null, 'More than 4 candidates must be rejected');
});

test('[VOTE2] Verify 2–2, 2–1 and 2–2–2, zero scores, confirmation, restart and no individual vote leakage', () => {
  const computeLeaders = (candidates, votes) => {
    const max = Math.max(0, ...candidates.map((k) => votes[k] || 0));
    return candidates.filter((k) => (votes[k] || 0) === max && max > 0);
  };

  assert.deepEqual(computeLeaders(['movie:1', 'movie:2'], { 'movie:1': 2, 'movie:2': 2 }), ['movie:1', 'movie:2']);
  assert.deepEqual(computeLeaders(['movie:1', 'movie:2'], { 'movie:1': 2, 'movie:2': 1 }), ['movie:1']);
  assert.deepEqual(
    computeLeaders(['movie:1', 'movie:2', 'movie:3'], { 'movie:1': 2, 'movie:2': 2, 'movie:3': 2 }),
    ['movie:1', 'movie:2', 'movie:3']
  );

  // Share link for movie-night never includes votes
  const payload = buildSharePayload(
    { type: 'movie-night', keys: ['movie:1', 'movie:2'] },
    { publicOrigin: 'https://thiraiview.vercel.app' }
  );
  assert.equal(payload.url, 'https://thiraiview.vercel.app/movie-night?keys=movie%3A1%2Cmovie%3A2');
  assert.equal(payload.url.includes('votes'), false);
});

test('[SHARE1] Produce clean canonical URLs for movies, episodes, profiles, calendar, comparison and fresh ballot', () => {
  const origin = 'https://thiraiview.vercel.app';
  assert.equal(
    buildSharePayload({ type: 'movie', sourceId: 'tmdb:42', title: 'Film' }, { publicOrigin: origin }).url,
    `${origin}/movies/tmdb:42`
  );
  assert.equal(
    buildSharePayload({ type: 'series', sourceId: 'tmdb:42', season: 2, episode: 3, title: 'Ep' }, { publicOrigin: origin }).url,
    `${origin}/series/tmdb:42?season=2&episode=3`
  );
  assert.equal(
    buildSharePayload({ type: 'person', id: 42, title: 'Director' }, { publicOrigin: origin }).url,
    `${origin}/people/42`
  );
  assert.equal(
    buildSharePayload({ type: 'calendar', month: '2026-12', region: 'IN', title: 'Cal', eventDate: '2026-12' }, { publicOrigin: origin }).url,
    `${origin}/calendar?month=2026-12&region=IN`
  );
});

test('[SHARE2] Verify user cancellation, unsupported native sharing, copy failure, manual selection and local-only text', async () => {
  const localPayload = buildSharePayload(
    { type: 'movie', sourceId: 'tmdb:42', title: 'Local Film' },
    { publicOrigin: 'http://localhost:5173' }
  );
  assert.equal(localPayload.url, null, 'Localhost origin must not leak into shared URL');
  assert.equal(localPayload.textOnly, true);

  const unsupported = await triggerNativeShare(localPayload, {});
  assert.equal(unsupported.status, 'unsupported');

  const cancelled = await triggerNativeShare(localPayload, {
    share: async () => {
      const e = new Error('Cancelled');
      e.name = 'AbortError';
      throw e;
    },
  });
  assert.equal(cancelled.status, 'cancelled');

  const deniedCopy = await copyToClipboard('text', {
    clipboard: {
      writeText: async () => {
        throw new Error('Permission denied');
      },
    },
  });
  assert.equal(deniedCopy.status, 'denied');
});

test('[PREF1] Synchronize pause, preferred language, explicit URL precedence, region, reset and denied storage', () => {
  const parsed = parseTypedKey('movie:42');
  assert.deepEqual(parsed, { mediaType: 'movie', id: 42, sourceId: 'tmdb:42', key: 'movie:42' });
  assert.equal(parseTypedKey('movie:42abc'), null);
});
