const { fetchFromTMDB } = require('./tmdbClient');
const {
  MOVIE_GENRES,
  TV_GENRES,
  normalizeDateOnly,
  normalizeMediaSummary,
  normalizeMovieDetail,
  normalizeSeriesDetail,
  normalizeSeasonDetail,
} = require('./normalizers');
const {
  parseSourceId,
  parsePersonId,
  parseTypedKey,
  parseSeasonNumber,
  validateQuery,
  validatePage,
  validateRegion,
  validateLanguage,
  validateYear,
  validateMonth,
  validateIdList,
  SUPPORTED_COLLECTIONS,
  SUPPORTED_SORTS,
} = require('../utils/validators');
const { CatalogError } = require('../utils/errors');

function computeFilmDNA(movie) {
  const genres = Array.isArray(movie?.genres) ? movie.genres.map(g => g.name.toLowerCase()) : [];
  if (genres.length === 0) {
    return {
      available: false,
      reason: 'Genre metadata is unavailable for this title.',
      vector: null,
      percentages: null,
    };
  }

  const dna = {
    action: genres.some(g => ['action', 'adventure', 'war', 'action & adventure'].includes(g)) ? 0.9 : 0.1,
    emotion: genres.some(g => ['drama', 'romance'].includes(g)) ? 0.8 : 0.2,
    tension: genres.some(g => ['thriller', 'horror', 'mystery', 'crime'].includes(g)) ? 0.9 : 0.1,
    thought: genres.some(g => ['documentary', 'history', 'science fiction', 'sci-fi & fantasy'].includes(g)) ? 0.8 : 0.3,
    lighthearted: genres.some(g => ['comedy', 'family', 'animation'].includes(g)) ? 0.9 : 0.1,
  };

  if (typeof movie.voteAverage === 'number' && movie.voteAverage > 8) dna.thought += 0.1;
  if (typeof movie.runtime === 'number' && movie.runtime > 150) dna.thought += 0.1;

  Object.keys(dna).forEach((k) => {
    dna[k] = Number(Math.min(Math.max(dna[k], 0), 1).toFixed(2));
  });

  const percentages = {
    action: Math.round(dna.action * 100),
    emotion: Math.round(dna.emotion * 100),
    tension: Math.round(dna.tension * 100),
    thought: Math.round(dna.thought * 100),
    lighthearted: Math.round(dna.lighthearted * 100),
  };

  return {
    available: true,
    vector: dna,
    percentages,
    explanation: 'Genre-based estimate with runtime and rating adjustments to Thought. Not a critic score.',
  };
}

async function searchCatalog(query, page = 1, filters = {}, { signal } = {}) {
  const q = validateQuery(query);
  const validPage = validatePage(page, 1);
  const region = validateRegion(filters.region, 'IN');
  const language = validateLanguage(filters.language, 'en-US');
  const year = validateYear(filters.year);
  const type = ['movie', 'tv', 'multi'].includes(filters.type) ? filters.type : 'movie';

  const endpoint = type === 'tv' ? '/search/tv' : type === 'multi' ? '/search/multi' : '/search/movie';
  const params = {
    query: q,
    page: validPage,
    include_adult: false,
    region,
    language,
  };
  if (year && type === 'movie') params.primary_release_year = year;
  if (year && type === 'tv') params.first_air_date_year = year;

  const data = await fetchFromTMDB(endpoint, params, { signal });
  const rawResults = Array.isArray(data?.results) ? data.results : [];

  const results = [];
  const people = [];
  for (const item of rawResults) {
    if (item.media_type === 'person') {
      people.push({
        id: item.id,
        mediaType: 'person',
        name: item.name,
        profilePath: item.profile_path || null,
        knownForDepartment: item.known_for_department || null,
        knownFor: Array.isArray(item.known_for) ? item.known_for.map(k => k.title || k.name).filter(Boolean).join(', ') : '',
      });
      continue;
    }
    const itemType = type === 'multi' ? (item.media_type === 'tv' ? 'tv' : 'movie') : type;
    if (type === 'multi' && item.media_type && item.media_type !== 'movie' && item.media_type !== 'tv') continue;
    const summary = normalizeMediaSummary(item, itemType);
    if (summary) results.push(summary);
  }

  return {
    results,
    people,
    page: data?.page || validPage,
    totalPages: data?.total_pages || 1,
    totalResults: data?.total_results || results.length,
    source: 'tmdb',
  };
}

