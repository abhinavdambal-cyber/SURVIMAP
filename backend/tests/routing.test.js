const test = require('node:test');
const assert = require('node:assert/strict');

const { calculateSafeRouteFromData } = require('../src/services/routingService');
const { validateSupabaseEnv } = require('../src/config/supabase');

const SAMPLE_NODES = [
  { id: 'n1', name: 'Central Junction', latitude: 12.9716, longitude: 77.5946 },
  { id: 'n2', name: 'Riverfront Bridge', latitude: 12.9750, longitude: 77.5980 },
  { id: 'n3', name: 'Highland North', latitude: 12.9785, longitude: 77.5935 },
  { id: 'n4', name: 'Highland East', latitude: 12.9795, longitude: 77.6015 },
  { id: 'n5', name: 'District Relief Hub', latitude: 12.9765, longitude: 77.6060 },
];

test('validateSupabaseEnv rejects missing, HTTP, placeholder, and malformed credentials without leaking secrets', () => {
  assert.throws(
    () => validateSupabaseEnv({}),
    (err) => err.code === 'ENV_CONFIG_ERROR' && /SUPABASE_URL is missing/.test(err.message)
  );

  assert.throws(
    () =>
      validateSupabaseEnv({
        SUPABASE_URL: 'http://myproj.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'super-secret-value-that-must-not-leak',
      }),
    (err) =>
      err.code === 'ENV_CONFIG_ERROR' &&
      /HTTPS protocol/.test(err.message) &&
      !err.message.includes('super-secret-value-that-must-not-leak')
  );

  assert.throws(
    () =>
      validateSupabaseEnv({
        SUPABASE_URL: 'https://your-project-ref.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'your-supabase-service-role-key',
      }),
    (err) => err.code === 'ENV_CONFIG_ERROR' && /placeholder/.test(err.message)
  );

  const valid = validateSupabaseEnv({
    SUPABASE_URL: 'https://abcdefghij.supabase.co/',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_1234567890abcdef1234567890',
  });
  assert.equal(valid.supabaseUrl, 'https://abcdefghij.supabase.co');
});

test('Dijkstra selects shortest route when all roads are clear', () => {
  const edges = [
    { id: 'e1', source_node: 'n1', destination_node: 'n2', distance: 500, is_blocked: false, risk_level: 1 },
    { id: 'e2', source_node: 'n2', destination_node: 'n5', distance: 900, is_blocked: false, risk_level: 1 },
    { id: 'e3', source_node: 'n1', destination_node: 'n3', distance: 780, is_blocked: false, risk_level: 1 },
    { id: 'e4', source_node: 'n3', destination_node: 'n4', distance: 875, is_blocked: false, risk_level: 1 },
    { id: 'e5', source_node: 'n4', destination_node: 'n5', distance: 590, is_blocked: false, risk_level: 1 },
  ];

  const result = calculateSafeRouteFromData({
    startLat: 12.9716,
    startLng: 77.5946,
    endLat: 12.9765,
    endLng: 77.6060,
    nodes: SAMPLE_NODES,
    edges,
    hazards: [],
  });

  assert.deepEqual(
    result.nodes.map((n) => n.id),
    ['n1', 'n2', 'n5']
  );
  assert.equal(result.total_distance, 1400);
  assert.equal(result.coordinates.length, 3);
  assert.equal(result.safety_summary.verified_safe, true);
});

