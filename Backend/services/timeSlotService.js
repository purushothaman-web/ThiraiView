const { fetchFromTMDB } = require('./tmdbClient');
const { normalizeMediaSummary } = require('./normalizers');
const { validatePositiveInt, parseTypedKey } = require('../utils/validators');
const { CatalogError } = require('../utils/errors');

function parseClockMinutes(timeStr) {
  if (typeof timeStr !== 'string' || !/^([01][0-9]|2[0-3]):([0-5][0-9])$/.test(timeStr.trim())) {
    throw new CatalogError(400, 'INVALID_TIME', 'Time must be in HH:MM 24-hour format');
  }
  const [hh, mm] = timeStr.trim().split(':').map(Number);
  return hh * 60 + mm;
}

function computeMinutesBetween(startTime, endTime) {
  const start = parseClockMinutes(startTime);
  const end = parseClockMinutes(endTime);
  if (start === end) {
    throw new CatalogError(400, 'EQUAL_TIMES', 'Start and finish times cannot be identical');
  }
  const crossedMidnight = end < start;
  const minutes = crossedMidnight ? 1440 - start + end : end - start;
  return { minutes, crossedMidnight };
}

function evaluateTimeFit({ availableMinutes, bufferMinutes = 0, graceEnabled = false, runtimes = [] }) {
  if (!Number.isInteger(availableMinutes) || availableMinutes < 1 || availableMinutes > 1440) {
    throw new CatalogError(400, 'INVALID_DURATION', 'Available minutes must be a whole number between 1 and 1440');
  }
  if (!Number.isInteger(bufferMinutes) || bufferMinutes < 0 || bufferMinutes > 60) {
    throw new CatalogError(400, 'INVALID_BUFFER', 'Buffer minutes must be a whole number between 0 and 60');
  }
  if (!Array.isArray(runtimes) || runtimes.length === 0 || runtimes.some(r => typeof r !== 'number' || !Number.isFinite(r) || r <= 0)) {
    return { valid: false, allowed: false, reason: 'Unknown runtime' };
  }

  const totalRuntime = runtimes.reduce((sum, r) => sum + Math.round(r), 0);
  const required = totalRuntime + bufferMinutes;
  const difference = availableMinutes - required;
  const allowed = difference >= 0 || (Boolean(graceEnabled) && difference >= -15);
  const spare = Math.max(0, difference);
  const overrun = Math.max(0, -difference);

  let reason = 'Fits your window';
  if (difference === 0) {
    reason = 'Fits to the exact minute';
  } else if (difference > 0) {
    reason = `${spare} min spare`;
  } else if (allowed) {
    reason = `${overrun} min overtime (within 15m grace)`;
  } else {
    reason = `${overrun} min over budget`;
  }

  return {
    valid: true,
    totalRuntime,
    bufferMinutes,
    required,
    difference,
    allowed,
    spare,
    overrun,
    reason,
  };
}

function buildDoubleFeaturePairs(movies, { availableMinutes, bufferMinutes = 10, graceEnabled = false }) {
  const validMovies = movies.filter(m => m && typeof m.runtime === 'number' && m.runtime > 0);
  const pairs = [];
  const seenPairs = new Set();

  for (let i = 0; i < validMovies.length; i++) {
    for (let j = i + 1; j < validMovies.length; j++) {
      const a = validMovies[i];
      const b = validMovies[j];
      if (a.key === b.key) continue;

      const pairId = [a.key, b.key].sort().join('+');
      if (seenPairs.has(pairId)) continue;
      seenPairs.add(pairId);

      const fit = evaluateTimeFit({
        availableMinutes,
        bufferMinutes,
        graceEnabled,
        runtimes: [a.runtime, b.runtime],
      });

      if (!fit.allowed) continue;

      pairs.push({
        pairKey: pairId,
        first: a,
        second: b,
        intermissionMinutes: bufferMinutes,
        totalRuntime: fit.totalRuntime,
        requiredMinutes: fit.required,
        spareMinutes: fit.spare,
        overrunMinutes: fit.overrun,
        difference: fit.difference,
        fitReason: fit.reason,
      });
    }
  }

  return pairs.sort((x, y) => {
    const xInBudget = x.overrunMinutes === 0 ? 0 : 1;
    const yInBudget = y.overrunMinutes === 0 ? 0 : 1;
    if (xInBudget !== yInBudget) return xInBudget - yInBudget;
    const absDiff = Math.abs(x.difference) - Math.abs(y.difference);
    if (absDiff !== 0) return absDiff;
    return x.pairKey.localeCompare(y.pairKey);
  });
}

