import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

const MAX_CACHE_ENTRIES = 100;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes absolute
const cache = new Map();

function buildCacheKey(config) {
  const params = config.params ? JSON.stringify(config.params) : '';
  return `${config.url || ''}:${params}`;
}

function setBoundedCache(key, data) {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { data, timestamp: Date.now() });
}

export function clearApiCache() {
  cache.clear();
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    if (config.method === 'get' && !config.skipCache) {
      const key = buildCacheKey(config);
      const cached = cache.get(key);
      if (cached) {
        if (Date.now() - cached.timestamp < CACHE_TTL) {
          config.adapter = () =>
            Promise.resolve({
              data: cached.data,
              status: 200,
              statusText: 'OK',
              headers: {},
              config,
              request: {},
            });
        } else {
          cache.delete(key);
        }
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    if (response.config?.method === 'get' && !response.config?.skipCache && response.status === 200) {
      const key = buildCacheKey(response.config);
      if (!cache.has(key)) {
        setBoundedCache(key, response.data);
      }
    }
    return response;
  },
  async (error) => {
    if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }

    const config = error?.config;
    if (!config) {
      return Promise.reject(error);
    }

    const status = error?.response?.status;
    const isTransient = !error.response || status >= 500 || error.code === 'ECONNABORTED';

    // Single retry owner: at most 1 retry for transient failures; never retry 4xx
    config._retryCount = config._retryCount || 0;
    if (isTransient && config._retryCount < 1) {
      config._retryCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 600));
      if (config.signal?.aborted) {
        return Promise.reject(error);
      }
      return apiClient(config);
    }

    return Promise.reject(error);
  }
);

export default apiClient;
