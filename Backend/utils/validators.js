const { CatalogError } = require('./errors');

const SUPPORTED_REGIONS = new Set([
  'IN', 'US', 'GB', 'CA', 'AU', 'JP', 'KR', 'FR', 'DE', 'ES', 'IT', 'BR', 'MX', 'SG', 'AE', 'NZ', 'NL', 'SE'
]);

const SUPPORTED_LANGUAGES = new Set([
  'all', 'en', 'en-US', 'ta', 'ml', 'hi', 'te', 'kn', 'ja', 'ko', 'fr', 'es', 'de', 'it', 'pt', 'zh'
]);

const SUPPORTED_COLLECTIONS = new Set([
  'trending', 'indian', 'anime', 'top_rated', 'action', 'comedy', 'scifi', 'horror', 'upcoming', 'popular'
]);

const SUPPORTED_SORTS = new Set([
  'featured', 'popularity', 'shortest', 'newest', 'rating'
]);

function safeDecode(raw) {
  if (typeof raw !== 'string') return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    throw new CatalogError(400, 'INVALID_INPUT', 'Malformed URL encoding');
  }
}

function parseSourceId(raw) {
  const decoded = safeDecode(raw);
  if (!/^tmdb:[1-9][0-9]*$/.test(decoded)) {
    throw new CatalogError(400, 'INVALID_ID', 'Invalid sourceId format. Expected tmdb:<positive-integer>');
  }
  const num = Number(decoded.slice(5));
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new CatalogError(400, 'INVALID_ID', 'sourceId is out of safe integer range');
  }
  return {
    source: 'tmdb',
    id: num,
    sourceId: `tmdb:${num}`,
  };
}

function parsePersonId(raw) {
  const decoded = safeDecode(String(raw ?? ''));
  if (!/^[1-9][0-9]*$/.test(decoded)) {
    throw new CatalogError(400, 'INVALID_ID', 'Invalid person ID');
  }
  const num = Number(decoded);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new CatalogError(400, 'INVALID_ID', 'Person ID out of safe range');
  }
  return num;
}

function parseTypedKey(raw) {
  const decoded = safeDecode(String(raw ?? ''));
  const match = /^(movie|tv):([1-9][0-9]*)$/.exec(decoded);
  if (!match) {
    throw new CatalogError(400, 'INVALID_KEY', 'Invalid media key. Expected movie:<id> or tv:<id>');
  }
  const id = Number(match[2]);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new CatalogError(400, 'INVALID_KEY', 'Media ID out of safe range');
  }
  return {
    mediaType: match[1],
    id,
    sourceId: `tmdb:${id}`,
    key: `${match[1]}:${id}`,
  };
}

function parseSeasonNumber(raw) {
  const decoded = safeDecode(String(raw ?? ''));
  if (!/^(0|[1-9][0-9]*)$/.test(decoded)) {
    throw new CatalogError(400, 'INVALID_SEASON', 'Invalid season number');
  }
  const num = Number(decoded);
  if (!Number.isSafeInteger(num) || num < 0 || num > 200) {
    throw new CatalogError(400, 'INVALID_SEASON', 'Season number out of range');
  }
  return num;
}

function validateQuery(raw, { required = true } = {}) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    if (required) {
      throw new CatalogError(400, 'INVALID_QUERY', 'Search query is required');
    }
    return '';
  }
  const trimmed = String(raw).trim();
  if (trimmed.length > 100) {
    throw new CatalogError(400, 'INVALID_QUERY', 'Search query must be 100 characters or fewer');
  }
  return trimmed;
}

function validatePage(raw, defaultVal = 1) {
  if (raw === undefined || raw === null || raw === '') return defaultVal;
  const str = String(raw).trim();
  if (!/^[1-9][0-9]*$/.test(str)) {
    throw new CatalogError(400, 'INVALID_PAGE', 'Page must be a positive integer');
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1 || num > 500) {
    throw new CatalogError(400, 'INVALID_PAGE', 'Page must be between 1 and 500');
  }
  return num;
}

function validateRegion(raw, defaultVal = 'IN') {
  if (raw === undefined || raw === null || raw === '') return defaultVal;
  const code = String(raw).trim().toUpperCase();
  if (!SUPPORTED_REGIONS.has(code)) {
    throw new CatalogError(400, 'INVALID_REGION', `Unsupported region code: ${code}`);
  }
  return code;
}

function validateLanguage(raw, defaultVal = 'all') {
  if (raw === undefined || raw === null || raw === '') return defaultVal;
  const code = String(raw).trim();
  if (!SUPPORTED_LANGUAGES.has(code)) {
    throw new CatalogError(400, 'INVALID_LANGUAGE', `Unsupported language code: ${code}`);
  }
  return code;
}

function validateYear(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const str = String(raw).trim();
  if (!/^[0-9]{4}$/.test(str)) {
    throw new CatalogError(400, 'INVALID_YEAR', 'Year must be a 4-digit number');
  }
  const num = Number(str);
  if (num < 1888 || num > 2100) {
    throw new CatalogError(400, 'INVALID_YEAR', 'Year out of supported range');
  }
  return num;
}

function validateMonth(raw) {
  if (!raw) {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  const str = String(raw).trim();
  const match = /^([0-9]{4})-(0[1-9]|1[0-2])$/.exec(str);
  if (!match) {
    throw new CatalogError(400, 'INVALID_MONTH', 'Month must be in YYYY-MM format');
  }
  const year = Number(match[1]);
  if (year < 1900 || year > 2100) {
    throw new CatalogError(400, 'INVALID_MONTH', 'Month year out of supported range');
  }
  return str;
}

function validatePositiveInt(raw, name, { min = 1, max = 1440, defaultVal = null } = {}) {
  if (raw === undefined || raw === null || raw === '') {
    if (defaultVal !== null) return defaultVal;
    throw new CatalogError(400, 'INVALID_INPUT', `${name} is required`);
  }
  const str = String(raw).trim();
  if (!/^[0-9]+$/.test(str)) {
    throw new CatalogError(400, 'INVALID_INPUT', `${name} must be a whole number`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < min || num > max) {
    throw new CatalogError(400, 'INVALID_INPUT', `${name} must be between ${min} and ${max}`);
  }
  return num;
}

function validateIdList(raw, { max = 4, min = 1, allowEmpty = false } = {}) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    if (allowEmpty) return [];
    throw new CatalogError(400, 'INVALID_INPUT', 'ID list is required');
  }
  const parts = String(raw).split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length < min && !allowEmpty) {
    throw new CatalogError(400, 'INVALID_INPUT', `At least ${min} ID is required`);
  }
  if (parts.length > max) {
    throw new CatalogError(400, 'INVALID_INPUT', `Maximum ${max} IDs allowed`);
  }
  return parts;
}

module.exports = {
  SUPPORTED_REGIONS,
  SUPPORTED_LANGUAGES,
  SUPPORTED_COLLECTIONS,
  SUPPORTED_SORTS,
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
  validatePositiveInt,
  validateIdList,
};
