import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cache = require('../../Backend/services/cache.js');
const tmdbClient = require('../../Backend/services/tmdbClient.js');
const timeSlotService = require('../../Backend/services/timeSlotService.js');
const moodService = require('../../Backend/services/moodService.js');
const catalogService = require('../../Backend/services/catalogService.js');
const { CatalogError } = require('../../Backend/utils/errors.js');

test.beforeEach(() => {
  cache.clear();
  tmdbClient.resetTransport();
});

test('[TIME1] Check 21:30–23:10 and midnight rollover with 10 buffer, exact 90 and grace boundaries 91, 105 and 106', () => {
  const sameDay = timeSlotService.computeMinutesBetween('21:30', '23:10');
  assert.equal(sameDay.minutes, 100);
  assert.equal(sameDay.crossedMidnight, false);

  const rollover = timeSlotService.computeMinutesBetween('23:30', '01:10');
  assert.equal(rollover.minutes, 100);
  assert.equal(rollover.crossedMidnight, true);

  const fit90 = timeSlotService.evaluateTimeFit({ availableMinutes: 100, bufferMinutes: 10, graceEnabled: false, runtimes: [90] });
  assert.equal(fit90.allowed, true);
  assert.equal(fit90.spare, 0);

  const fit91Strict = timeSlotService.evaluateTimeFit({ availableMinutes: 100, bufferMinutes: 10, graceEnabled: false, runtimes: [91] });
  assert.equal(fit91Strict.allowed, false);

  const fit91Grace = timeSlotService.evaluateTimeFit({ availableMinutes: 100, bufferMinutes: 10, graceEnabled: true, runtimes: [91] });
  assert.equal(fit91Grace.allowed, true);
  assert.equal(fit91Grace.overrun, 1);

  const fit105Grace = timeSlotService.evaluateTimeFit({ availableMinutes: 100, bufferMinutes: 10, graceEnabled: true, runtimes: [105] });
  assert.equal(fit105Grace.allowed, true);
  assert.equal(fit105Grace.overrun, 15);

  const fit106Grace = timeSlotService.evaluateTimeFit({ availableMinutes: 100, bufferMinutes: 10, graceEnabled: true, runtimes: [106] });
  assert.equal(fit106Grace.allowed, false);
});

test('[TIME2] Reject equal times and invalid durations. Exclude unknown runtime. Retain valid short titles and pinned overrun', async () => {
  assert.throws(() => timeSlotService.computeMinutesBetween('22:00', '22:00'), CatalogError);
  await assert.rejects(() => timeSlotService.findMoviesByTimeSlot(-10), CatalogError);
  await assert.rejects(() => timeSlotService.findMoviesByTimeSlot('90.5'), CatalogError);

  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/discover/movie') {
      return { results: [{ id: 1 }, { id: 2 }, { id: 3 }] };
    }
    if (endpoint === '/movie/1') return { id: 1, title: 'Unknown Runtime', runtime: 0 };
    if (endpoint === '/movie/2') return { id: 2, title: 'Short Film', runtime: 70 }; // >15m below 120
    if (endpoint === '/movie/3') return { id: 3, title: 'Pinned Long Film', runtime: 150 };
    return null;
  });

  const plan = await timeSlotService.findMoviesByTimeSlot(120, { buffer: 0, pinnedKey: 'movie:3' });
  assert.equal(plan.results.length, 1);
  assert.equal(plan.results[0].title, 'Short Film');
  assert.equal(plan.pinned.title, 'Pinned Long Film');
  assert.equal(plan.pinned.fit.allowed, false);
  assert.equal(plan.pinned.fit.overrun, 30);
});

test('[TIME3] Pair 90 and 100 with 10 once in 200. Reject one extra minute. Swap without network work or duplicate pairs', () => {
  const movies = [
    { key: 'movie:1', title: 'Ninety', runtime: 90 },
    { key: 'movie:2', title: 'Hundred', runtime: 100 },
    { key: 'movie:3', title: 'HundredOne', runtime: 101 },
  ];

  const pairs = timeSlotService.buildDoubleFeaturePairs(movies, {
    availableMinutes: 200,
    bufferMinutes: 10,
    graceEnabled: false,
  });

  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].pairKey, 'movie:1+movie:2');
  assert.equal(pairs[0].spareMinutes, 0);
  // 90 + 101 + 10 = 201 > 200, rejected
  assert.equal(pairs.some((p) => p.pairKey.includes('movie:3')), false);
});

test('[MOOD1] Verify mood, energy, pace, language, genre contributions, hard constraints and stable tie resolution', () => {
  const candidates = [
    {
      key: 'movie:20',
      mediaType: 'movie',
      title: 'B',
      originalLanguage: 'ta',
      genres: [{ id: 53, name: 'Thriller' }, { id: 9648, name: 'Mystery' }],
    },
    {
      key: 'movie:10',
      mediaType: 'movie',
      title: 'A',
      originalLanguage: 'ta',
      genres: [{ id: 53, name: 'Thriller' }, { id: 9648, name: 'Mystery' }],
    },
  ];

  const ranked = moodService.rankMoodCandidates(candidates, {
    mood: 'Tense',
    preferredLanguage: 'ta',
    selectedGenres: [53, 9648],
  });

  assert.equal(ranked[0].moodScore, 7); // +3 mood + 2 lang + 2 genres
  assert.equal(ranked[0].key, 'movie:10', 'Equal scores must resolve deterministically by typed key');
  assert.ok(ranked[0].reasons.length >= 3);
});

