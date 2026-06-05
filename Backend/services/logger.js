const winston = require("winston");
const LokiTransport = require("winston-loki");

const logger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: "thiraiview-backend", environment: process.env.NODE_ENV || "development" },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      ),
    }),
  ],
});

// If LOKI_URL is provided, configure Loki transport for centralized logging (e.g. locally or via Grafana Cloud)
if (process.env.LOKI_URL) {
  logger.add(
    new LokiTransport({
      host: process.env.LOKI_URL,
      labels: { app: "thiraiview-backend" },
      json: true,
      replaceTimestamp: true,
      onConnectionError: (err) => console.error("Loki connection error:", err)
    })
  );
}

module.exports = logger;
