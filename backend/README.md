# SURVIMAP Backend API

Backend REST API for **SURVIMAP**, a disaster management and flood-safe navigation platform built with **Node.js**, **Express.js**, **Supabase (PostgreSQL)**, and **Dijkstra's shortest-path algorithm**.

---

## 1. Architecture

```text
backend/
├── index.js                         # Express app setup, CORS, health check, server startup
├── package.json
├── .env.example                     # Environment variable template
├── .gitignore
├── README.md
├── migrations/
│   ├── 001_init.sql                 # Required PostgreSQL schema, constraints & indexes
│   └── 002_seed_sample_data.sql     # Optional sample road graph, shelters, hazards & contacts
├── src/
│   ├── config/
│   │   └── supabase.js              # Env validation & reusable Supabase client
│   ├── controllers/
│   │   ├── shelterController.js
│   │   ├── hazardController.js
│   │   ├── reportController.js
│   │   ├── routeController.js
│   │   └── sosController.js
│   ├── middleware/
│   │   ├── errorMiddleware.js       # Centralized safe JSON error handler
│   │   └── notFoundMiddleware.js    # 404 handler
│   ├── routes/
│   │   ├── shelterRoutes.js
│   │   ├── hazardRoutes.js
│   │   ├── reportRoutes.js
│   │   ├── routeRoutes.js
│   │   └── sosRoutes.js
│   ├── services/
│   │   └── routingService.js        # Dijkstra safe-route calculation engine
│   └── utils/
│       └── validation.js            # Shared input, coordinate, UUID & DB error helpers
└── tests/
    ├── api.test.js                  # HTTP endpoint & validation integration tests
    └── routing.test.js              # Dijkstra & env validation unit tests
```

---

## 2. Prerequisites & Installation

- **Node.js** (v18+ recommended; uses built-in `fetch` and `node:test`)
- **npm**
- A **Supabase** project

```bash
cd backend
npm install
```

---

## 3. Environment Variable Configuration

Copy `.env.example` to `.env` inside `backend/`:

```bash
cp .env.example .env
```

Edit `backend/.env`:

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000,http://localhost:5173
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>

# Optional: protect GET /api/sos with x-admin-key or Bearer token
# ADMIN_API_KEY=your-strong-admin-key
```

### Security Notes
- `SUPABASE_URL` must be a valid **HTTPS** Supabase project URL (`.supabase.co` or `.supabase.in`).
- `SUPABASE_SERVICE_ROLE_KEY` must NEVER be committed to Git or exposed in frontend code.
- The server validates environment variables at startup and exits with a clear error message if credentials are missing or invalid.

---

## 4. Supabase Database Setup & SQL Migration

1. Open your **Supabase Dashboard** → **SQL Editor**.
2. Copy the contents of [`migrations/001_init.sql`](migrations/001_init.sql) and run it to create:
   - `shelters`
   - `hazards`
   - `hazard_reports`
   - `road_nodes`
   - `road_edges`
   - `emergency_contacts`
   - `sos_requests`
3. *(Optional for testing/demo)* Run [`migrations/002_seed_sample_data.sql`](migrations/002_seed_sample_data.sql) to populate sample road nodes/edges, shelters, hazards, and emergency contacts.

---

## 5. Running the Server

```bash
# Production / standard start
npm start

# Development auto-reload (Node 18.11+)
npm run dev
```

Default base URL: `http://localhost:5000`

---

## 6. API Documentation

All responses return JSON with a consistent envelope:

- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": { "code": "...", "message": "..." } }`

### Health Check

