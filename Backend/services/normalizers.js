const MOVIE_GENRES = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

const TV_GENRES = {
  10759: 'Action & Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  10762: 'Kids',
  9648: 'Mystery',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
  37: 'Western',
};

const LANGUAGE_NAMES = {
  en: 'English',
  ta: 'Tamil',
  ml: 'Malayalam',
  hi: 'Hindi',
  te: 'Telugu',
  kn: 'Kannada',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  zh: 'Chinese',
};

function normalizeDateOnly(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(trimmed)) return null;
  return trimmed;
}

function normalizeRuntime(raw) {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return null;
  return Math.round(raw);
}

function normalizeEpisodeRuntimeRange(arr) {
  if (!Array.isArray(arr) || !arr.length) return null;
  const valid = arr.filter(n => typeof n === 'number' && Number.isFinite(n) && n > 0).map(n => Math.round(n));
  if (!valid.length) return null;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const average = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
  return { min, max, average };
}

function normalizeGenres(genres, genreIds, mediaType = 'movie') {
  const dict = mediaType === 'tv' ? TV_GENRES : MOVIE_GENRES;
  if (Array.isArray(genres) && genres.length > 0) {
    return genres
      .filter(g => g && g.id)
      .map(g => ({ id: g.id, name: g.name || dict[g.id] || `Genre ${g.id}` }));
  }
  if (Array.isArray(genreIds) && genreIds.length > 0) {
    return genreIds
      .filter(id => dict[id])
      .map(id => ({ id, name: dict[id] }));
  }
  return [];
}

function normalizeRating(voteAverage, voteCount) {
  const count = typeof voteCount === 'number' && Number.isFinite(voteCount) && voteCount > 0 ? Math.round(voteCount) : 0;
  if (count === 0 || typeof voteAverage !== 'number' || !Number.isFinite(voteAverage) || voteAverage <= 0) {
    return { voteAverage: null, voteCount: count };
  }
  return {
    voteAverage: Number(voteAverage.toFixed(1)),
    voteCount: count,
  };
}

function normalizeMediaSummary(item, mediaType = 'movie') {
  if (!item || !item.id) return null;
  const resolvedType = mediaType === 'tv' || item.media_type === 'tv' ? 'tv' : 'movie';
  const title = resolvedType === 'tv' ? (item.name || item.original_name || 'Untitled') : (item.title || item.original_title || 'Untitled');
  const rawOriginal = resolvedType === 'tv' ? item.original_name : item.original_title;
  const originalTitle = rawOriginal && rawOriginal !== title ? rawOriginal : null;
  const releaseDate = normalizeDateOnly(resolvedType === 'tv' ? item.first_air_date : item.release_date);
  const { voteAverage, voteCount } = normalizeRating(item.vote_average, item.vote_count);

  const runtime = resolvedType === 'movie' ? normalizeRuntime(item.runtime) : null;
  const episodeRuntimeRange = resolvedType === 'tv' ? normalizeEpisodeRuntimeRange(item.episode_run_time) : null;

  return {
    key: `${resolvedType}:${item.id}`,
    id: item.id,
    source: 'tmdb',
    sourceMovieId: item.id,
    sourceId: `tmdb:${item.id}`,
    mediaType: resolvedType,
    title,
    originalTitle,
    originalLanguage: item.original_language || null,
    languageName: LANGUAGE_NAMES[item.original_language] || (item.original_language ? item.original_language.toUpperCase() : null),
    releaseDate,
    year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
    posterPath: item.poster_path || null,
    backdropPath: item.backdrop_path || null,
    overview: item.overview || '',
    genres: normalizeGenres(item.genres, item.genre_ids, resolvedType),
    runtime,
    episodeRuntimeRange,
    voteAverage,
    voteCount,
    popularity: typeof item.popularity === 'number' ? item.popularity : 0,
    originCountry: Array.isArray(item.origin_country) ? item.origin_country : [],
  };
}

