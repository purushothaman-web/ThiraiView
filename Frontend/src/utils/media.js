const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

export function getBackdropUrl(path, size = 'w1280') {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function getPosterUrl(path, size = 'w500') {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function getProfileUrl(path, size = 'w342') {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function getStillUrl(path, size = 'w780') {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}

export function formatRuntime(minutes) {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatEpisodeRuntimeRange(range) {
  if (!range || !range.min) return null;
  if (range.min === range.max) return `~${range.min}m / ep`;
  return `${range.min}–${range.max}m / ep`;
}

export function formatDateOnly(dateStr, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return dt.toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
}

export function hasNonLatinScript(text) {
  if (!text) return false;
  // Detect Tamil, Malayalam, Devanagari, Japanese, Korean, Chinese, Arabic, etc.
  return /[^\u0020-\u024F\s\d.,!?'"():;\-–—&+/]/.test(text);
}

export function parseTypedKey(raw) {
  if (typeof raw !== 'string') return null;
  const match = /^(movie|tv):([1-9][0-9]*)$/.exec(raw.trim());
  if (!match) return null;
  const id = Number(match[2]);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return {
    mediaType: match[1],
    id,
    sourceId: `tmdb:${id}`,
    key: `${match[1]}:${id}`,
  };
}

export function getDetailPath(item) {
  if (!item) return '/explore';
  const sourceId = item.sourceId || (item.id ? `tmdb:${item.id}` : null);
  if (!sourceId) return '/explore';
  return item.mediaType === 'tv' ? `/series/${sourceId}` : `/movies/${sourceId}`;
}

export const MOVIE_GENRE_LIST = [
  { id: 28, name: 'Action' },
  { id: 12, name: 'Adventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' },
  { id: 10751, name: 'Family' },
  { id: 14, name: 'Fantasy' },
  { id: 36, name: 'History' },
  { id: 27, name: 'Horror' },
  { id: 10402, name: 'Music' },
  { id: 9648, name: 'Mystery' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Science Fiction' },
  { id: 53, name: 'Thriller' },
  { id: 10752, name: 'War' },
  { id: 37, name: 'Western' },
];

export const TV_GENRE_LIST = [
  { id: 10759, name: 'Action & Adventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' },
  { id: 10751, name: 'Family' },
  { id: 10762, name: 'Kids' },
  { id: 9648, name: 'Mystery' },
  { id: 10764, name: 'Reality' },
  { id: 10765, name: 'Sci-Fi & Fantasy' },
  { id: 10768, name: 'War & Politics' },
  { id: 37, name: 'Western' },
];

export const REGION_OPTIONS = [
  { code: 'IN', label: 'India (IN)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'AU', label: 'Australia (AU)' },
  { code: 'JP', label: 'Japan (JP)' },
  { code: 'KR', label: 'South Korea (KR)' },
  { code: 'SG', label: 'Singapore (SG)' },
  { code: 'AE', label: 'UAE (AE)' },
  { code: 'FR', label: 'France (FR)' },
  { code: 'DE', label: 'Germany (DE)' },
];

export const LANGUAGE_OPTIONS = [
  { code: 'all', label: 'All languages' },
  { code: 'ta', label: 'Tamil' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'hi', label: 'Hindi' },
  { code: 'te', label: 'Telugu' },
  { code: 'kn', label: 'Kannada' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
];
