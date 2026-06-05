require("./instrument");
const Sentry = require("@sentry/node");

const express = require("express");
const cors = require("cors");
const compression = require("compression");
const morgan = require("morgan");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const client = require("prom-client");
const logger = require("./services/logger");

const app = express();

// Set up default Prometheus metrics collection
client.collectDefaultMetrics();

// Custom Prometheus HTTP Metrics
const httpRequestsTotal = new client.Counter({
  name: "http_requests_total",
  help: "Total number of HTTP requests",
  labelNames: ["method", "route", "status_code"],
});

const httpRequestDuration = new client.Histogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status_code"],
  buckets: [0.05, 0.1, 0.3, 0.5, 0.9, 1.5, 3, 5, 10],
});

const catalogRoutes = require("./routes/catalog");

const PORT = process.env.PORT || 5000; 
const NODE_ENV = process.env.NODE_ENV;
const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");

// Basic env validation
const requiredEnv = ["TMDB_API_KEY"];
const missing = requiredEnv.filter((k) => !process.env[k]);
if (missing.length) {
  logger.warn("Missing env vars: " + missing.join(", "));
}

app.set('trust proxy', 1);

// HTTP Metrics middleware
app.use((req, res, next) => {
  const start = process.hrtime();
  res.on("finish", () => {
    const duration = process.hrtime(start);
    const durationInSeconds = duration[0] + duration[1] / 1e9;
    const route = req.route ? req.route.path : req.path;
    
    httpRequestsTotal.inc({ method: req.method, route, status_code: res.statusCode });
    httpRequestDuration.observe({ method: req.method, route, status_code: res.statusCode }, durationInSeconds);
  });
  next();
});

app.use(helmet());
app.use(compression());
app.use(
  morgan("combined", {
    skip: (req, res) => res.statusCode < 400 && NODE_ENV === 'production',
    stream: { write: (message) => logger.info(message.trim()) }
  })
);

const allowedOrigins = [FRONTEND_URL, "http://localhost:5173"]; 
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      const normalizedOrigin = origin.replace(/\/$/, "");

      if (allowedOrigins.includes(normalizedOrigin)) return cb(null, true);
      
      if (FRONTEND_URL && normalizedOrigin === FRONTEND_URL) return cb(null, true);
      
      if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') return cb(null, true);
      
      console.warn(`Blocked CORS origin: ${origin}`);
      return cb(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "OPTIONS"], 
  })
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, 
  max: 500, 
  message: { error: 'Too many requests, please try again later.' }
});
app.use(limiter);

app.use(express.json());

app.get("/", (req, res) => res.send("ThiraiView Catalog API"));

app.use("/catalog", catalogRoutes);

// Metrics endpoint
app.get("/metrics", async (req, res) => {
  try {
    res.set("Content-Type", client.register.contentType);
    res.end(await client.register.metrics());
  } catch (err) {
    logger.error("Failed to generate metrics", { error: err.message });
    res.status(500).end(err);
  }
});

app.use((req, res, next) => {
  res.status(404).json({ error: "Route not found" });
});

// Sentry error handler (must be registered before custom error handlers)
if (process.env.SENTRY_DSN) {
  Sentry.setupExpressErrorHandler(app);
}

app.use((err, req, res, next) => {
  logger.error("Internal Server Error", { 
    error: err.message, 
    stack: err.stack,
    path: req.path
  });
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({ error: "CORS policy violation" });
  }
  res.status(500).json({ error: "Internal server error" });
});

const server = app.listen(PORT, (error) => {
  if (error) throw error;
  logger.info(`🚀 Server running in ${NODE_ENV} mode on port ${PORT}`);
});

const signals = ["SIGINT", "SIGTERM"];
signals.forEach((sig) => {
  process.on(sig, () => {
    logger.info(`Received ${sig}, shutting down gracefully...`);
    server.close(() => {
      logger.info("HTTP server closed");
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
});

module.exports = app;
