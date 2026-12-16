const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

// Ensure valid test env values exist before loading app modules
process.env.SUPABASE_URL = 'https://testproject123.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key_1234567890abcdef';
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.ADMIN_API_KEY = 'test-admin-secret';

const supabaseModule = require('../src/config/supabase');

// Lightweight in-memory Supabase query builder stub for isolated HTTP API tests
function createInMemorySupabase() {
  const db = {
    shelters: [],
    hazards: [],
    hazard_reports: [],
    report_verifications: [],
    road_nodes: [
      { id: '11111111-1111-4111-8111-111111111101', name: 'Node A', latitude: 12.9716, longitude: 77.5946 },
      { id: '11111111-1111-4111-8111-111111111102', name: 'Node B', latitude: 12.9750, longitude: 77.5980 },
      { id: '11111111-1111-4111-8111-111111111103', name: 'Node C', latitude: 12.9785, longitude: 77.5935 },
      { id: '11111111-1111-4111-8111-111111111104', name: 'Node D', latitude: 12.9765, longitude: 77.6060 },
    ],
    road_edges: [
      {
        id: '22222222-2222-4222-8222-222222222201',
        source_node: '11111111-1111-4111-8111-111111111101',
        destination_node: '11111111-1111-4111-8111-111111111102',
        distance: 500,
        is_blocked: false,
        risk_level: 1,
      },
      {
        id: '22222222-2222-4222-8222-222222222202',
        source_node: '11111111-1111-4111-8111-111111111102',
        destination_node: '11111111-1111-4111-8111-111111111104',
        distance: 800,
        is_blocked: true,
        risk_level: 9,
      },
      {
        id: '22222222-2222-4222-8222-222222222203',
        source_node: '11111111-1111-4111-8111-111111111101',
        destination_node: '11111111-1111-4111-8111-111111111103',
        distance: 780,
        is_blocked: false,
        risk_level: 1,
      },
      {
        id: '22222222-2222-4222-8222-222222222204',
        source_node: '11111111-1111-4111-8111-111111111103',
        destination_node: '11111111-1111-4111-8111-111111111104',
        distance: 1100,
        is_blocked: false,
        risk_level: 1,
      },
    ],
    emergency_contacts: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        name: 'Flood Control',
        phone_number: '1070',
        department: 'Disaster Management',
        location: 'Central HQ',
      },
    ],
    sos_requests: [],
  };

  function makeBuilder(table) {
    let rows = [...(db[table] || [])];
    let action = 'select';
    let payload = null;
    let filters = [];
    let isSingle = false;
    let isMaybeSingle = false;

    const builder = {
      select() {
        return builder;
      },
      insert(data) {
        action = 'insert';
        payload = data;
        return builder;
      },
      update(data) {
        action = 'update';
        payload = data;
        return builder;
      },
      eq(col, val) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      in(col, vals) {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      ilike(col, pattern) {
        const needle = pattern.replace(/%/g, '').toLowerCase();
        filters.push((r) => String(r[col] || '').toLowerCase().includes(needle));
        return builder;
      },
      order() {
        return builder;
      },
      single() {
        isSingle = true;
        return builder;
      },
      maybeSingle() {
        isMaybeSingle = true;
        return builder;
      },
      then(resolve) {
        if (action === 'insert') {
          const newRow = {
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...payload,
          };
          db[table].push(newRow);
          return resolve({ data: isSingle ? newRow : [newRow], error: null });
        }

        const matched = rows.filter((r) => filters.every((fn) => fn(r)));

        if (action === 'update') {
          const updatedRows = matched.map((row) => {
            Object.assign(row, payload);
            return row;
          });
          if (isSingle || isMaybeSingle) {
            return resolve({ data: updatedRows[0] || null, error: null });
          }
          return resolve({ data: updatedRows, error: null });
        }

        if (isSingle) {
          return resolve({
            data: matched[0] || null,
            error: matched[0] ? null : { code: 'PGRST116' },
          });
        }
        if (isMaybeSingle) {
          return resolve({ data: matched[0] || null, error: null });
        }
        return resolve({ data: matched, error: null });
      },
    };
    return builder;
  }

  return {
    from(table) {
      return makeBuilder(table);
    },
  };
}

const fakeClient = createInMemorySupabase();
supabaseModule.setSupabaseClient(fakeClient);

const { createApp } = require('../index');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/health returns 200 and server status', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.status, 'ok');
  assert.equal(body.database.connected, true);
});

test('Shelters CRUD & validation flow works cleanly', async () => {
  // Invalid payload rejected
  const badRes = await fetch(`${baseUrl}/api/shelters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bad', address: 'X', latitude: 150, longitude: 77, capacity: 10 }),
  });
  assert.equal(badRes.status, 400);

  // Create shelter
  const createRes = await fetch(`${baseUrl}/api/shelters`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Civic Hall',
      address: '10 Main Rd',
      latitude: 12.97,
      longitude: 77.59,
      capacity: 100,
      available_capacity: 80,
      contact_number: '+91-80-1111-2222',
    }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  const shelterId = created.data.id;

  // List & get by id
  const listRes = await fetch(`${baseUrl}/api/shelters`);
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.equal(listBody.count, 1);

  const getRes = await fetch(`${baseUrl}/api/shelters/${shelterId}`);
  assert.equal(getRes.status, 200);

  // Patch shelter
  const patchRes = await fetch(`${baseUrl}/api/shelters/${shelterId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ available_capacity: 0, status: 'full' }),
  });
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.data.status, 'full');
});