async function hydratePinnedItem(pinnedKey, { availableMinutes, bufferMinutes, graceEnabled }) {
  if (!pinnedKey) return null;
  // Support tv:42:s1:e2 or movie:42
  const epMatch = /^tv:([1-9][0-9]*):s(0|[1-9][0-9]*):e([1-9][0-9]*)$/.exec(pinnedKey);
  if (epMatch) {
    const tvId = Number(epMatch[1]);
    const seasonNum = Number(epMatch[2]);
    const epNum = Number(epMatch[3]);
    try {
      const [showData, seasonData] = await Promise.all([
        fetchFromTMDB(`/tv/${tvId}`),
        fetchFromTMDB(`/tv/${tvId}/season/${seasonNum}`),
      ]);
      const ep = seasonData?.episodes?.find(e => e.episode_number === epNum);
      if (!showData || !ep) {
        return { key: pinnedKey, unavailable: true, reason: 'Pinned episode could not be loaded' };
      }
      const runtime = typeof ep.runtime === 'number' && ep.runtime > 0 ? Math.round(ep.runtime) : null;
      const fit = evaluateTimeFit({ availableMinutes, bufferMinutes, graceEnabled, runtimes: runtime ? [runtime] : [] });
      return {
        key: pinnedKey,
        mediaType: 'tv',
        sourceId: `tmdb:${tvId}`,
        title: `${showData.name} · S${seasonNum}E${epNum}: ${ep.name}`,
        posterPath: showData.poster_path || null,
        runtime,
        fit,
        unavailable: false,
      };
    } catch {
      return { key: pinnedKey, unavailable: true, reason: 'Pinned episode failed to load' };
    }
  }

  const parsed = parseTypedKey(pinnedKey);
  if (parsed.mediaType === 'movie') {
    try {
      const detail = await fetchFromTMDB(`/movie/${parsed.id}`);
      if (!detail) {
        return { key: parsed.key, unavailable: true, reason: 'Pinned film not found' };
      }
      const summary = normalizeMediaSummary(detail, 'movie');
      const fit = evaluateTimeFit({
        availableMinutes,
        bufferMinutes,
        graceEnabled,
        runtimes: summary.runtime ? [summary.runtime] : [],
      });
      return { ...summary, fit, unavailable: false };
    } catch {
      return { key: parsed.key, unavailable: true, reason: 'Pinned film failed to load' };
    }
  }

  return { key: parsed.key, unavailable: true, reason: 'Series require a specific episode to check exact runtime' };
}

