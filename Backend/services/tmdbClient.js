const axios = require('axios');
const http = require('http');
const https = require('https');
const client = require('prom-client');
const logger = require('./logger');
const cache = require('./cache');

const TMDB_BASE_URL = process.env.TMDB_BASE_URL || 'https://api.themoviedb.org/3';
const TMDB_API_KEY = process.env.TMDB_API_KEY;

// Force IPv4 resolution to bypass IPv6 timeouts seen in ping api.themoviedb.org
const httpsAgent = new https.Agent({
  family: 4, // force IPv4
  keepAlive: true
});

const tmdbClient = axios.create({
  baseURL: TMDB_BASE_URL,
  params: {
    api_key: TMDB_API_KEY,
  },
  timeout: 15000,
  httpsAgent: httpsAgent,
});

// Custom TMDB metrics registered automatically to client.register (global registry)
const tmdbRequestDuration = new client.Histogram({
  name: "tmdb_api_request_duration_seconds",
  help: "Duration of external TMDB API requests in seconds",
  labelNames: ["endpoint", "status"],
  buckets: [0.05, 0.1, 0.3, 0.5, 0.9, 1.5, 3, 5, 10],
});

const fetchFromTMDB = async (endpoint, params = {}) => {
  const cacheKey = `${endpoint}:${JSON.stringify(params)}`;
  const cachedData = cache.get(cacheKey);
  if (cachedData) {
    return cachedData;
  }

  const start = process.hrtime();
  let status = "success";
  try {
    const response = await tmdbClient.get(endpoint, { params });
    const data = response.data;

    // Cache TTL policies
    let ttl = 10 * 60 * 1000; // 10 mins default
    if (endpoint.includes('/movie/')) {
      ttl = 24 * 60 * 60 * 1000; // 24 hours for movie details
    } else if (endpoint.includes('/trending/') || endpoint.includes('/discover/') || endpoint.includes('/collection/')) {
      ttl = 60 * 60 * 1000; // 1 hour for lists and collections
    }

    cache.set(cacheKey, data, ttl);
    return data;
  } catch (error) {
    status = "error";
    if (error.response) {
      const statusCode = error.response.status;
      if (statusCode === 404) return null; // Not found is strictly null
      
      // Capture 500s or 400s in Sentry
      const Sentry = require("@sentry/node");
      Sentry.captureException(error, {
        tags: { dependency: "tmdb" },
        extra: { endpoint, statusCode, responseData: error.response.data }
      });
      logger.error(`TMDB API Error: ${statusCode}`, { endpoint, message: error.message });

      throw new Error(`TMDB API Error: ${statusCode} - ${error.response.data.status_message || error.message}`);
    } else if (error.request) {
      const Sentry = require("@sentry/node");
      Sentry.captureException(error, { tags: { dependency: "tmdb" }, extra: { endpoint } });
      logger.error("TMDB API Error: No response received", { endpoint, message: error.message });

      throw new Error('TMDB API Error: No response received from TMDB. Check network/firewall.');
    } else {
      const Sentry = require("@sentry/node");
      Sentry.captureException(error, { tags: { dependency: "tmdb" } });
      logger.error("TMDB API Setup Error", { message: error.message });

      throw new Error(`TMDB API Setup Error: ${error.message}`);
    }
  } finally {
    const duration = process.hrtime(start);
    const durationInSeconds = duration[0] + duration[1] / 1e9;
    tmdbRequestDuration.observe({ endpoint, status }, durationInSeconds);
  }
};

module.exports = {
  fetchFromTMDB,
};
