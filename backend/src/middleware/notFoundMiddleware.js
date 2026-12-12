const { AppError } = require('../utils/validation');

/**
 * Handles requests to undefined API routes by forwarding a structured 404 AppError.
 */
function notFoundMiddleware(req, res, next) {
  next(
    new AppError(
      404,
      'ROUTE_NOT_FOUND',
      `Endpoint not found: ${req.method} ${req.originalUrl}`
    )
  );
}

module.exports = notFoundMiddleware;
