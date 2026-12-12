/**
 * Centralized Express error-handling middleware.
 * Ensures consistent JSON error payloads and never exposes internal stack traces,
 * database internals, or environment secrets to API consumers.
 */
// eslint-disable-next-line no-unused-vars
function errorMiddleware(err, req, res, next) {
  // Handle malformed JSON request bodies from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
      },
    });
  }

  // Handle CORS origin rejection cleanly
  if (err && err.code === 'CORS_ORIGIN_DENIED') {
    return res.status(403).json({
      success: false,
      error: {
        code: 'CORS_ORIGIN_DENIED',
        message: 'Origin is not allowed by CORS policy.',
      },
    });
  }

  // Operational errors thrown intentionally by validators/controllers/services
  if (err && err.isOperational) {
    const payload = {
      success: false,
      error: {
        code: err.code || 'BAD_REQUEST',
        message: err.message,
      },
    };
    if (err.details !== undefined) {
      payload.error.details = err.details;
    }
    return res.status(err.statusCode || 400).json(payload);
  }

  // Log only safe summary on the server (never log env vars or keys)
  console.error('[SURVIMAP ERROR]', {
    method: req.method,
    path: req.originalUrl,
    name: err?.name || 'Error',
    message: err?.message || 'Unexpected internal error',
  });

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred.',
    },
  });
}

module.exports = errorMiddleware;
