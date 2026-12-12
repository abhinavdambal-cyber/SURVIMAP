import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

const DEFAULT_CENTER = [12.9755, 77.5995];
const DEFAULT_ZOOM = 14;

const SEVERITY_COLORS = {
  low: '#eab308',
  medium: '#f59e0b',
  high: '#f97316',
  critical: '#e5322d',
};

const HAZARD_RADII = {
  low: 150,
  medium: 300,
  high: 500,
  critical: 400,
};

const PICK_LABELS = {
  start: 'Click anywhere on the map to set Starting Location',
  end: 'Click anywhere on the map to set Destination',
  report: 'Click anywhere on the map to pin Hazard Location',
};

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function MapView({
  shelters = [],
  hazards = [],
  routeData = null,
  startPoint = null,
  endPoint = null,
  pickMode = null,
  onMapPick,
  onRouteToShelter,
  heightClass = 'h-96 sm:h-[30rem]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef({
    shelters: null,
    hazards: null,
    route: null,
    pins: null,
  });
  const fittedOnceRef = useRef(false);
  const onMapPickRef = useRef(onMapPick);
  const onRouteToShelterRef = useRef(onRouteToShelter);

  const [tileFailed, setTileFailed] = useState(false);
  const [showShelters, setShowShelters] = useState(true);
  const [showHazards, setShowHazards] = useState(true);

  onMapPickRef.current = onMapPick;
  onRouteToShelterRef.current = onRouteToShelter;

  function fitToActiveData() {
    const map = mapRef.current;
    if (!map) return;

    const points = [];
    for (const s of shelters) {
      if (Number.isFinite(s.latitude) && Number.isFinite(s.longitude)) {
        points.push([s.latitude, s.longitude]);
      }
    }
    for (const h of hazards) {
      if (
        h.status !== 'resolved' &&
        h.status !== 'false_report' &&
        Number.isFinite(h.latitude) &&
        Number.isFinite(h.longitude)
      ) {
        points.push([h.latitude, h.longitude]);
      }
    }
    for (const c of routeData?.coordinates || []) {
      points.push([c.latitude, c.longitude]);
    }

    if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points).pad(0.2));
    } else if (points.length === 1) {
      map.setView(points[0], 15);
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    }
  }

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      scrollWheelZoom: true,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    })
      .on('tileerror', () => setTileFailed(true))
      .on('tileload', () => setTileFailed(false))
      .addTo(map);

    L.control.scale({ imperial: false }).addTo(map);

    layersRef.current = {
      hazards: L.layerGroup().addTo(map),
      shelters: L.layerGroup().addTo(map),
      route: L.layerGroup().addTo(map),
      pins: L.layerGroup().addTo(map),
    };

    map.on('click', (e) => {
      if (onMapPickRef.current) {
        onMapPickRef.current({
          latitude: Number(e.latlng.lat.toFixed(6)),
          longitude: Number(e.latlng.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      fittedOnceRef.current = false;
    };
  }, []);

  // Auto-fit once when initial data arrives
  useEffect(() => {
    if (!fittedOnceRef.current && (shelters.length > 0 || hazards.length > 0)) {
      fittedOnceRef.current = true;
      fitToActiveData();
    }
  }, [shelters, hazards]);

  // Cursor feedback when picking coordinates
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor = pickMode ? 'crosshair' : '';
  }, [pickMode]);

  // Toggle visibility of shelter & hazard layers
  useEffect(() => {
    const map = mapRef.current;
    const { shelters: sLayer, hazards: hLayer } = layersRef.current;
    if (!map || !sLayer || !hLayer) return;

    if (showShelters) sLayer.addTo(map);
    else sLayer.remove();

    if (showHazards) hLayer.addTo(map);
    else hLayer.remove();
  }, [showShelters, showHazards]);

  // Render shelters
  useEffect(() => {
    const layer = layersRef.current.shelters;
    if (!layer) return;
    layer.clearLayers();

    for (const shelter of shelters) {
      const color =
        shelter.status === 'open'
          ? '#1fa463'
          : shelter.status === 'full'
            ? '#b45309'
            : '#64748b';

      const marker = L.circleMarker([shelter.latitude, shelter.longitude], {
        radius: 10,
        fillColor: color,
        color: '#ffffff',
        weight: 2.5,
        opacity: 1,
        fillOpacity: 0.95,
      });

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '195px';
      popupEl.style.color = '#0a1a2f';
      popupEl.innerHTML = `
        <div style="font-weight:800;font-size:13px;margin-bottom:3px;">${escapeHtml(shelter.name)}</div>
        <div style="font-size:12px;color:#475569;margin-bottom:6px;">${escapeHtml(shelter.address)}</div>
        <div style="font-size:12px;line-height:1.45;">
          <strong>Status:</strong> ${escapeHtml(shelter.status).toUpperCase()}<br/>
          <strong>Seats free:</strong> ${shelter.available_capacity} / ${shelter.capacity}
          ${shelter.contact_number ? `<br/><strong>Phone:</strong> ${escapeHtml(shelter.contact_number)}` : ''}
        </div>
      `;

      if (onRouteToShelterRef.current) {
        const routeBtn = document.createElement('button');
        routeBtn.type = 'button';
        routeBtn.textContent = 'Route to this Shelter';
        routeBtn.style.cssText =
          'margin-top:8px;width:100%;padding:6px 8px;border:none;border-radius:6px;background:#0a1a2f;color:#fff;font-weight:700;font-size:12px;cursor:pointer;';
        routeBtn.addEventListener('click', () => {
          onRouteToShelterRef.current?.(shelter);
          marker.closePopup();
        });
        popupEl.appendChild(routeBtn);
      }

      marker.bindPopup(popupEl).addTo(layer);
    }
  }, [shelters]);

  // Render hazards
  useEffect(() => {
    const layer = layersRef.current.hazards;
    if (!layer) return;
    layer.clearLayers();

    for (const hazard of hazards) {
      if (hazard.status === 'resolved' || hazard.status === 'false_report') continue;
      const color = SEVERITY_COLORS[hazard.severity] || '#f59e0b';
      const radius = HAZARD_RADII[hazard.severity] || 250;

      L.circle([hazard.latitude, hazard.longitude], {
        radius,
        color,
        fillColor: color,
        fillOpacity: hazard.severity === 'critical' ? 0.24 : 0.14,
        weight: 1.5,
      }).addTo(layer);

      L.circleMarker([hazard.latitude, hazard.longitude], {
        radius: 8,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        fillOpacity: 1,
      })
        .bindPopup(
          `<div style="min-width:185px;color:#0a1a2f;">
            <div style="font-weight:800;font-size:13px;color:#b91c1c;">${escapeHtml(hazard.title)}</div>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;margin:3px 0;">
              ${escapeHtml(hazard.hazard_type).replace(/_/g, ' ')} • ${escapeHtml(hazard.severity)}
            </div>
            <div style="font-size:12px;color:#334155;">${escapeHtml(hazard.description)}</div>
          </div>`
        )
        .addTo(layer);
    }
  }, [hazards]);

  // Render start & destination pins
  useEffect(() => {
    const layer = layersRef.current.pins;
    if (!layer) return;
    layer.clearLayers();

    if (startPoint) {
      L.circleMarker([startPoint.latitude, startPoint.longitude], {
        radius: 8,
        fillColor: '#1d4ed8',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip('Start', { direction: 'top' })
        .addTo(layer);
    }

    if (endPoint) {
      L.circleMarker([endPoint.latitude, endPoint.longitude], {
        radius: 8,
        fillColor: '#7c3aed',
        color: '#ffffff',
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip('Destination', { direction: 'top' })
        .addTo(layer);
    }
  }, [startPoint, endPoint]);

  // Render verified Dijkstra safe route polyline
  useEffect(() => {
    const layer = layersRef.current.route;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    if (!routeData || !Array.isArray(routeData.coordinates) || routeData.coordinates.length === 0) {
      return;
    }

    const latLngs = routeData.coordinates.map((c) => [c.latitude, c.longitude]);
    L.polyline(latLngs, { color: '#ffffff', weight: 10, opacity: 0.9 }).addTo(layer);
    const routeLine = L.polyline(latLngs, {
      color: '#1fa463',
      weight: 5,
      dashArray: '10 6',
      opacity: 1,
    }).addTo(layer);

    for (const node of routeData.nodes || []) {
      L.circleMarker([node.latitude, node.longitude], {
        radius: 5,
        fillColor: '#ffffff',
        color: '#1fa463',
        weight: 2.5,
        fillOpacity: 1,
      })
        .bindTooltip(node.name, { direction: 'top' })
        .addTo(layer);
    }

    if (latLngs.length >= 2) {
      map.fitBounds(routeLine.getBounds(), { padding: [44, 44] });
    } else if (latLngs.length === 1) {
      map.setView(latLngs[0], 15);
    }
  }, [routeData]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white text-navy shadow-md">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-200 px-4 py-3 text-sm font-semibold">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={showShelters}
            onChange={() => setShowShelters((v) => !v)}
          />
          Shelters ({shelters.length})
        </label>
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={showHazards}
            onChange={() => setShowHazards((v) => !v)}
          />
          Hazards ({hazards.filter((h) => h.status !== 'resolved' && h.status !== 'false_report').length})
        </label>
        <button
          type="button"
          onClick={fitToActiveData}
          className="ml-auto rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold hover:bg-slate-100"
        >
          Fit to map data
        </button>
      </div>

      {tileFailed && (
        <p role="alert" className="bg-warn/25 p-3 text-sm font-semibold">
          OpenStreetMap tiles could not load (check internet connection). Markers and routes still render.
        </p>
      )}

      <div className="relative">
        {pickMode && (
          <div className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-navy/95 px-4 py-1.5 text-xs font-bold text-warn shadow-lg">
            {PICK_LABELS[pickMode] || 'Click map to choose location'}
          </div>
        )}
        <div
          ref={containerRef}
          className={`relative isolate z-0 w-full bg-[#e9eef2] ${heightClass}`}
          aria-label="Live interactive OpenStreetMap with SURVIMAP shelters, hazards, and safe routes"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700">
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full bg-[#1fa463]" /> Open shelter
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full bg-[#b45309]" /> Full shelter
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full bg-[#e5322d]" /> Critical hazard zone
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-full bg-[#f59e0b]" /> Medium/High hazard
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-5 border-t-4 border-dashed border-[#1fa463]" /> Verified Dijkstra route
        </span>
      </div>
    </div>
  );
}