function normalizeVideos(videosData, preferredLanguage = 'en') {
  const list = Array.isArray(videosData?.results) ? videosData.results : [];
  const supported = list.filter(
    v => v && v.site === 'YouTube' && typeof v.key === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(v.key)
  );
  const typeRank = { Trailer: 0, Teaser: 1, Clip: 2, Featurette: 3 };
  const sorted = [...supported].sort((a, b) => {
    const aOfficial = a.official ? 0 : 1;
    const bOfficial = b.official ? 0 : 1;
    if (aOfficial !== bOfficial) return aOfficial - bOfficial;
    const aLang = a.iso_639_1 === preferredLanguage ? 0 : (a.iso_639_1 === 'en' ? 1 : 2);
    const bLang = b.iso_639_1 === preferredLanguage ? 0 : (b.iso_639_1 === 'en' ? 1 : 2);
    if (aLang !== bLang) return aLang - bLang;
    return (typeRank[a.type] ?? 9) - (typeRank[b.type] ?? 9);
  });
  return {
    results: sorted.map(v => ({
      id: v.id,
      key: v.key,
      name: v.name,
      site: v.site,
      type: v.type,
      official: Boolean(v.official),
      language: v.iso_639_1 || null,
    })),
    primaryTrailerKey: sorted[0]?.key || null,
  };
}

function dedupeProviders(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const p of arr) {
    if (!p || !p.provider_id || seen.has(p.provider_id)) continue;
    seen.add(p.provider_id);
    out.push({
      providerId: p.provider_id,
      providerName: p.provider_name,
      logoPath: p.logo_path || null,
      displayPriority: p.display_priority ?? 999,
    });
  }
  return out.sort((a, b) => a.displayPriority - b.displayPriority);
}

function normalizeProviders(watchProvidersData, region = 'IN') {
  const results = watchProvidersData?.results || {};
  const regionData = results[region] || null;
  const availableRegions = Object.keys(results);
  if (!regionData) {
    return {
      region,
      available: false,
      supportedRegion: availableRegions.length > 0,
      link: null,
      flatrate: [],
      rent: [],
      buy: [],
      fetchedAt: new Date().toISOString(),
    };
  }
  return {
    region,
    available: Boolean(regionData.flatrate?.length || regionData.rent?.length || regionData.buy?.length),
    supportedRegion: true,
    link: typeof regionData.link === 'string' && regionData.link.startsWith('https://') ? regionData.link : null,
    flatrate: dedupeProviders(regionData.flatrate),
    rent: dedupeProviders(regionData.rent),
    buy: dedupeProviders(regionData.buy),
    fetchedAt: new Date().toISOString(),
  };
}

function extractCertification(releaseDatesData, region = 'IN') {
  const list = Array.isArray(releaseDatesData?.results) ? releaseDatesData.results : [];
  const regionEntry = list.find(r => r.iso_3166_1 === region);
  if (!regionEntry || !Array.isArray(regionEntry.release_dates)) return null;
  const found = regionEntry.release_dates.find(d => d.certification && d.certification.trim() !== '');
  return found ? found.certification.trim() : null;
}

function normalizeCredits(creditsData) {
  const rawCast = Array.isArray(creditsData?.cast) ? creditsData.cast : [];
  const rawCrew = Array.isArray(creditsData?.crew) ? creditsData.crew : [];
  const cast = [...rawCast]
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .map(c => ({
      id: c.id,
      name: c.name,
      character: c.character || null,
      profilePath: c.profile_path || null,
      order: c.order ?? 999,
      knownForDepartment: c.known_for_department || null,
    }));

  const directors = [];
  const seenDirectors = new Set();
  for (const c of rawCrew) {
    if (c && c.job === 'Director' && c.id && !seenDirectors.has(c.id)) {
      seenDirectors.add(c.id);
      directors.push({
        id: c.id,
        name: c.name,
        job: c.job,
        profilePath: c.profile_path || null,
      });
    }
  }

  return { cast, crew: rawCrew, directors };
}

function normalizeSimilar(data, currentId, mediaType = 'movie') {
  const recs = Array.isArray(data?.recommendations?.results) ? data.recommendations.results : [];
  const sim = Array.isArray(data?.similar?.results) ? data.similar.results : [];
  const combined = [...recs, ...sim];
  const seen = new Set([currentId]);
  const out = [];
  for (const item of combined) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    const summary = normalizeMediaSummary(item, mediaType);
    if (summary) {
      summary.recommendationSource = recs.some(r => r.id === item.id) ? 'Recommended' : 'Similar title';
      out.push(summary);
    }
    if (out.length >= 10) break;
  }
  return out;
}