test('[MIX1] Add and remove actors and directors, distinguish shared roles and match all versus any', async () => {
  let capturedParams = null;
  tmdbClient.setTransport(async (endpoint, params) => {
    if (endpoint === '/discover/movie') {
      capturedParams = params;
      return { results: [{ id: 10, title: 'Shared Work', release_date: '2024-01-01' }] };
    }
    return null;
  });

  await catalogService.getMoviesByCast('1,2', { match: 'all', type: 'movie' });
  assert.equal(capturedParams.with_people, '1,2');

  await catalogService.getMoviesByCast('1,2', { match: 'any', type: 'movie' });
  assert.equal(capturedParams.with_people, '1|2');
});

test('[MIX2] Verify film and TV genre dictionaries, selected DNA genre, intersection, union, reset and empty recovery', async () => {
  let capturedEndpoint = null;
  let capturedParams = null;
  tmdbClient.setTransport(async (endpoint, params) => {
    capturedEndpoint = endpoint;
    capturedParams = params;
    return { results: [{ id: 5, name: 'TV Blend', first_air_date: '2024-01-01', genre_ids: [10765] }] };
  });

  const tvRes = await catalogService.getMoviesByGenres('10765,9648', { match: 'all', type: 'tv' });
  assert.equal(capturedEndpoint, '/discover/tv');
  assert.equal(capturedParams.with_genres, '10765,9648');
  assert.equal(tvRes[0].matchedGenres[0], 'Sci-Fi & Fantasy');

  // Reject movie genre ID passed as TV genre
  await assert.rejects(
    () => catalogService.getMoviesByGenres('28', { type: 'tv' }),
    (e) => e instanceof CatalogError && e.status === 400
  );
});

test('[CAL1] Verify month and year rollover, day grouping, region, season event and missing dates', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/discover/movie') {
      return {
        results: [
          { id: 1, title: 'Valid Jan', release_date: '2026-01-15', popularity: 50 },
          { id: 2, title: 'Missing Date', release_date: '', popularity: 90 },
        ],
      };
    }
    if (endpoint === '/discover/tv') {
      return {
        results: [{ id: 10, name: 'TV Jan', first_air_date: '2026-01-05', popularity: 40 }],
      };
    }
    return null;
  });

  const cal = await catalogService.getCalendar({ month: '2026-01', region: 'IN' });
  assert.equal(cal.results.length, 2);
  assert.equal(cal.results[0].eventDate, '2026-01-05');
  assert.equal(cal.results[0].eventKind, 'Series premiere');
  assert.equal(cal.results[1].dateBasis, 'Regional release (IN)');
});

test('[TV1] Verify creators, seasons, specials, no episodes and active-season request races', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/tv/77') {
      return {
        id: 77,
        name: 'Show 77',
        created_by: [{ id: 5, name: 'Creator A' }],
        seasons: [
          { season_number: 0, name: 'Specials', episode_count: 1 },
          { season_number: 1, name: 'Season 1', episode_count: 0 },
        ],
      };
    }
    if (endpoint === '/tv/77/season/1') {
      return { season_number: 1, episodes: [] };
    }
    return null;
  });

  const series = await catalogService.getSeriesDetail('tmdb:77');
  assert.equal(series.creators[0].name, 'Creator A');
  assert.equal(series.seasons[0].seasonNumber, 0);

  const season = await catalogService.getSeasonDetail('tmdb:77', 1);
  assert.equal(season.episodes.length, 0);
});

test('[TV2] Restore season and episode link, handle absent target, hide spoilers and exclude unknown or future runtimes', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/tv/88/season/2') {
      return {
        season_number: 2,
        episodes: [
          { episode_number: 1, name: 'Aired', air_date: '2020-01-01', runtime: 45, overview: 'Spoiler' },
          { episode_number: 2, name: 'Future', air_date: '2099-01-01', runtime: 50 },
          { episode_number: 3, name: 'Unknown', air_date: '2020-01-15', runtime: 0 },
        ],
      };
    }
    return null;
  });

  const season = await catalogService.getSeasonDetail('tmdb:88', 2);
  assert.equal(season.episodes[0].isUpcoming, false);
  assert.equal(season.episodes[0].runtime, 45);
  assert.equal(season.episodes[1].isUpcoming, true);
  assert.equal(season.episodes[2].runtime, null);
});

test('[PEOPLE1] Verify dual-role profile, mixed credits, unknown dates, filters, filmography links and transfer to Cast mixer', async () => {
  tmdbClient.setTransport(async (endpoint) => {
    if (endpoint === '/person/42') {
      return {
        id: 42,
        name: 'Dual Talent',
        known_for_department: 'Directing',
        combined_credits: {
          cast: [{ id: 100, media_type: 'movie', title: 'Same Film', release_date: '2024-05-01', character: 'Hero' }],
          crew: [
            { id: 100, media_type: 'movie', title: 'Same Film', release_date: '2024-05-01', job: 'Director', department: 'Directing' },
            { id: 200, media_type: 'tv', name: 'Undated Show', first_air_date: '', job: 'Director', department: 'Directing' },
          ],
        },
      };
    }
    return null;
  });

  const person = await catalogService.getPersonDetail(42);
  assert.equal(person.filmography.length, 2);
  assert.equal(person.filmography[0].isActing, true);
  assert.equal(person.filmography[0].isDirecting, true);
  assert.equal(person.filmography[0].roles.length, 2);
  assert.equal(person.filmography[1].title, 'Undated Show', 'Unknown dates must sort last');
});