#### `GET /api/health`
Checks whether the Express server is running and performs a non-secret Supabase connectivity check.

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "service": "SURVIMAP Backend API",
  "status": "ok",
  "timestamp": "2026-12-12T09:00:00.000Z",
  "database": {
    "connected": true,
    "schemaReady": true
  }
}
```

---

### Shelters

#### `GET /api/shelters`
Returns all shelters. Optional query parameter: `?status=open|full|closed|maintenance`.

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "count": 1,
  "data": [
    {
      "id": "8f14e45f-eaab-4c3b-9b81-1234567890ab",
      "name": "City Convention Relief Center",
      "address": "12 MG Road, Central Ward",
      "latitude": 12.9765,
      "longitude": 77.606,
      "capacity": 500,
      "available_capacity": 320,
      "status": "open",
      "contact_number": "+91-80-2222-1001",
      "created_at": "2026-12-12T09:00:00.000Z"
    }
  ]
}
```

#### `GET /api/shelters/:id`
Returns a single shelter by UUID.

#### `POST /api/shelters`
Creates a new shelter.

**Sample Request:**
```json
{
  "name": "City Convention Relief Center",
  "address": "12 MG Road, Central Ward",
  "latitude": 12.9765,
  "longitude": 77.606,
  "capacity": 500,
  "available_capacity": 320,
  "status": "open",
  "contact_number": "+91-80-2222-1001"
}
```

#### `PATCH /api/shelters/:id`
Updates shelter capacity, status, or details.

**Sample Request:**
```json
{
  "available_capacity": 120,
  "status": "open"
}
```

---

### Hazards

#### `GET /api/hazards`
Returns hazards. Optional query filters: `?status=active|verified|resolved|false_report`, `?severity=low|medium|high|critical`, `?hazard_type=flood|landslide|road_collapse|fallen_tree|power_line|fire|blocked_road|other`.

#### `GET /api/hazards/:id`
Returns individual hazard details by UUID.

#### `POST /api/hazards`
Creates a hazard record.

**Sample Request:**
```json
{
  "title": "Riverfront Underpass Flooding",
  "description": "Water level above 1.2 meters; vehicles cannot pass.",
  "latitude": 12.9753,
  "longitude": 77.5998,
  "severity": "critical",
  "hazard_type": "flood"
}
```

#### `PATCH /api/hazards/:id`
Updates hazard status or fields.

**Sample Request:**
```json
{
  "status": "resolved"
}
```

---

### Citizen Hazard Reports

#### `POST /api/reports`
Submits a citizen flood or disaster report to `hazard_reports`.

**Sample Request:**
```json
{
  "latitude": 12.974,
  "longitude": 77.596,
  "hazard_type": "flood",
  "severity": "high",
  "description": "Knee-deep water near central bus stand.",
  "reporter_name": "Ravi Kumar",
  "reporter_phone": "+91-9876543210"
}
```

