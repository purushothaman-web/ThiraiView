const { fetchFromTMDB } = require('./tmdbClient');
const { normalizeMediaSummary } = require('./normalizers');
const { CatalogError } = require('../utils/errors');

const MOOD_DEFINITIONS = {
  Tense: {
    movieGenres: [53, 9648, 80, 27], // Thriller, Mystery, Crime, Horror
    tvGenres: [9648, 80, 18],
    excludeMovieGenres: [35, 10751],
    label: 'Tense',
    description: 'High-stakes thrillers, mysteries, and taut crime stories.',
  },
  Reflective: {
    movieGenres: [18, 10749, 36], // Drama, Romance, History
    tvGenres: [18, 99],
    excludeMovieGenres: [28, 27],
    label: 'Reflective',
    description: 'Character-driven dramas, romances, and thoughtful cinema.',
  },
  Curious: {
    movieGenres: [9648, 878, 99], // Mystery, Sci-Fi, Documentary
    tvGenres: [9648, 10765, 99],
    excludeMovieGenres: [],
    label: 'Curious',
    description: 'Speculative sci-fi, puzzles, and mind-bending investigations.',
  },
  Adrenaline: {
    movieGenres: [28, 12, 878], // Action, Adventure, Sci-Fi
    tvGenres: [10759, 10765],
    excludeMovieGenres: [99],
    label: 'Adrenaline',
    description: 'Kinetic action, high-momentum adventures, and big-screen spectacle.',
  },
  Uplifting: {
    movieGenres: [35, 10751, 12], // Comedy, Family, Adventure
    tvGenres: [35, 10751, 16],
    excludeMovieGenres: [27],
    label: 'Uplifting',
    description: 'Warm comedies, heartfelt adventures, and crowd-pleasing picks.',
  },
};

const MOOD_ALIASES = {
  happy: 'Uplifting',
  uplifting: 'Uplifting',
  sad: 'Reflective',
  reflective: 'Reflective',
  chill: 'Reflective',
  tense: 'Tense',
  exciting: 'Adrenaline',
  adrenaline: 'Adrenaline',
  curious: 'Curious',
};

function resolveMood(rawMood) {
  if (!rawMood || typeof rawMood !== 'string') {
    throw new CatalogError(400, 'INVALID_MOOD', 'Mood parameter is required');
  }
  const canonical = MOOD_ALIASES[rawMood.trim().toLowerCase()];
  if (!canonical) {
    throw new CatalogError(400, 'INVALID_MOOD', `Unsupported mood: ${rawMood}`);
  }
  return canonical;
}

/**
 * Pure deterministic mood scoring function (08-Engines.md).
 * +3 for mood genre overlap
 * +2 for preferred original language (when specified)
 * up to +2 for proportion of selected genres present
 */
function scoreMoodCandidate(candidate, { mood, preferredLanguage = null, selectedGenres = [] } = {}) {
  const canonicalMood = resolveMood(mood);
  const def = MOOD_DEFINITIONS[canonicalMood];
  const moodGenres = candidate.mediaType === 'tv' ? def.tvGenres : def.movieGenres;
  const candidateGenreIds = new Set((candidate.genres || []).map(g => g.id));

  let score = 0;
  const contributions = {
    moodOverlap: 0,
    languageMatch: 0,
    genreProportion: 0,
  };
  const reasons = [];

  const matchedMoodGenres = (candidate.genres || []).filter(g => moodGenres.includes(g.id));
  if (matchedMoodGenres.length > 0) {
    contributions.moodOverlap = 3;
    score += 3;
    reasons.push(`Matches ${canonicalMood} mood (${matchedMoodGenres.map(g => g.name).join(', ')})`);
  }

  if (preferredLanguage && preferredLanguage !== 'all') {
    const langBase = preferredLanguage.split('-')[0].toLowerCase();
    if (candidate.originalLanguage && candidate.originalLanguage.toLowerCase() === langBase) {
      contributions.languageMatch = 2;
      score += 2;
      reasons.push(`Original language matches ${candidate.languageName || langBase}`);
    } else if (!candidate.originalLanguage) {
      reasons.push('Original language unknown');
    }
  }

  if (Array.isArray(selectedGenres) && selectedGenres.length > 0) {
    const matchedSelected = selectedGenres.filter(id => candidateGenreIds.has(Number(id)));
    const proportion = matchedSelected.length / selectedGenres.length;
    const genrePts = Number((proportion * 2).toFixed(2));
    contributions.genreProportion = genrePts;
    score += genrePts;
    if (matchedSelected.length > 0) {
      reasons.push(`Covers ${matchedSelected.length}/${selectedGenres.length} selected genres`);
    }
  }

  if (candidateGenreIds.size === 0) {
    reasons.push('Genre metadata unavailable');
  }

  return {
    score: Number(score.toFixed(2)),
    contributions,
    reasons,
  };
}

function rankMoodCandidates(candidates, options) {
  const scored = candidates.map(c => {
    const evaluation = scoreMoodCandidate(c, options);
    return {
      ...c,
      moodScore: evaluation.score,
      contributions: evaluation.contributions,
      reasons: evaluation.reasons,
    };
  });

  // Sort by moodScore desc, then deterministic typed key asc
  return scored.sort((a, b) => {
    if (b.moodScore !== a.moodScore) return b.moodScore - a.moodScore;
    return a.key.localeCompare(b.key);
  });
}

async function getMoviesByMood(mood, energy = 'High', pace = 'Medium', options = {}) {
  const canonicalMood = resolveMood(mood);
  const def = MOOD_DEFINITIONS[canonicalMood];
  const { language = null, selectedGenres = [], mediaType = 'movie' } = options;

  const energyKey = String(energy || 'High').toLowerCase();
  const paceKey = String(pace || 'Medium').toLowerCase();

  const genresToQuery = selectedGenres.length > 0
    ? selectedGenres.join(',')
    : (mediaType === 'tv' ? def.tvGenres.join('|') : def.movieGenres.join('|'));

  const params = {
    page: 1,
    include_adult: false,
    with_genres: genresToQuery,
    sort_by: energyKey === 'low' ? 'vote_average.desc' : 'popularity.desc',
    'vote_count.gte': energyKey === 'low' ? 50 : 250,
  };

  if (mediaType === 'movie' && def.excludeMovieGenres.length > 0 && selectedGenres.length === 0) {
    params.without_genres = def.excludeMovieGenres.join(',');
  }

  if (mediaType === 'movie') {
    if (paceKey === 'fast') params['with_runtime.lte'] = 100;
    else if (paceKey === 'slow') params['with_runtime.gte'] = 120;
    else if (paceKey === 'medium') {
      params['with_runtime.gte'] = 90;
      params['with_runtime.lte'] = 135;
    }
  }

  if (language && language !== 'all') {
    params.with_original_language = language.split('-')[0].toLowerCase();
  }

  const endpoint = mediaType === 'tv' ? '/discover/tv' : '/discover/movie';
  const data = await fetchFromTMDB(endpoint, params);
  const rawList = Array.isArray(data?.results) ? data.results : [];
  const normalized = rawList.map(item => normalizeMediaSummary(item, mediaType)).filter(Boolean);

  const ranked = rankMoodCandidates(normalized, {
    mood: canonicalMood,
    preferredLanguage: language,
    selectedGenres,
  });

  return {
    mood: canonicalMood,
    energy: energyKey,
    pace: paceKey,
    results: ranked,
  };
}

module.exports = {
  MOOD_DEFINITIONS,
  MOOD_ALIASES,
  resolveMood,
  scoreMoodCandidate,
  rankMoodCandidates,
  getMoviesByMood,
};