test('Dijkstra avoids blocked roads and takes longer safe bypass', () => {
  const edges = [
    { id: 'e1', source_node: 'n1', destination_node: 'n2', distance: 500, is_blocked: false, risk_level: 1 },
    { id: 'e2', source_node: 'n2', destination_node: 'n5', distance: 900, is_blocked: true, risk_level: 10 },
    { id: 'e3', source_node: 'n1', destination_node: 'n3', distance: 780, is_blocked: false, risk_level: 1 },
    { id: 'e4', source_node: 'n3', destination_node: 'n4', distance: 875, is_blocked: false, risk_level: 1 },
    { id: 'e5', source_node: 'n4', destination_node: 'n5', distance: 590, is_blocked: false, risk_level: 2 },
  ];

  const result = calculateSafeRouteFromData({
    startLat: 12.9716,
    startLng: 77.5946,
    endLat: 12.9765,
    endLng: 77.6060,
    nodes: SAMPLE_NODES,
    edges,
    hazards: [],
  });

  assert.deepEqual(
    result.nodes.map((n) => n.id),
    ['n1', 'n3', 'n4', 'n5']
  );
  assert.equal(result.total_distance, 2245);
  assert.equal(result.safety_summary.avoided_blocked_roads, 1);
  assert.equal(result.excluded_roads.length, 1);
  assert.equal(typeof result.estimated_travel_time.driving_minutes, 'number');
  assert.ok(['Low Risk', 'Moderate Risk', 'High Risk'].includes(result.risk_classification));
  assert.ok(result.safety_disclaimer.length > 0);
});

test('Dijkstra avoids road segments affected by critical hazards', () => {
  const edges = [
    { id: 'e1', source_node: 'n1', destination_node: 'n2', distance: 500, is_blocked: false, risk_level: 1 },
    { id: 'e2', source_node: 'n2', destination_node: 'n5', distance: 900, is_blocked: false, risk_level: 2 },
    { id: 'e3', source_node: 'n1', destination_node: 'n3', distance: 780, is_blocked: false, risk_level: 1 },
    { id: 'e4', source_node: 'n3', destination_node: 'n4', distance: 875, is_blocked: false, risk_level: 1 },
    { id: 'e5', source_node: 'n4', destination_node: 'n5', distance: 590, is_blocked: false, risk_level: 1 },
  ];

  const hazards = [
    {
      id: 'h1',
      title: 'Severe Flood on Riverfront',
      latitude: 12.9753,
      longitude: 77.5998,
      severity: 'critical',
      hazard_type: 'flood',
      status: 'verified',
    },
  ];

  const result = calculateSafeRouteFromData({
    startLat: 12.9716,
    startLng: 77.5946,
    endLat: 12.9765,
    endLng: 77.6060,
    nodes: SAMPLE_NODES,
    edges,
    hazards,
  });

  assert.deepEqual(
    result.nodes.map((n) => n.id),
    ['n1', 'n3', 'n4', 'n5']
  );
  assert.equal(result.safety_summary.avoided_critical_hazard_roads, 2);
});

test('Dijkstra returns NO_SAFE_ROUTE error when all connecting roads are blocked', () => {
  const edges = [
    { id: 'e1', source_node: 'n1', destination_node: 'n2', distance: 500, is_blocked: true, risk_level: 10 },
    { id: 'e2', source_node: 'n2', destination_node: 'n5', distance: 900, is_blocked: true, risk_level: 10 },
    { id: 'e3', source_node: 'n1', destination_node: 'n3', distance: 780, is_blocked: true, risk_level: 10 },
  ];

  assert.throws(
    () =>
      calculateSafeRouteFromData({
        startLat: 12.9716,
        startLng: 77.5946,
        endLat: 12.9765,
        endLng: 77.6060,
        nodes: SAMPLE_NODES,
        edges,
        hazards: [],
      }),
    (err) => err.code === 'NO_SAFE_ROUTE' && err.statusCode === 422
  );
});

test('Dijkstra rejects coordinates outside road network coverage', () => {
  const edges = [
    { id: 'e1', source_node: 'n1', destination_node: 'n2', distance: 500, is_blocked: false, risk_level: 1 },
  ];

  assert.throws(
    () =>
      calculateSafeRouteFromData({
        startLat: 12.9716,
        startLng: 77.5946,
        endLat: 28.6139,
        endLng: 77.2090,
        nodes: SAMPLE_NODES,
        edges,
        hazards: [],
      }),
    (err) => err.code === 'OUT_OF_COVERAGE' && err.statusCode === 422
  );
});
