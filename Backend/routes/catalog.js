const express = require('express');
const router = express.Router();
const catalogService = require('../services/catalogService');
const timeSlotService = require('../services/timeSlotService');
const moodService = require('../services/moodService');
const { CatalogError } = require('../utils/errors');

// Allow Vercel Edge / CDN caching on read-only catalog responses; errors override to no-store
router.use((req, res, next) => {
  if (req.method === 'GET') {
    res.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  }
  next();
});

function handleRouteError(res, err) {
  res.set('Cache-Control', 'no-store');
  if (err instanceof CatalogError) {
    if (err.retryAfter) {
      res.set('Retry-After', String(err.retryAfter));
    }
    return res.status(err.status === 499 ? 499 : err.status).json(err.toJSON());
  }
  return res.status(500).json({ error: 'Catalog service error', code: 'INTERNAL_ERROR' });
}

function attachAbortSignal(req) {
  const controller = new AbortController();
  req.on('close', () => {
    if (!req.complete) controller.abort();
  });
  return controller.signal;
}

// GET /catalog/search
router.get('/search', async (req, res) => {
  try {
    const { q, page, region, language, year, type } = req.query;
    const signal = attachAbortSignal(req);
    const results = await catalogService.searchCatalog(q, page || 1, { region, language, year, type }, { signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/autocomplete
router.get('/autocomplete', async (req, res) => {
  try {
    const { q, type } = req.query;
    const signal = attachAbortSignal(req);
    const suggestions = await catalogService.getAutocomplete(q, { type, signal });
    res.json(suggestions);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/browse
router.get('/browse', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const results = await catalogService.browseCatalog(req.query, { signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/calendar
router.get('/calendar', async (req, res) => {
  try {
    const { month, region, page } = req.query;
    const signal = attachAbortSignal(req);
    const results = await catalogService.getCalendar({ month, region, page, signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/movies/:sourceId
router.get('/movies/:sourceId', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const movie = await catalogService.getMovieDetail(req.params.sourceId, { region: req.query.region, signal });
    res.json(movie);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/dna/:sourceId
router.get('/dna/:sourceId', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const results = await catalogService.getMovieDNA(req.params.sourceId, { signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/series/:sourceId
router.get('/series/:sourceId', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const series = await catalogService.getSeriesDetail(req.params.sourceId, { region: req.query.region, signal });
    res.json(series);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/series/:sourceId/seasons/:number
router.get('/series/:sourceId/seasons/:number', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const season = await catalogService.getSeasonDetail(req.params.sourceId, req.params.number, { signal });
    res.json(season);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/time-slot
router.get('/time-slot', async (req, res) => {
  try {
    const { minutesAvailable, region, language, buffer, grace, mode, pinnedKey } = req.query;
    const results = await timeSlotService.findMoviesByTimeSlot(minutesAvailable, {
      region,
      language,
      buffer,
      grace,
      mode,
      pinnedKey,
    });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/moods
router.get('/moods', async (req, res) => {
  try {
    const { mood, energy, pace, language, genres, type } = req.query;
    const selectedGenres = genres ? String(genres).split(',').map(Number).filter(Boolean) : [];
    const results = await moodService.getMoviesByMood(mood, energy, pace, {
      language,
      selectedGenres,
      mediaType: type === 'tv' ? 'tv' : 'movie',
    });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/multi?ids=tmdb:123,tmdb:456 OR ?keys=movie:123,tv:456
router.get('/multi', async (req, res) => {
  try {
    const { ids, keys, region } = req.query;
    const signal = attachAbortSignal(req);
    if (keys) {
      const keyList = String(keys).split(',').map(s => s.trim()).filter(Boolean);
      const results = await catalogService.getMoviesByIds(keyList, { region, isTypedKeys: true, signal });
      return res.json(results);
    }
    if (!ids) return res.json([]);
    const idList = String(ids).split(',').map(s => s.trim()).filter(Boolean);
    const results = await catalogService.getMoviesByIds(idList, { region, isTypedKeys: false, signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/collection/:type
router.get('/collection/:type', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const results = await catalogService.getCollection(req.params.type, req.query, { signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// Static route /people/search MUST be registered before /people/:id
router.get('/people/search', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const results = await catalogService.searchPeople(req.query.q, { signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/people/:id
router.get('/people/:id', async (req, res) => {
  try {
    const signal = attachAbortSignal(req);
    const person = await catalogService.getPersonDetail(req.params.id, { signal });
    res.json(person);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/discover/cast?ids=123,456&match=all|any&type=movie|tv
router.get('/discover/cast', async (req, res) => {
  try {
    const { ids, match, type } = req.query;
    const signal = attachAbortSignal(req);
    const results = await catalogService.getMoviesByCast(ids, { match, type, signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /catalog/genres?ids=28,878&match=all|any&type=movie|tv
router.get('/genres', async (req, res) => {
  try {
    const { ids, match, type, page } = req.query;
    const signal = attachAbortSignal(req);
    const results = await catalogService.getMoviesByGenres(ids, { match, type, page, signal });
    res.json(results);
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
