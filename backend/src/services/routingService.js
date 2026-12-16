const { getSupabase } = require('../config/supabase');
const { AppError, throwOnSupabaseError } = require('../utils/validation');

const EARTH_RADIUS_METERS = 6371000;
const MAX_SNAP_DISTANCE_METERS = 50000; // 50 km safety threshold for nearest road node

const HAZARD_PROXIMITY_RULES = {
  low: {
    warningRadiusMeters: 150,
    exclusionRadiusMeters: 0,
    weightMultiplier: 0.5,
  },
  medium: {
    warningRadiusMeters: 300,
    exclusionRadiusMeters: 0,
    weightMultiplier: 1.5,
  },
  high: {
    warningRadiusMeters: 500,
    exclusionRadiusMeters: 0,
    weightMultiplier: 4.0,
  },
  critical: {
    warningRadiusMeters: 800,
    exclusionRadiusMeters: 400,
    weightMultiplier: 6.0,
  },
};

/**
 * Minimal binary min-heap priority queue for Dijkstra's algorithm.
 */
class MinHeap {
  constructor() {
    this.items = [];
  }

  isEmpty() {
    return this.items.length === 0;
  }

  push(node) {
    this.items.push(node);
    this._bubbleUp(this.items.length - 1);
  }

  pop() {
    if (this.items.length === 0) return null;
    const min = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      this._sinkDown(0);
    }
    return min;
  }

  _bubbleUp(index) {
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.items[index].priority >= this.items[parentIndex].priority) break;
      [this.items[index], this.items[parentIndex]] = [
        this.items[parentIndex],
        this.items[index],
      ];
      index = parentIndex;
    }
  }

  _sinkDown(index) {
    const length = this.items.length;
    while (true) {
      const left = 2 * index + 1;
      const right = 2 * index + 2;
      let smallest = index;

      if (left < length && this.items[left].priority < this.items[smallest].priority) {
        smallest = left;
      }
      if (right < length && this.items[right].priority < this.items[smallest].priority) {
        smallest = right;
      }
      if (smallest === index) break;

      [this.items[index], this.items[smallest]] = [
        this.items[smallest],
        this.items[index],
      ];
      index = smallest;
    }
  }
}

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Calculates great-circle Haversine distance in meters between two coordinates.
 */
function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Computes approximate shortest distance in meters from point P to line segment AB.
 */
function pointToSegmentMeters(pLat, pLng, aLat, aLng, bLat, bLng) {
  const refLatRad = toRadians((aLat + bLat) / 2);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos(refLatRad);

  const ax = 0;
  const ay = 0;
  const bx = (bLng - aLng) * metersPerDegLng;
  const by = (bLat - aLat) * metersPerDegLat;
  const px = (pLng - aLng) * metersPerDegLng;
  const py = (pLat - aLat) * metersPerDegLat;

  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby;

  if (abLenSq === 0) {
    return Math.hypot(px, py);
  }

  const t = Math.max(0, Math.min(1, (px * abx + py * aby) / abLenSq));
  const closestX = ax + t * abx;
  const closestY = ay + t * aby;

  return Math.hypot(px - closestX, py - closestY);
}

/**
 * Finds the nearest road node to a given coordinate pair.
 */
function findNearestNode(lat, lng, nodes) {
  let bestNode = null;
  let bestDistance = Infinity;

  for (const node of nodes) {
    const dist = haversineMeters(lat, lng, node.latitude, node.longitude);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestNode = node;
    }
  }

  return { node: bestNode, distanceMeters: bestDistance };
}

/**
 * Evaluates hazard exposure along a road segment between two nodes.
 */
function evaluateSegmentHazards(fromNode, toNode, activeHazards) {
  let blockedByHazard = false;
  let hazardMultiplier = 0;
  const nearbyHazards = [];

  for (const hazard of activeHazards) {
    const rule = HAZARD_PROXIMITY_RULES[hazard.severity] || HAZARD_PROXIMITY_RULES.medium;
    const distanceMeters = pointToSegmentMeters(
      hazard.latitude,
      hazard.longitude,
      fromNode.latitude,
      fromNode.longitude,
      toNode.latitude,
      toNode.longitude
    );

    if (rule.exclusionRadiusMeters > 0 && distanceMeters <= rule.exclusionRadiusMeters) {
      blockedByHazard = true;
      return {
        blockedByHazard: true,
        blockingHazard: {
          id: hazard.id,
          title: hazard.title,
          severity: hazard.severity,
          distance_meters: Math.round(distanceMeters),
        },
        hazardMultiplier: Infinity,
        nearbyHazards: [],
      };
    }

    if (distanceMeters <= rule.warningRadiusMeters) {
      const proximityFactor = 1 - distanceMeters / (rule.warningRadiusMeters + 1);
      hazardMultiplier += rule.weightMultiplier * (0.5 + proximityFactor);
      nearbyHazards.push({
        id: hazard.id,
        title: hazard.title,
        hazard_type: hazard.hazard_type,
        severity: hazard.severity,
        distance_meters: Math.round(distanceMeters),
      });
    }
  }

  return {
    blockedByHazard,
    hazardMultiplier,
    nearbyHazards,
  };
}