const findMoviesByTimeSlot = async (minutesAvailable, filters = {}) => {
  const targetMinutes = validatePositiveInt(minutesAvailable, 'minutesAvailable', { min: 1, max: 1440 });
  const bufferMinutes = filters.buffer !== undefined && filters.buffer !== ''
    ? validatePositiveInt(filters.buffer, 'buffer', { min: 0, max: 60 })
    : 0;
  const graceEnabled = filters.grace === true || filters.grace === 'true';
  const mode = ['single', 'pair', 'episode'].includes(filters.mode) ? filters.mode : 'single';
  const region = filters.region || 'IN';
  const language = filters.language && filters.language !== 'all' ? filters.language.split('-')[0].toLowerCase() : null;
  const pinnedKey = filters.pinnedKey || null;

  const maxDiscoverRuntime = mode === 'pair'
    ? Math.max(40, targetMinutes - bufferMinutes + (graceEnabled ? 15 : 0))
    : targetMinutes - bufferMinutes + (graceEnabled ? 15 : 0);

  const warnings = [];
  let pinned = null;
  if (pinnedKey) {
    pinned = await hydratePinnedItem(pinnedKey, { availableMinutes: targetMinutes, bufferMinutes, graceEnabled });
    if (pinned?.unavailable) {
      warnings.push(pinned.reason);
    }
  }

  if (maxDiscoverRuntime < 1 && !pinned) {
    return {
      results: [],
      pairs: [],
      pinned,
      warnings: ['Available time after buffer is too short for a feature film.'],
      coverage: { sampledCandidates: 0, hydratedCount: 0, note: 'Sampled top 10 TMDB candidates' },
      scoring: { target: targetMinutes, buffer: bufferMinutes, grace: graceEnabled, mode },
    };
  }

  const discoverParams = {
    'with_runtime.lte': Math.max(1, maxDiscoverRuntime),
    sort_by: 'popularity.desc',
    'vote_count.gte': 30,
    include_adult: false,
    page: 1,
    region,
  };
  if (language) {
    discoverParams.with_original_language = language;
  }

  const data = await fetchFromTMDB('/discover/movie', discoverParams);
  const rawList = Array.isArray(data?.results) ? data.results : [];
  const topCandidates = rawList.slice(0, 10);

  // Hydrate bounded pool of <= 10 candidates; tmdbClient limits concurrency to 3
  const settled = await Promise.allSettled(
    topCandidates.map(m => fetchFromTMDB(`/movie/${m.id}`))
  );

  const hydratedMovies = [];
  for (let i = 0; i < settled.length; i++) {
    const outcome = settled[i];
    if (outcome.status !== 'fulfilled' || !outcome.value) {
      warnings.push(`Skipped candidate ${topCandidates[i]?.id} (unavailable)`);
      continue;
    }
    const summary = normalizeMediaSummary(outcome.value, 'movie');
    if (!summary || !summary.runtime) {
      continue; // Unknown or 0 runtime excluded
    }
    hydratedMovies.push(summary);
  }

  const singleResults = [];
  for (const movie of hydratedMovies) {
    const fit = evaluateTimeFit({
      availableMinutes: targetMinutes,
      bufferMinutes,
      graceEnabled,
      runtimes: [movie.runtime],
    });
    if (!fit.allowed) continue;

    singleResults.push({
      ...movie,
      requiredMinutes: fit.required,
      spareMinutes: fit.spare,
      overrunMinutes: fit.overrun,
      difference: fit.difference,
      fitReason: fit.reason,
    });
  }

  singleResults.sort((a, b) => {
    const aIn = a.overrunMinutes === 0 ? 0 : 1;
    const bIn = b.overrunMinutes === 0 ? 0 : 1;
    if (aIn !== bIn) return aIn - bIn;
    const absDiff = Math.abs(a.difference) - Math.abs(b.difference);
    if (absDiff !== 0) return absDiff;
    return a.key.localeCompare(b.key);
  });

  const pairs = mode === 'pair'
    ? buildDoubleFeaturePairs(hydratedMovies, {
        availableMinutes: targetMinutes,
        bufferMinutes,
        graceEnabled,
      })
    : [];

  return {
    results: singleResults,
    pairs,
    pinned,
    warnings,
    coverage: {
      sampledCandidates: topCandidates.length,
      hydratedCount: hydratedMovies.length,
      note: 'Sampled up to 10 popular candidates matching your region and language filters.',
    },
    scoring: {
      target: targetMinutes,
      buffer: bufferMinutes,
      grace: graceEnabled,
      mode,
    },
  };
};

module.exports = {
  parseClockMinutes,
  computeMinutesBetween,
  evaluateTimeFit,
  buildDoubleFeaturePairs,
  findMoviesByTimeSlot,
};