**Sample Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Hazard report submitted successfully.",
  "data": {
    "id": "a1b2c3d4-1111-4222-8333-1234567890ab",
    "title": "flood report",
    "description": "Knee-deep water near central bus stand.",
    "latitude": 12.974,
    "longitude": 77.596,
    "hazard_type": "flood",
    "severity": "high",
    "reporter_name": "Ravi Kumar",
    "reporter_phone": "+91-9876543210",
    "status": "pending",
    "hazard_id": null,
    "created_at": "2026-12-12T09:05:00.000Z"
  }
}
```

#### `GET /api/reports`
Retrieves submitted reports. Optional query filters: `?status=pending|verified|resolved|rejected`, `?hazard_type=...`.

---

### Safe Routes (Dijkstra)

#### `POST /api/routes/safe`
Computes the safest navigable route using Dijkstra's shortest-path algorithm over `road_nodes` and `road_edges`, avoiding blocked roads (`is_blocked = true`), excluding roads within critical hazard zones, and weighting edge costs by `risk_level` and nearby hazard severity.

If no safe graph route exists, returns `422 Unprocessable Entity` (`NO_SAFE_ROUTE` / `ROAD_NETWORK_UNAVAILABLE` / `OUT_OF_COVERAGE`) and **never** falls back to a straight line.

**Sample Request:**
```json
{
  "start_latitude": 12.9716,
  "start_longitude": 77.5946,
  "end_latitude": 12.9765,
  "end_longitude": 77.6060
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "nodes": [
      { "id": "11111111-1111-4111-8111-111111111101", "name": "Central Junction", "latitude": 12.9716, "longitude": 77.5946 },
      { "id": "11111111-1111-4111-8111-111111111103", "name": "Highland Bypass North", "latitude": 12.9785, "longitude": 77.5935 },
      { "id": "11111111-1111-4111-8111-111111111104", "name": "Highland Bypass East", "latitude": 12.9795, "longitude": 77.6015 },
      { "id": "11111111-1111-4111-8111-111111111105", "name": "District Relief Hub", "latitude": 12.9765, "longitude": 77.606 }
    ],
    "coordinates": [
      { "latitude": 12.9716, "longitude": 77.5946 },
      { "latitude": 12.9785, "longitude": 77.5935 },
      { "latitude": 12.9795, "longitude": 77.6015 },
      { "latitude": 12.9765, "longitude": 77.606 }
    ],
    "segments": [
      {
        "edge_id": "22222222-2222-4222-8222-222222222203",
        "from_node": "11111111-1111-4111-8111-111111111101",
        "to_node": "11111111-1111-4111-8111-111111111103",
        "distance_meters": 780,
        "risk_level": 1,
        "effective_weight": 975,
        "nearby_hazards": []
      }
    ],
    "total_distance": 2245,
    "total_distance_unit": "meters",
    "total_distance_km": 2.245,
    "snap_distances_meters": {
      "start": 0,
      "end": 0
    },
    "safety_summary": {
      "verified_safe": true,
      "avoided_blocked_roads": 1,
      "avoided_critical_hazard_roads": 2,
      "active_hazards_evaluated": 1,
      "max_segment_risk_level": 2,
      "warnings": []
    }
  }
}
```

---

### SOS & Emergency Contacts

#### `POST /api/sos`
Records an emergency SOS distress request.

**Sample Request:**
```json
{
  "user_name": "Asha Rao",
  "phone_number": "+91-9876543210",
  "latitude": 12.972,
  "longitude": 77.595,
  "message": "Stranded on ground floor, water level rising rapidly."
}
```

**Sample Response (`201 Created`):**
```json
{
  "success": true,
  "message": "SOS request received and recorded. Emergency responders have been alerted.",
  "data": {
    "id": "d4e5f6a7-1111-4222-8333-1234567890ab",
    "user_name": "Asha Rao",
    "phone_number": "+91-9876543210",
    "latitude": 12.972,
    "longitude": 77.595,
    "message": "Stranded on ground floor, water level rising rapidly.",
    "status": "pending",
    "created_at": "2026-12-12T09:10:00.000Z"
  }
}
```

#### `GET /api/sos`
Retrieves SOS requests for administrative dispatch. If `ADMIN_API_KEY` is configured in `.env`, pass header `x-admin-key: <ADMIN_API_KEY>` (or `Authorization: Bearer <ADMIN_API_KEY>`).

#### `GET /api/sos/contacts`
Retrieves emergency helpline contacts from `emergency_contacts`. Optional filter: `?department=...`.

---

## 7. Frontend `fetch()` Example

```javascript
const response = await fetch('http://localhost:5000/api/routes/safe', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    start_latitude: 12.9716,
    start_longitude: 77.5946,
    end_latitude: 12.9765,
    end_longitude: 77.6060,
  }),
});

const payload = await response.json();
if (!response.ok) {
  throw new Error(payload.error?.message || 'Failed to compute safe route');
}
console.log(payload.data.coordinates, payload.data.total_distance_km);
```

---

## 8. Testing

Run the automated test suite:

```bash
cd backend
npm test
```

Verify live endpoints after setting up `.env` and running `001_init.sql` in Supabase:

```bash
curl http://localhost:5000/api/health
curl http://localhost:5000/api/shelters
```