async function getAutocomplete(query, { type = 'movie', signal } = {}) {
  const q = validateQuery(query, { required: false });
  if (!q) return [];
  const searchType = ['movie', 'tv', 'multi'].includes(type) ? type : 'movie';
  const endpoint = searchType === 'tv' ? '/search/tv' : searchType === 'multi' ? '/search/multi' : '/search/movie';

  const data = await fetchFromTMDB(endpoint, { query: q, page: 1, include_adult: false }, { signal });
  const raw = Array.isArray(data?.results) ? data.results : [];

  return raw
    .filter(item => searchType !== 'multi' || item.media_type === 'movie' || item.media_type === 'tv')
    .slice(0, 10)
    .map((item) => {
      const mediaType = searchType === 'multi' ? item.media_type : searchType;
      const summary = normalizeMediaSummary(item, mediaType);
      return {
        key: summary.key,
        sourceId: summary.sourceId,
        mediaType: summary.mediaType,
        title: summary.title,
        year: summary.year ? String(summary.year) : '',
        posterPath: summary.posterPath,
      };
    });
}

async function getMovieDetail(sourceId, { region = 'IN', signal } = {}) {
  const { id } = parseSourceId(sourceId);
  const validRegion = validateRegion(region, 'IN');

  const data = await fetchFromTMDB(`/movie/${id}`, {
    append_to_response: 'credits,watch/providers,similar,recommendations,videos,release_dates',
  }, { signal });

  if (!data) {
    throw new CatalogError(404, 'NOT_FOUND', 'Movie not found');
  }

  return normalizeMovieDetail(data, validRegion);
}

async function getMovieDNA(sourceId, { signal } = {}) {
  const movie = await getMovieDetail(sourceId, { signal });
  const dna = computeFilmDNA(movie);

  let similar = Array.isArray(movie.similar) ? movie.similar.slice(0, 5) : [];
  let warnings = [];

  if (similar.length === 0) {
    try {
      const simData = await fetchFromTMDB(`/movie/${movie.id}/recommendations`, {}, { signal });
      const raw = Array.isArray(simData?.results) ? simData.results : [];
      similar = raw
        .filter(m => m && m.id && m.id !== movie.id)
        .slice(0, 5)
        .map(m => normalizeMediaSummary(m, 'movie'));
    } catch {
      warnings.push('Recommendations could not be loaded.');
    }
  }

  return {
    ...dna,
    similar,
    warnings,
  };
}

async function getSeriesDetail(sourceId, { region = 'IN', signal } = {}) {
  const { id } = parseSourceId(sourceId);
  const validRegion = validateRegion(region, 'IN');

  const data = await fetchFromTMDB(`/tv/${id}`, {
    append_to_response: 'credits,watch/providers,similar,recommendations,videos',
  }, { signal });

  if (!data) {
    throw new CatalogError(404, 'NOT_FOUND', 'Series not found');
  }

  return normalizeSeriesDetail(data, validRegion);
}

async function getSeasonDetail(sourceId, seasonNumber, { signal } = {}) {
  const { id } = parseSourceId(sourceId);
  const validSeason = parseSeasonNumber(seasonNumber);

  const data = await fetchFromTMDB(`/tv/${id}/season/${validSeason}`, {}, { signal });
  if (!data) {
    throw new CatalogError(404, 'NOT_FOUND', 'Season not found');
  }

  return normalizeSeasonDetail(data, id);
}

