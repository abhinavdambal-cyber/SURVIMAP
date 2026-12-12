const { findSafeRoute } = require('../services/routingService');
const { validateCoordinates } = require('../utils/validation');

/**
 * Extracts start and destination coordinates from supported request body shapes.
 */
function extractRouteCoordinates(body = {}) {
  const rawStartLat =
    body.start_latitude ?? body.startLatitude ?? body.startLat ?? body.origin?.latitude;
  const rawStartLng =
    body.start_longitude ?? body.startLongitude ?? body.startLng ?? body.origin?.longitude;
  const rawEndLat =
    body.end_latitude ??
    body.endLatitude ??
    body.endLat ??
    body.destination_latitude ??
    body.destination?.latitude;
  const rawEndLng =
    body.end_longitude ??
    body.endLongitude ??
    body.endLng ??
    body.destination_longitude ??
    body.destination?.longitude;

  const start = validateCoordinates(rawStartLat, rawStartLng, 'start_');
  const end = validateCoordinates(rawEndLat, rawEndLng, 'end_');

  return {
    startLat: start.latitude,
    startLng: start.longitude,
    endLat: end.latitude,
    endLng: end.longitude,
  };
}

/**
 * POST /api/routes/safe
 * Calculates a flood- and hazard-safe route using Dijkstra's shortest-path algorithm.
 */
async function calculateSafeRoute(req, res) {
  const coords = extractRouteCoordinates(req.body || {});
  const routeResult = await findSafeRoute(coords);

  return res.status(200).json({
    success: true,
    data: routeResult,
  });
}

module.exports = {
  calculateSafeRoute,
};
