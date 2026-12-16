const { getSupabase } = require('../config/supabase');
const { findSafeRoute } = require('../services/routingService');
const { validateCoordinates, throwOnSupabaseError } = require('../utils/validation');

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

/**
 * GET /api/routes/network
 * Returns blocked road segments with coordinates for map visualization.
 */
async function getBlockedRoads(req, res) {
  const supabase = getSupabase();
  const [nodesRes, edgesRes] = await Promise.all([
    supabase.from('road_nodes').select('id, name, latitude, longitude'),
    supabase
      .from('road_edges')
      .select('id, source_node, destination_node, distance, is_blocked, risk_level')
      .eq('is_blocked', true),
  ]);

  throwOnSupabaseError(nodesRes.error, 'Failed to load road nodes.');
  throwOnSupabaseError(edgesRes.error, 'Failed to load blocked road segments.');

  const nodeMap = new Map((nodesRes.data || []).map((n) => [n.id, n]));
  const blockedSegments = (edgesRes.data || [])
    .map((e) => {
      const from = nodeMap.get(e.source_node);
      const to = nodeMap.get(e.destination_node);
      if (!from || !to) return null;
      return {
        id: e.id,
        from_name: from.name,
        to_name: to.name,
        from: { latitude: from.latitude, longitude: from.longitude },
        to: { latitude: to.latitude, longitude: to.longitude },
        distance_meters: e.distance,
        risk_level: e.risk_level,
      };
    })
    .filter(Boolean);

  return res.status(200).json({
    success: true,
    count: blockedSegments.length,
    data: blockedSegments,
  });
}

module.exports = {
  calculateSafeRoute,
  getBlockedRoads,
};