function normalizeMovieDetail(data, region = 'IN') {
  const summary = normalizeMediaSummary(data, 'movie');
  const credits = normalizeCredits(data.credits);
  const videos = normalizeVideos(data.videos, summary.originalLanguage || 'en');
  const providers = normalizeProviders(data['watch/providers'], region);
  const similar = normalizeSimilar(data, summary.id, 'movie');
  const certification = extractCertification(data.release_dates, region);

  return {
    ...summary,
    tagline: data.tagline || null,
    status: data.status || null,
    certification,
    languages: Array.isArray(data.spoken_languages)
      ? data.spoken_languages.map(l => ({ iso_639_1: l.iso_639_1, name: l.english_name || l.name }))
      : [],
    productionCountries: Array.isArray(data.production_countries)
      ? data.production_countries.map(c => ({ iso_3166_1: c.iso_3166_1, name: c.name }))
      : [],
    credits,
    cast: credits.cast,
    directors: credits.directors,
    providers: data['watch/providers'] || {},
    providerOffers: providers,
    videos,
    similar,
    fetchedAt: new Date().toISOString(),
    source: 'tmdb',
  };
}

function normalizeSeriesDetail(data, region = 'IN') {
  const summary = normalizeMediaSummary(data, 'tv');
  const credits = normalizeCredits(data.credits);
  const videos = normalizeVideos(data.videos, summary.originalLanguage || 'en');
  const providers = normalizeProviders(data['watch/providers'], region);
  const similar = normalizeSimilar(data, summary.id, 'tv');

  const creators = Array.isArray(data.created_by)
    ? data.created_by.map(c => ({ id: c.id, name: c.name, profilePath: c.profile_path || null }))
    : [];
  const networks = Array.isArray(data.networks)
    ? data.networks.map(n => ({ id: n.id, name: n.name, logoPath: n.logo_path || null }))
    : [];
  const seasons = Array.isArray(data.seasons)
    ? data.seasons.map(s => ({
        id: s.id,
        seasonNumber: s.season_number,
        name: s.name || (s.season_number === 0 ? 'Specials' : `Season ${s.season_number}`),
        episodeCount: s.episode_count ?? 0,
        airDate: normalizeDateOnly(s.air_date),
        posterPath: s.poster_path || null,
        overview: s.overview || '',
      }))
    : [];

  return {
    ...summary,
    status: data.status || null,
    numberOfSeasons: data.number_of_seasons ?? seasons.filter(s => s.seasonNumber > 0).length,
    numberOfEpisodes: data.number_of_episodes ?? 0,
    creators,
    networks,
    seasons,
    languages: Array.isArray(data.spoken_languages)
      ? data.spoken_languages.map(l => ({ iso_639_1: l.iso_639_1, name: l.english_name || l.name }))
      : [],
    productionCountries: Array.isArray(data.production_countries)
      ? data.production_countries.map(c => ({ iso_3166_1: c.iso_3166_1, name: c.name }))
      : [],
    credits,
    cast: credits.cast,
    providers: data['watch/providers'] || {},
    providerOffers: providers,
    videos,
    similar,
    fetchedAt: new Date().toISOString(),
    source: 'tmdb',
  };
}

function normalizeSeasonDetail(data, seriesId, todayStr = new Date().toISOString().slice(0, 10)) {
  const episodes = Array.isArray(data?.episodes)
    ? data.episodes.map(ep => {
        const airDate = normalizeDateOnly(ep.air_date);
        const isUpcoming = Boolean(airDate && airDate > todayStr);
        return {
          id: ep.id,
          key: `tv:${seriesId}:s${data.season_number}:e${ep.episode_number}`,
          seasonNumber: data.season_number,
          episodeNumber: ep.episode_number,
          name: ep.name || `Episode ${ep.episode_number}`,
          airDate,
          isUpcoming,
          runtime: normalizeRuntime(ep.runtime),
          stillPath: ep.still_path || null,
          overview: ep.overview || '',
          voteAverage: typeof ep.vote_average === 'number' && ep.vote_count > 0 ? Number(ep.vote_average.toFixed(1)) : null,
        };
      })
    : [];

  return {
    seriesId,
    sourceId: `tmdb:${seriesId}`,
    seasonNumber: data.season_number,
    name: data.name || (data.season_number === 0 ? 'Specials' : `Season ${data.season_number}`),
    overview: data.overview || '',
    airDate: normalizeDateOnly(data.air_date),
    posterPath: data.poster_path || null,
    episodes,
  };
}

module.exports = {
  MOVIE_GENRES,
  TV_GENRES,
  LANGUAGE_NAMES,
  normalizeDateOnly,
  normalizeRuntime,
  normalizeEpisodeRuntimeRange,
  normalizeGenres,
  normalizeRating,
  normalizeMediaSummary,
  normalizeVideos,
  normalizeProviders,
  normalizeCredits,
  normalizeSimilar,
  normalizeMovieDetail,
  normalizeSeriesDetail,
  normalizeSeasonDetail,
};
