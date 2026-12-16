/**
 * Lightweight in-memory rate limiter for Express routes (no external dependencies).
 * @param {{ windowMs?: number, max?: number }} [options]
 */
function createRateLimiter({ windowMs = 60 * 1000, max = 120 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please wait a moment before trying again.',
        },
      });
    }

    return next();
  };
}

module.exports = createRateLimiter;
