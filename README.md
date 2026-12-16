# SURVIMAP 2.0 — Disaster Management & Flood-Safe Navigation Platform

**SURVIMAP** is a full-stack disaster management and flood-safe navigation platform built with **React 19**, **Vite**, **Tailwind CSS v4**, **Leaflet.js**, **Node.js / Express.js**, and **Supabase (PostgreSQL)**.

---

## Key Features

- **Live Disaster Monitoring Dashboard:** Real-time counts for active hazards, open shelters, free beds, active SOS requests, reported incidents, and hazard category breakdowns (`Flood`, `Fire`, `Landslide`, `Roadblock`, `Other`).
- **Interactive Disaster Map (`Leaflet` + OpenStreetMap / OpenTopoMap):**
  - Distinct shelter pins, hazard-type-colored warning pins, blocked road dashed polylines, and Start (`A`) / Destination (`B`) pins.
  - Layer toggles (`Shelters`, `Hazards`, `Blocked Roads`), hazard category filter, Street/Terrain view switcher, and auto-fit.
- **Smart Risk-Aware Safe Navigation (Binary Min-Heap Dijkstra):**
  - Avoids blocked roads (`is_blocked = true`) and roads within 400 m of critical hazards.
  - Weights traversal cost by `risk_level` and nearby hazard proximity.
  - Returns **Risk Classification** (`Low Risk` / `Moderate Risk` / `High Risk`), **Estimated Travel Time**, **Alternative Routes**, **Excluded-Road Explanations**, and a **Safety Disclaimer**.
- **Verified Community Hazard Reporting:** Auto-locates via GPS/IP, supports optional photo attachment (validated PNG/JPEG/WebP <= 1 MB), and provides Admin **Approve & Publish / Reject / Mark Resolved** verification.
- **Emergency SOS & Personal Safety Desk:** Auto-locating SOS submission (`Pending / Assigned / Responding / Resolved`), local SOS history, offline queuing with auto-sync, 1-tap `tel:112` / `sms:` fallback, **Add More People**, and **I Am Safe** check-in.
- **Offline PWA Support & Live Weather:** Service Worker (`sw.js`) caches app shell and viewed map tiles; Open-Meteo integration shows live temperature, rainfall, humidity, wind speed, and weather alerts.
- **Analytics Dashboard:** Live charts for hazard distribution, active vs. resolved incidents, and shelter occupancy percentages.

---

## System Architecture

```mermaid
flowchart LR
  User["Browser / Mobile PWA (React + Vite + Leaflet)"] -->|REST JSON + CORS| API["Express.js API (Vercel Serverless)"]
  User -->|Live Weather| Weather["Open-Meteo Weather API"]
  User -->|Map Tiles & Geocoding| OSM["OpenStreetMap / Nominatim"]
  API -->|"@supabase/supabase-js (Service Role)"| DB["Supabase PostgreSQL (7+ Tables)"]
  API -->|Binary Min-Heap Dijkstra| Router["routingService.js"]
```

---

## Folder Structure

```text
SURVIMAP2.O/
├── backend/
│   ├── index.js                         # Express app, security headers, CORS, rate limit
│   ├── vercel.json                      # Vercel Serverless @vercel/node routing
│   ├── migrations/
│   │   ├── 001_init.sql                 # Core 7 tables & indexes
│   │   ├── 002_seed_sample_data.sql     # Sample road graph & shelters
│   │   ├── 003_phase4_reports_verification.sql
│   │   └── 004_phase6_sos_and_shelters.sql
│   ├── src/
│   │   ├── config/supabase.js
│   │   ├── controllers/                 # shelter, hazard, report, route, sos, analytics
│   │   ├── middleware/                  # error, notFound, rateLimit, requestLogger
│   │   ├── routes/
│   │   ├── services/routingService.js   # Binary Min-Heap Dijkstra engine
│   │   └── utils/validation.js
│   └── tests/                           # node:test unit & API integration tests
└── frontend/
    ├── index.html
    ├── vercel.json                      # SPA rewrite rules
    ├── vite.config.js                   # Tailwind v4 + sw.js PWA generator
    └── src/
        ├── components/                  # Navbar, Hero, Monitor, MapView, ShelterConsole, Contacts, Info, Footer
        ├── pages/                       # Home, Dashboard, Guidance, ServiceDesk
        ├── services/api.js
        └── utils/geolocation.js
```

---

## Database Schema

- `shelters` (`id`, `name`, `address`, `latitude`, `longitude`, `capacity`, `available_capacity`, `status`, `contact_number`, `facilities`, `created_at`)
- `hazards` (`id`, `title`, `description`, `latitude`, `longitude`, `severity`, `hazard_type`, `status`, `created_at`)
- `hazard_reports` (`id`, `title`, `description`, `latitude`, `longitude`, `hazard_type`, `severity`, `reporter_name`, `reporter_phone`, `status`, `hazard_id`, `image_url`, `review_note`, `created_at`)
- `report_verifications` (`id`, `report_id`, `action`, `note`, `created_at`)
- `road_nodes` (`id`, `name`, `latitude`, `longitude`, `created_at`)
- `road_edges` (`id`, `source_node`, `destination_node`, `distance`, `is_blocked`, `risk_level`, `created_at`)
- `emergency_contacts` (`id`, `name`, `phone_number`, `department`, `location`, `created_at`)
- `sos_requests` (`id`, `user_name`, `phone_number`, `latitude`, `longitude`, `message`, `status`, `assigned_to`, `created_at`)

---

## Local Development

1. **Backend:**
   ```bash
   cd backend
   npm install
   cp .env.example .env   # Fill SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_API_KEY, FRONTEND_URL
   npm test               # Run automated unit & API tests
   npm start              # Runs on http://localhost:5000
   ```
2. **Frontend:**
   ```bash
   cd frontend
   npm install
   cp .env.example .env   # Set VITE_API_BASE_URL=http://localhost:5000
   npm run build          # Verify production build + sw.js
   npm run dev            # Runs on http://localhost:5173
   ```

---

## Key API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server & Supabase connectivity check |
| `GET` | `/api/analytics/summary` | Live dashboard KPIs & category counts |
| `GET/POST/PATCH` | `/api/shelters` | Shelter discovery, creation, capacity & facilities |
| `GET/POST/PATCH` | `/api/hazards` | Hazard listing, submission, status updates |
| `GET/POST` | `/api/reports` | Citizen hazard reporting (with optional image) |
| `PATCH` | `/api/reports/:id/verify` | Admin approve / reject / resolve report (`x-admin-key`) |
| `GET` | `/api/routes/network` | Blocked road segments for map overlay |
| `POST` | `/api/routes/safe` | Dijkstra safe route, alternatives, travel time & risk |
| `POST/GET/PATCH` | `/api/sos` | SOS submission, admin list & status updates (`x-admin-key`) |
| `GET` | `/api/sos/contacts` | Emergency helpline contacts |