test('Hazards and Hazard Reports endpoints validate and store records', async () => {
  const hazardRes = await fetch(`${baseUrl}/api/hazards`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Underpass Flood',
      description: 'Deep water blocking cars',
      latitude: 12.975,
      longitude: 77.599,
      severity: 'high',
      hazard_type: 'flood',
    }),
  });
  assert.equal(hazardRes.status, 201);
  const hazardBody = await hazardRes.json();

  const patchHazard = await fetch(`${baseUrl}/api/hazards/${hazardBody.data.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'verified' }),
  });
  assert.equal(patchHazard.status, 200);

  const reportRes = await fetch(`${baseUrl}/api/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      latitude: 12.974,
      longitude: 77.596,
      description: 'Knee-deep water near bus stand',
      hazard_type: 'flood',
    }),
  });
  assert.equal(reportRes.status, 201);

  const reportsList = await fetch(`${baseUrl}/api/reports`);
  assert.equal(reportsList.status, 200);
  const reportsBody = await reportsList.json();
  assert.equal(reportsBody.count, 1);
});

test('POST /api/routes/safe computes Dijkstra route avoiding blocked road', async () => {
  const res = await fetch(`${baseUrl}/api/routes/safe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      start_latitude: 12.9716,
      start_longitude: 77.5946,
      end_latitude: 12.9765,
      end_longitude: 77.6060,
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.total_distance, 1880);
  assert.equal(body.data.safety_summary.avoided_blocked_roads, 1);
});

test('SOS endpoints record distress calls and enforce admin key when configured', async () => {
  const postRes = await fetch(`${baseUrl}/api/sos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_name: 'Asha Rao',
      phone_number: '+91-9876543210',
      latitude: 12.972,
      longitude: 77.595,
      message: 'Stranded on ground floor, water rising.',
    }),
  });
  assert.equal(postRes.status, 201);

  const unauthRes = await fetch(`${baseUrl}/api/sos`);
  assert.equal(unauthRes.status, 401);

  const authRes = await fetch(`${baseUrl}/api/sos`, {
    headers: { 'x-admin-key': 'test-admin-secret' },
  });
  assert.equal(authRes.status, 200);
  const authBody = await authRes.json();
  assert.equal(authBody.count, 1);

  const contactsRes = await fetch(`${baseUrl}/api/sos/contacts`);
  assert.equal(contactsRes.status, 200);
  const contactsBody = await contactsRes.json();
  assert.equal(contactsBody.count, 1);
});

test('404, malformed JSON, and disallowed CORS origins return clean JSON errors', async () => {
  const notFoundRes = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(notFoundRes.status, 404);

  const badJsonRes = await fetch(`${baseUrl}/api/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(badJsonRes.status, 400);
  const badJsonBody = await badJsonRes.json();
  assert.equal(badJsonBody.error.code, 'INVALID_JSON');

  const corsRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://evil.example.com' },
  });
  assert.equal(corsRes.status, 403);
});

test('Analytics summary, blocked network, report verification, and SOS status patch work', async () => {
  const sumRes = await fetch(`${baseUrl}/api/analytics/summary`);
  assert.equal(sumRes.status, 200);
  const sumBody = await sumRes.json();
  assert.equal(typeof sumBody.data.active_hazards, 'number');

  const netRes = await fetch(`${baseUrl}/api/routes/network`);
  assert.equal(netRes.status, 200);
  const netBody = await netRes.json();
  assert.equal(netBody.count, 1);

  const repRes = await fetch(`${baseUrl}/api/reports`);
  const repBody = await repRes.json();
  const reportId = repBody.data[0].id;

  const verifyRes = await fetch(`${baseUrl}/api/reports/${reportId}/verify`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': 'test-admin-secret' },
    body: JSON.stringify({ action: 'approve', note: 'Confirmed by field team' }),
  });
  assert.equal(verifyRes.status, 200);
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.data.status, 'verified');

  const sosListRes = await fetch(`${baseUrl}/api/sos`, {
    headers: { 'x-admin-key': 'test-admin-secret' },
  });
  const sosListBody = await sosListRes.json();
  const sosId = sosListBody.data[0].id;

  const patchSosRes = await fetch(`${baseUrl}/api/sos/${sosId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': 'test-admin-secret' },
    body: JSON.stringify({ status: 'responding', assigned_to: 'Rescue Team A' }),
  });
  assert.equal(patchSosRes.status, 200);
  const patchSosBody = await patchSosRes.json();
  assert.equal(patchSosBody.data.status, 'responding');
});
