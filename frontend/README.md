# SURVIMAP Frontend

React + Vite + Leaflet web interface for **SURVIMAP**.

## Features
- **Interactive Leaflet Map:** Displays shelters, active/verified hazard radius zones, and Dijkstra safe routes.
- **Safe Route Finder:** Pick start/destination coordinates on the map (or select a shelter) and compute a verified safe path via `POST /api/routes/safe`.
- **Hazard & Flood Reporting:** Submit citizen reports (`POST /api/reports`) and browse recent reports (`GET /api/reports`).
- **SOS & Admin Dashboard:** Send emergency SOS alerts (`POST /api/sos`), view emergency contacts (`GET /api/sos/contacts`), and manage shelters and hazards.

## Setup & Run

1. Make sure the backend is running (`cd backend && npm start` on `http://localhost:5000`).
2. Install frontend packages and start the dev server:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.
