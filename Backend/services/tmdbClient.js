const axios = require('axios');
const https = require('https');
const client = require('prom-client');
const logger = require('./logger');
const cache = require('./cache');
const { CatalogError } = require('../utils/errors');

const TMDB_BASE_URL = process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3';
const MAX_UPSTREAM_CONCURRENCY = 3;
const DEFAULT_DEADLINE_MS = 12000;

const httpsAgent = new https.Agent({
  family: 4,
  keepAlive: true,
});

const axiosInstance = axios.create({
  baseURL: TMDB_BASE_URL,
  timeout: 10000,
  httpsAgent,
});

const tmdbRequestDuration = new client.Histogram({
  name: 'tmdb_api_request_duration_seconds',
  help: 'Duration of external TMDB API requests in seconds',
  labelNames: ['endpoint', 'status'],
  buckets: [0.05, 0.1, 0.3, 0.5, 0.9, 1.5, 3, 5, 10],
});

let customTransport = null;
const pendingRequests = new Map();

// Concurrency semaphore
let activeUpstream = 0;
let maxObservedUpstream = 0;
const waitQueue = [];

function acquireSlot(signal) {
  if (signal?.aborted) {
    return Promise.reject(new CatalogError(499, 'CANCELLED', 'Request cancelled'));
  }
  if (activeUpstream < MAX_UPSTREAM_CONCURRENCY) {
    activeUpstream += 1;
    if (activeUpstream > maxObservedUpstream) maxObservedUpstream = activeUpstream;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const entry = { resolve, reject, onAbort: null };
    if (signal) {
      entry.onAbort = () => {
        const idx = waitQueue.indexOf(entry);
        if (idx !== -1) waitQueue.splice(idx, 1);
        reject(new CatalogError(499, 'CANCELLED', 'Request cancelled'));
      };
      signal.addEventListener('abort', entry.onAbort, { once: true });
    }
    waitQueue.push(entry);
  });
}

function releaseSlot() {
  activeUpstream = Math.max(0, activeUpstream - 1);
  while (waitQueue.length > 0 && activeUpstream < MAX_UPSTREAM_CONCURRENCY) {
    const next = waitQueue.shift();
    if (next.onAbort) {
      // Listener cleaned up automatically or harmless
    }
    activeUpstream += 1;
    if (activeUpstream > maxObservedUpstream) maxObservedUpstream = activeUpstream;
    next.resolve();
  }
}

function stableStringify(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const keys = Object.keys(obj).sort();
  const sorted = {};
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null) {
      sorted[k] = obj[k];
    }
  }
  return JSON.stringify(sorted);
}

function parseRetryAfter(headers) {
  const raw = headers?.['retry-after'] ?? headers?.['Retry-After'];
  if (!raw) return 30;
  const secs = Number(raw);
  if (Number.isFinite(secs) && secs >= 0) return Math.ceil(secs);
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    return Math.max(1, Math.ceil((dateMs - Date.now()) / 1000));
  }
  return 30;
}

function sanitizeEndpoint(endpoint) {
  return String(endpoint || '').split('?')[0];
}

function getCacheTtl(endpoint) {
  if (endpoint.includes('/movie/') || endpoint.includes('/tv/') || endpoint.includes('/person/')) {
    return 24 * 60 * 60 * 1000;
  }
  if (
    endpoint.includes('/trending/') ||
    endpoint.includes('/discover/') ||
    endpoint.includes('/collection/')
  ) {
    return 60 * 60 * 1000;
  }
  return 10 * 60 * 1000;
}

async function defaultTransport(endpoint, params, { signal, timeoutMs }) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) {
    throw new CatalogError(502, 'MISSING_CREDENTIALS', 'Catalog service is not configured');
  }
  const response = await axiosInstance.get(endpoint, {
    params: { ...params, api_key: apiKey },
    signal,
    timeout: timeoutMs,
  });
  return response.data;
}