async function getMoviesByIds(rawIds, { region = 'IN', isTypedKeys = false, signal } = {}) {
  const validRegion = validateRegion(region, 'IN');
  const maxAllowed = 4;
  const deduped = [];
  const seen = new Set();

  for (const raw of rawIds) {
    const parsed = isTypedKeys ? parseTypedKey(raw) : { ...parseSourceId(raw), mediaType: 'movie' };
    const key = `${parsed.mediaType}:${parsed.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push({ ...parsed, key });
    }
  }

  if (deduped.length > maxAllowed) {
    throw new CatalogError(400, 'TOO_MANY_ITEMS', `Maximum ${maxAllowed} distinct titles allowed`);
  }

  const settled = await Promise.allSettled(
    deduped.map(item =>
      item.mediaType === 'tv'
        ? getSeriesDetail(item.sourceId, { region: validRegion, signal })
        : getMovieDetail(item.sourceId, { region: validRegion, signal })
    )
  );

  return deduped.map((item, idx) => {
    const outcome = settled[idx];
    if (outcome.status === 'fulfilled') {
      return outcome.value;
    }
    return {
      key: item.key,
      sourceId: item.sourceId,
      mediaType: item.mediaType,
      unavailable: true,
      error: outcome.reason?.message || 'Title could not be loaded',
    };
  });
}

function applyClientSort(items, sort) {
  if (sort === 'shortest') {
    const withTime = items.filter(i => typeof i.runtime === 'number' && i.runtime > 0).sort((a, b) => a.runtime - b.runtime);
    const withoutTime = items.filter(i => !(typeof i.runtime === 'number' && i.runtime > 0));
    return [...withTime, ...withoutTime];
  }
  if (sort === 'newest') {
    return [...items].sort((a, b) => {
      if (!a.releaseDate && !b.releaseDate) return 0;
      if (!a.releaseDate) return 1;
      if (!b.releaseDate) return -1;
      return b.releaseDate.localeCompare(a.releaseDate);
    });
  }
  return items;
}

async function browseCatalog(filters = {}, { signal } = {}) {
  const type = ['movie', 'tv', 'anime', 'indian'].includes(filters.type) ? filters.type : 'movie';
  const page = validatePage(filters.page, 1);
  const region = validateRegion(filters.region, 'IN');
  const language = validateLanguage(filters.language, 'all');
  const sort = SUPPORTED_SORTS.has(filters.sort) ? filters.sort : 'featured';
  const year = validateYear(filters.year);
  const genre = filters.genre ? String(filters.genre).trim() : null;
  const country = filters.country ? String(filters.country).trim().toUpperCase() : null;

  const mediaType = type === 'tv' ? 'tv' : 'movie';
  const endpoint = mediaType === 'tv' ? '/discover/tv' : '/discover/movie';

  const params = {
    page,
    include_adult: false,
    region,
  };

  if (sort === 'newest') {
    params.sort_by = mediaType === 'tv' ? 'first_air_date.desc' : 'primary_release_date.desc';
    const today = new Date().toISOString().slice(0, 10);
    if (mediaType === 'tv') params['first_air_date.lte'] = today;
    else params['primary_release_date.lte'] = today;
  } else if (sort === 'rating') {
    params.sort_by = 'vote_average.desc';
    params['vote_count.gte'] = 100;
  } else {
    params.sort_by = 'popularity.desc';
  }

  if (type === 'anime') {
    params.with_genres = genre ? `16,${genre}` : '16';
    params.with_original_language = 'ja';
  } else if (type === 'indian') {
    params.with_origin_country = 'IN';
    if (language !== 'all') {
      params.with_original_language = language.split('-')[0].toLowerCase();
    } else {
      params.with_original_language = 'hi|ta|te|ml|kn';
    }
    params['primary_release_date.lte'] = new Date().toISOString().slice(0, 10);
  } else {
    if (language !== 'all') {
      params.with_original_language = language.split('-')[0].toLowerCase();
    }
    if (country) {
      params.with_origin_country = country;
    }
    if (genre) {
      params.with_genres = genre;
    }
  }

  if (year) {
    if (mediaType === 'tv') params.first_air_date_year = year;
    else params.primary_release_year = year;
  }

  const data = await fetchFromTMDB(endpoint, params, { signal });
  const raw = Array.isArray(data?.results) ? data.results : [];

  const seen = new Set();
  const items = [];
  for (const r of raw) {
    const summary = normalizeMediaSummary(r, mediaType);
    if (summary && !seen.has(summary.key)) {
      seen.add(summary.key);
      items.push(summary);
    }
  }

  const sorted = sort === 'shortest' ? applyClientSort(items, 'shortest') : items;

  return {
    results: sorted,
    page: data?.page || page,
    totalPages: Math.min(data?.total_pages || 1, 500),
    totalResults: data?.total_results || sorted.length,
    subsetSorted: sort === 'shortest',
    classificationNote: type === 'anime' ? 'Japanese-language animation (TMDB genre 16, original language ja)' : null,
  };
}

async function getCollection(type, filters = {}, { signal } = {}) {
  if (!SUPPORTED_COLLECTIONS.has(type)) {
    throw new CatalogError(400, 'INVALID_COLLECTION', `Unsupported collection: ${type}`);
  }
  const region = validateRegion(filters.region, 'IN');
  const page = validatePage(filters.page, 1);

  let endpoint = '/discover/movie';
  let mediaType = filters.mediaType === 'tv' ? 'tv' : 'movie';
  let params = { page, include_adult: false, region };

  switch (type) {
    case 'trending':
      endpoint = mediaType === 'tv' ? '/trending/tv/week' : '/trending/movie/week';
      params = { page };
      break;
    case 'top_rated':
      endpoint = mediaType === 'tv' ? '/tv/top_rated' : '/movie/top_rated';
      break;
    case 'upcoming':
      endpoint = '/movie/upcoming';
      break;
    case 'action':
      params.with_genres = mediaType === 'tv' ? '10759' : '28';
      params.sort_by = 'popularity.desc';
      break;
    case 'comedy':
      params.with_genres = '35';
      params.sort_by = 'popularity.desc';
      break;
    case 'horror':
      params.with_genres = '27';
      params.sort_by = 'popularity.desc';
      break;
    case 'scifi':
      params.with_genres = mediaType === 'tv' ? '10765' : '878';
      params.sort_by = 'popularity.desc';
      break;
    case 'indian':
      endpoint = '/discover/movie';
      params.with_origin_country = 'IN';
      params.with_original_language = 'hi|ta|te|ml|kn';
      params.sort_by = 'popularity.desc';
      params['primary_release_date.lte'] = new Date().toISOString().slice(0, 10);
      break;
    case 'anime':
      endpoint = mediaType === 'tv' ? '/discover/tv' : '/discover/movie';
      params.with_genres = '16';
      params.with_original_language = 'ja';
      params.sort_by = 'popularity.desc';
      break;
    default:
      endpoint = mediaType === 'tv' ? '/tv/popular' : '/movie/popular';
  }

  const data = await fetchFromTMDB(endpoint, params, { signal });
  const raw = Array.isArray(data?.results) ? data.results : [];
  return raw.map(item => normalizeMediaSummary(item, mediaType)).filter(Boolean);
}

async function searchPeople(query, { signal } = {}) {
  const q = validateQuery(query, { required: false });
  if (!q) return [];
  const data = await fetchFromTMDB('/search/person', { query: q, page: 1, include_adult: false }, { signal });
  const raw = Array.isArray(data?.results) ? data.results : [];
  return raw.slice(0, 10).map(p => ({
    id: p.id,
    key: `person:${p.id}`,
    name: p.name,
    profilePath: p.profile_path || null,
    knownForDepartment: p.known_for_department || null,
    knownFor: Array.isArray(p.known_for) ? p.known_for.map(k => k.title || k.name).filter(Boolean).join(', ') : '',
  }));
}

async function getPersonDetail(personId, { signal } = {}) {
  const id = parsePersonId(personId);
  const data = await fetchFromTMDB(`/person/${id}`, {
    append_to_response: 'combined_credits',
  }, { signal });

  if (!data) {
    throw new CatalogError(404, 'NOT_FOUND', 'Person not found');
  }

  const castCredits = Array.isArray(data.combined_credits?.cast) ? data.combined_credits.cast : [];
  const crewCredits = Array.isArray(data.combined_credits?.crew) ? data.combined_credits.crew : [];

  const workMap = new Map();
  const upsertWork = (raw, roleKind, roleLabel) => {
    if (!raw || !raw.id) return;
    const mediaType = raw.media_type === 'tv' ? 'tv' : 'movie';
    const key = `${mediaType}:${raw.id}`;
    if (!workMap.has(key)) {
      const summary = normalizeMediaSummary(raw, mediaType);
      workMap.set(key, {
        ...summary,
        roles: [],
        isActing: false,
        isDirecting: false,
      });
    }
    const entry = workMap.get(key);
    if (roleKind === 'acting') entry.isActing = true;
    if (roleKind === 'directing') entry.isDirecting = true;
    if (roleLabel && !entry.roles.includes(roleLabel)) {
      entry.roles.push(roleLabel);
    }
  };

  for (const c of castCredits) {
    upsertWork(c, 'acting', c.character ? `as ${c.character}` : 'Actor');
  }
  for (const c of crewCredits) {
    const isDir = c.job === 'Director' || c.department === 'Directing';
    upsertWork(c, isDir ? 'directing' : 'crew', c.job || c.department || 'Crew');
  }

  const filmography = Array.from(workMap.values()).sort((a, b) => {
    if (!a.releaseDate && !b.releaseDate) return (b.popularity || 0) - (a.popularity || 0);
    if (!a.releaseDate) return 1;
    if (!b.releaseDate) return -1;
    return b.releaseDate.localeCompare(a.releaseDate);
  });

  return {
    id: data.id,
    key: `person:${data.id}`,
    name: data.name,
    biography: data.biography || '',
    birthday: normalizeDateOnly(data.birthday),
    deathday: normalizeDateOnly(data.deathday),
    placeOfBirth: data.place_of_birth || null,
    knownForDepartment: data.known_for_department || null,
    profilePath: data.profile_path || null,
    filmography,
  };
}

async function getMoviesByCast(idsRaw, { match = 'any', type = 'movie', signal } = {}) {
  const parts = validateIdList(idsRaw, { max: 4, min: 1 });
  const personIds = parts.map(parsePersonId);
  const matchMode = match === 'all' ? 'all' : 'any';

  if (type === 'tv') {
    // TMDB /discover/tv lacks reliable with_people; hydrate person TV credits and compute intersection/union
    const people = await Promise.all(personIds.map(id => getPersonDetail(id, { signal })));
    const countMap = new Map();
    const itemMap = new Map();
    for (const person of people) {
      for (const work of person.filmography) {
        if (work.mediaType !== 'tv') continue;
        itemMap.set(work.key, {
          ...work,
          matchedPeople: [...(itemMap.get(work.key)?.matchedPeople || []), { id: person.id, name: person.name, roles: work.roles }],
        });
        countMap.set(work.key, (countMap.get(work.key) || 0) + 1);
      }
    }
    const results = [];
    for (const [key, item] of itemMap.entries()) {
      if (matchMode === 'all' && countMap.get(key) < personIds.length) continue;
      results.push(item);
    }
    return results.sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 20);
  }

  const separator = matchMode === 'all' ? ',' : '|';
  const data = await fetchFromTMDB('/discover/movie', {
    with_people: personIds.join(separator),
    sort_by: 'popularity.desc',
    include_adult: false,
    page: 1,
  }, { signal });

  const raw = Array.isArray(data?.results) ? data.results : [];
  return raw.map(m => normalizeMediaSummary(m, 'movie')).filter(Boolean);
}

async function getMoviesByGenres(idsRaw, { match = 'all', type = 'movie', page = 1, signal } = {}) {
  const parts = validateIdList(idsRaw, { max: 4, min: 1 });
  const mediaType = type === 'tv' ? 'tv' : 'movie';
  const dict = mediaType === 'tv' ? TV_GENRES : MOVIE_GENRES;
  const genreIds = parts.map((p) => {
    const id = Number(p);
    if (!Number.isInteger(id) || !dict[id]) {
      throw new CatalogError(400, 'INVALID_GENRE', `Invalid ${mediaType} genre ID: ${p}`);
    }
    return id;
  });

  const validPage = validatePage(page, 1);
  const separator = match === 'any' ? '|' : ',';
  const endpoint = mediaType === 'tv' ? '/discover/tv' : '/discover/movie';

  const data = await fetchFromTMDB(endpoint, {
    with_genres: genreIds.join(separator),
    sort_by: 'popularity.desc',
    include_adult: false,
    page: validPage,
    'vote_count.gte': 50,
  }, { signal });

  const raw = Array.isArray(data?.results) ? data.results : [];
  return raw.map((item) => {
    const summary = normalizeMediaSummary(item, mediaType);
    const matched = summary.genres.filter(g => genreIds.includes(g.id)).map(g => g.name);
    return {
      ...summary,
      matchedGenres: matched,
    };
  });
}

async function getCalendar({ month, region = 'IN', page = 1, signal } = {}) {
  const validMonth = validateMonth(month);
  const validRegion = validateRegion(region, 'IN');
  const validPage = validatePage(page, 1);

  const [yearStr, monthStr] = validMonth.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthStr); // 1-12
  const lastDay = new Date(Date.UTC(year, monthIdx, 0)).getUTCDate();
  const startDate = `${validMonth}-01`;
  const endDate = `${validMonth}-${String(lastDay).padStart(2, '0')}`;

  const [movieRes, tvRes] = await Promise.allSettled([
    fetchFromTMDB('/discover/movie', {
      region: validRegion,
      'release_date.gte': startDate,
      'release_date.lte': endDate,
      sort_by: 'popularity.desc',
      include_adult: false,
      page: validPage,
    }, { signal }),
    fetchFromTMDB('/discover/tv', {
      'first_air_date.gte': startDate,
      'first_air_date.lte': endDate,
      sort_by: 'popularity.desc',
      include_adult: false,
      page: validPage,
    }, { signal }),
  ]);

  const warnings = [];
  const entries = [];

  if (movieRes.status === 'fulfilled' && Array.isArray(movieRes.value?.results)) {
    for (const m of movieRes.value.results) {
      const summary = normalizeMediaSummary(m, 'movie');
      if (!summary.releaseDate || !summary.releaseDate.startsWith(validMonth)) continue;
      entries.push({
        ...summary,
        eventKind: 'Premiere',
        dateBasis: `Regional release (${validRegion})`,
        eventDate: summary.releaseDate,
      });
    }
  } else if (movieRes.status === 'rejected') {
    warnings.push('Regional film releases could not be loaded.');
  }

  if (tvRes.status === 'fulfilled' && Array.isArray(tvRes.value?.results)) {
    for (const s of tvRes.value.results) {
      const summary = normalizeMediaSummary(s, 'tv');
      if (!summary.releaseDate || !summary.releaseDate.startsWith(validMonth)) continue;
      entries.push({
        ...summary,
        eventKind: 'Series premiere',
        dateBasis: 'Original air date',
        eventDate: summary.releaseDate,
      });
    }
  } else if (tvRes.status === 'rejected') {
    warnings.push('TV premieres could not be loaded.');
  }

  entries.sort((a, b) => {
    const dateCmp = a.eventDate.localeCompare(b.eventDate);
    if (dateCmp !== 0) return dateCmp;
    return (b.popularity || 0) - (a.popularity || 0);
  });

  return {
    month: validMonth,
    region: validRegion,
    page: validPage,
    results: entries,
    warnings,
  };
}

module.exports = {
  MOVIE_GENRES,
  TV_GENRES,
  computeFilmDNA,
  searchCatalog,
  searchMovies: searchCatalog,
  getAutocomplete,
  getMovieDetail,
  getMovieDNA,
  getSeriesDetail,
  getSeasonDetail,
  getMoviesByIds,
  browseCatalog,
  getCollection,
  searchPeople,
  getPersonDetail,
  getMoviesByCast,
  getMoviesByGenres,
  getCalendar,
};