/**
 * Pure Dijkstra shortest-path solver operating on road_nodes, road_edges, and hazards.
 * Never falls back to straight-line estimation when no verified graph route exists.
 */
function calculateSafeRouteFromData({
  startLat,
  startLng,
  endLat,
  endLng,
  nodes,
  edges,
  hazards = [],
}) {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    throw new AppError(
      422,
      'ROAD_NETWORK_UNAVAILABLE',
      'No road nodes are available in the database; cannot verify a safe route.'
    );
  }
  if (!Array.isArray(edges) || edges.length === 0) {
    throw new AppError(
      422,
      'ROAD_NETWORK_UNAVAILABLE',
      'No road edges are available in the database; cannot verify a safe route.'
    );
  }

  const activeHazards = hazards.filter(
    (h) => h.status === 'active' || h.status === 'verified'
  );

  const startSnap = findNearestNode(startLat, startLng, nodes);
  const endSnap = findNearestNode(endLat, endLng, nodes);

  if (
    !startSnap.node ||
    !endSnap.node ||
    startSnap.distanceMeters > MAX_SNAP_DISTANCE_METERS ||
    endSnap.distanceMeters > MAX_SNAP_DISTANCE_METERS
  ) {
    throw new AppError(
      422,
      'OUT_OF_COVERAGE',
      'Starting or destination coordinates are outside mapped road network coverage; cannot verify a safe route.'
    );
  }

  // Ensure start or end node itself is not inside a critical hazard exclusion zone
  for (const hazard of activeHazards) {
    const rule = HAZARD_PROXIMITY_RULES[hazard.severity];
    if (rule && rule.exclusionRadiusMeters > 0) {
      const distStart = haversineMeters(
        startSnap.node.latitude,
        startSnap.node.longitude,
        hazard.latitude,
        hazard.longitude
      );
      const distEnd = haversineMeters(
        endSnap.node.latitude,
        endSnap.node.longitude,
        hazard.latitude,
        hazard.longitude
      );
      if (distStart <= rule.exclusionRadiusMeters || distEnd <= rule.exclusionRadiusMeters) {
        throw new AppError(
          422,
          'NO_SAFE_ROUTE',
          'No safe route exists because the origin or destination area is within a critical hazard zone.'
        );
      }
    }
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adjacency = new Map(nodes.map((n) => [n.id, []]));
  const explicitPairs = new Set(
    edges.map((e) => `${e.source_node}->${e.destination_node}`)
  );

  let avoidedBlockedRoads = 0;
  let avoidedCriticalHazardRoads = 0;
  const excludedRoads = [];

  for (const edge of edges) {
    const fromNode = nodeMap.get(edge.source_node);
    const toNode = nodeMap.get(edge.destination_node);
    if (!fromNode || !toNode) continue;

    if (edge.is_blocked) {
      avoidedBlockedRoads += 1;
      excludedRoads.push({
        edge_id: edge.id,
        from_name: fromNode.name,
        to_name: toNode.name,
        reason: 'Road marked blocked (impassable)',
      });
      continue;
    }

    const baseDistance = Number(edge.distance);
    if (!Number.isFinite(baseDistance) || baseDistance <= 0) continue;

    const hazardEval = evaluateSegmentHazards(fromNode, toNode, activeHazards);
    if (hazardEval.blockedByHazard) {
      avoidedCriticalHazardRoads += 1;
      const bh = hazardEval.blockingHazard;
      excludedRoads.push({
        edge_id: edge.id,
        from_name: fromNode.name,
        to_name: toNode.name,
        reason: bh
          ? `Within ${bh.distance_meters}m of critical hazard: ${bh.title}`
          : 'Impacted by critical hazard',
      });
      continue;
    }

    const riskLevel = Number.isFinite(Number(edge.risk_level))
      ? Math.max(0, Number(edge.risk_level))
      : 0;
    const riskMultiplier = riskLevel * 0.25;
    const effectiveWeight =
      baseDistance * (1 + riskMultiplier + hazardEval.hazardMultiplier);

    const forwardEntry = {
      edgeId: edge.id,
      to: edge.destination_node,
      distance: baseDistance,
      riskLevel,
      effectiveWeight,
      nearbyHazards: hazardEval.nearbyHazards,
    };
    adjacency.get(edge.source_node).push(forwardEntry);

    // Support bidirectional traversal when the reverse direction is not explicitly defined
    const reverseKey = `${edge.destination_node}->${edge.source_node}`;
    if (!explicitPairs.has(reverseKey)) {
      adjacency.get(edge.destination_node).push({
        edgeId: edge.id,
        to: edge.source_node,
        distance: baseDistance,
        riskLevel,
        effectiveWeight,
        nearbyHazards: hazardEval.nearbyHazards,
      });
    }
  }

  // Handle origin and destination snapping to the exact same node
  if (startSnap.node.id === endSnap.node.id) {
    return {
      nodes: [startSnap.node],
      coordinates: [
        { latitude: startSnap.node.latitude, longitude: startSnap.node.longitude },
      ],
      segments: [],
      total_distance: 0,
      total_distance_unit: 'meters',
      total_distance_km: 0,
      snap_distances_meters: {
        start: Math.round(startSnap.distanceMeters),
        end: Math.round(endSnap.distanceMeters),
      },
      safety_summary: {
        verified_safe: true,
        avoided_blocked_roads: avoidedBlockedRoads,
        avoided_critical_hazard_roads: avoidedCriticalHazardRoads,
        active_hazards_evaluated: activeHazards.length,
        max_segment_risk_level: 0,
        warnings: [],
      },
    };
  }

  // Helper to run Binary Min-Heap Dijkstra, optionally excluding a specific edgeId
  function runDijkstra(excludedEdgeId = null) {
    const weights = new Map();
    const previous = new Map();
    const visited = new Set();
    const heap = new MinHeap();

    for (const node of nodes) {
      weights.set(node.id, Infinity);
    }
    weights.set(startSnap.node.id, 0);
    heap.push({ id: startSnap.node.id, priority: 0 });

    while (!heap.isEmpty()) {
      const current = heap.pop();
      if (!current || visited.has(current.id)) continue;
      visited.add(current.id);

      if (current.id === endSnap.node.id) break;

      const neighbors = adjacency.get(current.id) || [];
      for (const edge of neighbors) {
        if (visited.has(edge.to)) continue;
        if (excludedEdgeId && edge.edgeId === excludedEdgeId) continue;

        const candidateWeight = weights.get(current.id) + edge.effectiveWeight;
        if (candidateWeight < weights.get(edge.to)) {
          weights.set(edge.to, candidateWeight);
          previous.set(edge.to, { fromNodeId: current.id, edge });
          heap.push({ id: edge.to, priority: candidateWeight });
        }
      }
    }

    if (weights.get(endSnap.node.id) === Infinity) return null;

    const orderedNodes = [];
    const orderedSegments = [];
    let cursor = endSnap.node.id;
    while (cursor) {
      orderedNodes.unshift(nodeMap.get(cursor));
      const prev = previous.get(cursor);
      if (!prev) break;
      orderedSegments.unshift({
        edge_id: prev.edge.edgeId,
        from_node: prev.fromNodeId,
        to_node: cursor,
        distance_meters: prev.edge.distance,
        risk_level: prev.edge.riskLevel,
        effective_weight: Number(prev.edge.effectiveWeight.toFixed(2)),
        nearby_hazards: prev.edge.nearbyHazards,
      });
      cursor = prev.fromNodeId;
    }
    return { orderedNodes, orderedSegments };
  }

  const primary = runDijkstra(null);
  if (!primary) {
    throw new AppError(
      422,
      'NO_SAFE_ROUTE',
      'No safe route exists between the specified locations. Connecting roads may be blocked or impacted by critical hazards.'
    );
  }

  const { orderedNodes, orderedSegments } = primary;

  const totalDistanceMeters = orderedSegments.reduce(
    (sum, seg) => sum + seg.distance_meters,
    0
  );
  const maxRiskLevel = orderedSegments.reduce(
    (max, seg) => Math.max(max, seg.risk_level),
    0
  );
  const warnings = [];
  const seenWarningIds = new Set();
  for (const seg of orderedSegments) {
    for (const hazard of seg.nearby_hazards) {
      if (!seenWarningIds.has(hazard.id)) {
        seenWarningIds.add(hazard.id);
        warnings.push(hazard);
      }
    }
  }

  const riskClassification =
    maxRiskLevel <= 2 && warnings.length === 0
      ? 'Low Risk'
      : maxRiskLevel <= 5 && warnings.length <= 1
        ? 'Moderate Risk'
        : 'High Risk';

  // Find up to 2 distinct alternative routes by excluding primary path edges one at a time
  const alternativeRoutes = [];
  const seenSignatures = new Set([orderedNodes.map((n) => n.id).join('>')]);
  for (const seg of orderedSegments) {
    if (alternativeRoutes.length >= 2) break;
    const alt = runDijkstra(seg.edge_id);
    if (!alt) continue;
    const sig = alt.orderedNodes.map((n) => n.id).join('>');
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    const altDist = alt.orderedSegments.reduce((s, x) => s + x.distance_meters, 0);
    const altMaxRisk = alt.orderedSegments.reduce((m, x) => Math.max(m, x.risk_level), 0);
    alternativeRoutes.push({
      nodes: alt.orderedNodes,
      coordinates: alt.orderedNodes.map((n) => ({
        latitude: n.latitude,
        longitude: n.longitude,
      })),
      total_distance: Number(altDist.toFixed(2)),
      total_distance_km: Number((altDist / 1000).toFixed(3)),
      estimated_travel_time: {
        driving_minutes: Math.max(1, Math.round((altDist / 1000 / 30) * 60)),
        walking_minutes: Math.max(1, Math.round((altDist / 1000 / 4.5) * 60)),
      },
      risk_classification: altMaxRisk <= 2 ? 'Low Risk' : altMaxRisk <= 5 ? 'Moderate Risk' : 'High Risk',
    });
  }

  return {
    nodes: orderedNodes,
    coordinates: orderedNodes.map((n) => ({
      latitude: n.latitude,
      longitude: n.longitude,
    })),
    segments: orderedSegments,
    total_distance: Number(totalDistanceMeters.toFixed(2)),
    total_distance_unit: 'meters',
    total_distance_km: Number((totalDistanceMeters / 1000).toFixed(3)),
    estimated_travel_time: {
      driving_minutes: Math.max(1, Math.round((totalDistanceMeters / 1000 / 30) * 60)),
      walking_minutes: Math.max(1, Math.round((totalDistanceMeters / 1000 / 4.5) * 60)),
    },
    risk_classification: riskClassification,
    excluded_roads: excludedRoads,
    alternative_routes: alternativeRoutes,
    snap_distances_meters: {
      start: Math.round(startSnap.distanceMeters),
      end: Math.round(endSnap.distanceMeters),
    },
    safety_disclaimer:
      'Calculated from available road and hazard reports only. Conditions can change rapidly—never enter flooded roads.',
    safety_summary: {
      verified_safe: true,
      avoided_blocked_roads: avoidedBlockedRoads,
      avoided_critical_hazard_roads: avoidedCriticalHazardRoads,
      active_hazards_evaluated: activeHazards.length,
      max_segment_risk_level: maxRiskLevel,
      warnings,
    },
  };
}

/**
 * Fetches live road graph & active hazards from Supabase and calculates a safe route.
 */
async function findSafeRoute({ startLat, startLng, endLat, endLng }) {
  const supabase = getSupabase();

  const [nodesRes, edgesRes, hazardsRes] = await Promise.all([
    supabase.from('road_nodes').select('id, name, latitude, longitude'),
    supabase
      .from('road_edges')
      .select('id, source_node, destination_node, distance, is_blocked, risk_level'),
    supabase
      .from('hazards')
      .select('id, title, latitude, longitude, severity, hazard_type, status')
      .in('status', ['active', 'verified']),
  ]);

  throwOnSupabaseError(nodesRes.error, 'Failed to fetch road nodes.');
  throwOnSupabaseError(edgesRes.error, 'Failed to fetch road edges.');
  throwOnSupabaseError(hazardsRes.error, 'Failed to fetch hazard data.');

  return calculateSafeRouteFromData({
    startLat,
    startLng,
    endLat,
    endLng,
    nodes: nodesRes.data,
    edges: edgesRes.data,
    hazards: hazardsRes.data,
  });
}

module.exports = {
  haversineMeters,
  pointToSegmentMeters,
  calculateSafeRouteFromData,
  findSafeRoute,
};