function classifyError(err, endpoint) {
  if (err instanceof CatalogError) return err;

  if (err?.name === 'AbortError' || err?.code === 'ERR_CANCELED' || axios.isCancel(err)) {
    return new CatalogError(499, 'CANCELLED', 'Request cancelled');
  }

  if (err?.code === 'ECONNABORTED' || err?.code === 'ETIMEDOUT' || err?.message?.toLowerCase().includes('timeout')) {
    return new CatalogError(504, 'TIMEOUT', 'Catalog request timed out');
  }

  const statusCode = err?.response?.status ?? err?.status;
  if (statusCode === 404) {
    return { isNotFound: true };
  }
  if (statusCode === 400) {
    return new CatalogError(400, 'BAD_REQUEST', 'Invalid catalog request');
  }
  if (statusCode === 429) {
    const retryAfter = parseRetryAfter(err?.response?.headers || err?.headers);
    return new CatalogError(429, 'RATE_LIMITED', 'Catalog rate limit exceeded. Please try again shortly.', {
      retryAfter,
    });
  }
  if (statusCode >= 500 || err?.request || err?.code === 'ENOTFOUND' || err?.code === 'ECONNREFUSED') {
    logger.error('Upstream catalog error', {
      endpoint: sanitizeEndpoint(endpoint),
      statusCode: statusCode || 'network',
    });
    return new CatalogError(502, 'UPSTREAM_ERROR', 'Upstream catalog service unavailable');
  }

  logger.error('Unexpected catalog client error', {
    endpoint: sanitizeEndpoint(endpoint),
  });
  return new CatalogError(502, 'UPSTREAM_ERROR', 'Upstream catalog service unavailable');
}

function isRetryable(catalogErr) {
  return catalogErr instanceof CatalogError && (catalogErr.status === 502 || catalogErr.status === 504);
}

async function executeWithRetry(endpoint, params, { signal, deadlineMs = DEFAULT_DEADLINE_MS } = {}) {
  const startedAt = Date.now();
  const transport = customTransport || defaultTransport;
  let attempts = 0;
  const maxAttempts = 2; // 1 initial + at most 1 retry

  while (attempts < maxAttempts) {
    attempts += 1;
    const elapsed = Date.now() - startedAt;
    const remaining = deadlineMs - elapsed;
    if (remaining <= 0) {
      throw new CatalogError(504, 'TIMEOUT', 'Catalog request deadline exceeded');
    }

    await acquireSlot(signal);
    try {
      const data = await transport(endpoint, params, { signal, timeoutMs: remaining });
      return data;
    } catch (err) {
      const classified = classifyError(err, endpoint);
      if (classified?.isNotFound) {
        return null;
      }
      if (attempts < maxAttempts && isRetryable(classified) && !signal?.aborted) {
        const elapsedAfter = Date.now() - startedAt;
        if (deadlineMs - elapsedAfter > 100) {
          continue;
        }
      }
      throw classified;
    } finally {
      releaseSlot();
    }
  }
}

function raceWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new CatalogError(499, 'CANCELLED', 'Request cancelled'));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new CatalogError(499, 'CANCELLED', 'Request cancelled'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

const fetchFromTMDB = async (endpoint, params = {}, options = {}) => {
  const { signal, deadlineMs = DEFAULT_DEADLINE_MS, bypassCache = false } = options;
  const cleanEndpoint = sanitizeEndpoint(endpoint);
  const cacheKey = `${cleanEndpoint}:${stableStringify(params)}`;

  if (signal?.aborted) {
    throw new CatalogError(499, 'CANCELLED', 'Request cancelled');
  }

  if (!bypassCache) {
    const cachedData = cache.get(cacheKey);
    if (cachedData !== null) {
      return cachedData;
    }
  }

  let inFlight = pendingRequests.get(cacheKey);
  if (!inFlight) {
    const start = process.hrtime();
    let metricStatus = 'success';
    inFlight = executeWithRetry(cleanEndpoint, params, { deadlineMs })
      .then((data) => {
        if (data !== null && !bypassCache) {
          cache.set(cacheKey, data, getCacheTtl(cleanEndpoint));
        }
        return data;
      })
      .catch((err) => {
        metricStatus = 'error';
        throw err;
      })
      .finally(() => {
        pendingRequests.delete(cacheKey);
        const duration = process.hrtime(start);
        const durationInSeconds = duration[0] + duration[1] / 1e9;
        tmdbRequestDuration.observe({ endpoint: cleanEndpoint, status: metricStatus }, durationInSeconds);
      });

    pendingRequests.set(cacheKey, inFlight);
  }

  return raceWithSignal(inFlight, signal);
};

function setTransport(fn) {
  customTransport = typeof fn === 'function' ? fn : null;
}

function resetTransport() {
  customTransport = null;
}

function resetConcurrencyStats() {
  maxObservedUpstream = 0;
}

function getConcurrencyStats() {
  return {
    activeUpstream,
    maxObservedUpstream,
    maxAllowed: MAX_UPSTREAM_CONCURRENCY,
  };
}

module.exports = {
  fetchFromTMDB,
  setTransport,
  resetTransport,
  resetConcurrencyStats,
  getConcurrencyStats,
};
