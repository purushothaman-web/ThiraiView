class CatalogError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'CatalogError';
    this.status = status;
    this.code = code;
    if (extra.retryAfter !== undefined) {
      this.retryAfter = extra.retryAfter;
    }
    if (extra.details !== undefined) {
      this.details = extra.details;
    }
  }

  toJSON() {
    const payload = {
      error: this.message,
      code: this.code,
    };
    if (this.retryAfter !== undefined) {
      payload.retryAfter = this.retryAfter;
    }
    return payload;
  }
}

module.exports = {
  CatalogError,
};
