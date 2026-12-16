import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

const DEFAULT_CENTER = [12.9755, 77.5995];
const DEFAULT_ZOOM = 14;

const TYPE_COLORS = {
  flood: '#0284c7',
  fire: '#ef4444',
  landslide: '#b45309',
  blocked_road: '#dc2626',
  road_collapse: '#dc2626',
  power_line: '#7c3aed',
  fallen_tree: '#d97706',
  other: '#f59e0b',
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

function createTeardropPin(fillColor, innerSvg, size = 34) {
  const height = Math.round(size * 1.3);
  return L.divIcon({
    className: '',
    iconSize: [size, height],
    iconAnchor: [size / 2, height],
    popupAnchor: [0, -height + 4],
    tooltipAnchor: [0, -height + 4],
    html: `<svg width="${size}" height="${height}" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.45));display:block;">
      <path d="M16 1C7.7 1 1 7.7 1 16c0 10.7 15 25 15 25s15-14.3 15-25C31 7.7 24.3 1 16 1z" fill="${fillColor}" stroke="#ffffff" stroke-width="2.2"/>
      ${innerSvg}
    </svg>`,
  });
}

function createHazardPin(fillColor) {
  return L.divIcon({
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 30],
    popupAnchor: [0, -28],
    tooltipAnchor: [0, -28],
    html: `<svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.45));display:block;">
      <path d="M16 2 L30 28 H2 Z" fill="${fillColor}" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="14.6" y="11" width="2.8" height="8" rx="1.2" fill="#ffffff"/>
      <circle cx="16" cy="23" r="1.6" fill="#ffffff"/>
    </svg>`,
  });
}

export default function MapView({
  shelters = [],
  hazards = [],
  blockedRoads = [],
  routeData = null,
  startPoint = null,
  endPoint = null,
  reportPoint = null,
  focusPoint = null,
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
    blocked: null,
    route: null,
    pins: null,
  });
  const fittedOnceRef = useRef(false);
  const onMapPickRef = useRef(onMapPick);
  const onRouteToShelterRef = useRef(onRouteToShelter);

  const [tileFailed, setTileFailed] = useState(false);
  const [showShelters, setShowShelters] = useState(true);
  const [showHazards, setShowHazards] = useState(true);
  const [showBlocked, setShowBlocked] = useState(true);
  const [hazardFilter, setHazardFilter] = useState('all');
  const [mapStyle, setMapStyle] = useState('street');
  const tileLayerRef = useRef(null);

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

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    })
      .on('tileerror', () => setTileFailed(true))
      .on('tileload', () => setTileFailed(false))
      .addTo(map);
    tileLayerRef.current = tileLayer;

    L.control.scale({ imperial: false }).addTo(map);

    layersRef.current = {
      blocked: L.layerGroup().addTo(map),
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

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    mapRef.current = map;

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      fittedOnceRef.current = false;
    };
  }, []);

  // Switch between Street (OSM) and Terrain (OpenTopoMap) tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    const url =
      mapStyle === 'terrain'
        ? 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mapStyle === 'terrain'
        ? '&copy; OpenStreetMap contributors, &copy; OpenTopoMap'
        : '&copy; OpenStreetMap contributors';

    tileLayerRef.current = L.tileLayer(url, {
      maxZoom: mapStyle === 'terrain' ? 17 : 19,
      attribution,
    })
      .on('tileerror', () => setTileFailed(true))
      .on('tileload', () => setTileFailed(false))
      .addTo(map);
  }, [mapStyle]);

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

  // Toggle visibility of shelter, hazard, and blocked road layers
  useEffect(() => {
    const map = mapRef.current;
    const { shelters: sLayer, hazards: hLayer, blocked: bLayer } = layersRef.current;
    if (!map || !sLayer || !hLayer || !bLayer) return;

    if (showShelters) sLayer.addTo(map);
    else sLayer.remove();

    if (showHazards) hLayer.addTo(map);
    else hLayer.remove();

    if (showBlocked) bLayer.addTo(map);
    else bLayer.remove();
  }, [showShelters, showHazards, showBlocked]);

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

      const shelterPin = createTeardropPin(
        color,
        '<path d="M16 9l-6.5 5.5H12v6h8v-6h2.5L16 9z" fill="#ffffff"/>',
        32
      );

      const marker = L.marker([shelter.latitude, shelter.longitude], {
        icon: shelterPin,
        title: shelter.name,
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

  // Render blocked roads
  useEffect(() => {
    const layer = layersRef.current.blocked;
    if (!layer) return;
    layer.clearLayers();

    for (const seg of blockedRoads) {
      L.polyline(
        [
          [seg.from.latitude, seg.from.longitude],
          [seg.to.latitude, seg.to.longitude],
        ],
        {
          color: '#dc2626',
          weight: 6,
          dashArray: '8 8',
          opacity: 0.9,
        }
      )
        .bindPopup(
          `<div style="color:#0a1a2f;font-size:12px;">
            <strong style="color:#b91c1c;">Blocked Road</strong><br/>
            ${escapeHtml(seg.from_name)} &harr; ${escapeHtml(seg.to_name)}<br/>
            Distance: ${seg.distance_meters} m • Risk: ${seg.risk_level}/10
          </div>`
        )
        .addTo(layer);
    }
  }, [blockedRoads]);

  // Render hazards
  useEffect(() => {
    const layer = layersRef.current.hazards;
    if (!layer) return;
    layer.clearLayers();

    for (const hazard of hazards) {
      if (hazard.status === 'resolved' || hazard.status === 'false_report') continue;
      if (hazardFilter !== 'all') {
        if (hazardFilter === 'roadblock') {
          if (hazard.hazard_type !== 'blocked_road' && hazard.hazard_type !== 'road_collapse') {
            continue;
          }
        } else if (hazard.hazard_type !== hazardFilter) {
          continue;
        }
      }
      const color = TYPE_COLORS[hazard.hazard_type] || TYPE_COLORS.other;
      const radius = HAZARD_RADII[hazard.severity] || 250;

      L.circle([hazard.latitude, hazard.longitude], {
        radius,
        color,
        fillColor: color,
        fillOpacity: hazard.severity === 'critical' ? 0.24 : 0.14,
        weight: 1.5,
      }).addTo(layer);

      L.marker([hazard.latitude, hazard.longitude], {
        icon: createHazardPin(color),
        title: hazard.title,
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
  }, [hazards, hazardFilter]);

  // Render start, destination, and report pins
  useEffect(() => {
    const layer = layersRef.current.pins;
    if (!layer) return;
    layer.clearLayers();

    if (startPoint) {
      L.marker([startPoint.latitude, startPoint.longitude], {
        zIndexOffset: 1000,
        icon: createTeardropPin(
          '#1d4ed8',
          '<text x="16" y="20" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="900" fill="#ffffff">A</text>',
          32
        ),
      })
        .bindTooltip('Start (A)', { direction: 'top' })
        .addTo(layer);
    }

    if (endPoint) {
      L.marker([endPoint.latitude, endPoint.longitude], {
        zIndexOffset: 1000,
        icon: createTeardropPin(
          '#7c3aed',
          '<text x="16" y="20" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="12" font-weight="900" fill="#ffffff">B</text>',
          32
        ),
      })
        .bindTooltip('Destination (B)', { direction: 'top' })
        .addTo(layer);
    }

    if (reportPoint) {
      L.marker([reportPoint.latitude, reportPoint.longitude], {
        zIndexOffset: 1000,
        icon: createTeardropPin(
          '#e5322d',
          '<path d="M16 10v10M11 15h10" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>',
          34
        ),
      })
        .bindTooltip('Pinned Report Location', { direction: 'top' })
        .addTo(layer);
    }
  }, [startPoint, endPoint, reportPoint]);

  // Pan map smoothly when user updates location via GPS or Search
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusPoint) return;
    if (Number.isFinite(focusPoint.latitude) && Number.isFinite(focusPoint.longitude)) {
      map.setView([focusPoint.latitude, focusPoint.longitude], Math.max(map.getZoom(), 15), {
        animate: true,
      });
    }
  }, [focusPoint]);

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

    // Connect Start (A) and Destination (B) pins cleanly to the road-graph endpoints
    if (startPoint && latLngs.length > 0) {
      L.polyline([[startPoint.latitude, startPoint.longitude], latLngs[0]], {
        color: '#1d4ed8',
        weight: 3,
        dashArray: '4 6',
        opacity: 0.75,
      }).addTo(layer);
    }
    if (endPoint && latLngs.length > 0) {
      L.polyline([latLngs[latLngs.length - 1], [endPoint.latitude, endPoint.longitude]], {
        color: '#7c3aed',
        weight: 3,
        dashArray: '4 6',
        opacity: 0.75,
      }).addTo(layer);
    }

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
        <label className="flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={showBlocked}
            onChange={() => setShowBlocked((v) => !v)}
          />
          Blocked Roads ({blockedRoads.length})
        </label>
        <select
          aria-label="Filter hazards by type"
          value={hazardFilter}
          onChange={(e) => setHazardFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-navy"
        >
          <option value="all">All Hazards</option>
          <option value="flood">Flood</option>
          <option value="fire">Fire</option>
          <option value="landslide">Landslide</option>
          <option value="roadblock">Roadblock</option>
        </select>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMapStyle((s) => (s === 'street' ? 'terrain' : 'street'))}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold hover:bg-slate-100"
          >
            {mapStyle === 'street' ? 'Terrain view' : 'Street view'}
          </button>
          <button
            type="button"
            onClick={fitToActiveData}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold hover:bg-slate-100"
          >
            Fit to map data
          </button>
        </div>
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
          <span className="inline-block size-3 rounded-t-full rounded-bl-full rotate-[-45deg] bg-[#1fa463]" /> Shelter Pin
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-0 border-x-[6px] border-b-[11px] border-x-transparent border-b-[#e5322d]" /> Hazard Warning
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-t-full rounded-bl-full rotate-[-45deg] bg-[#1d4ed8]" /> Start (A)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3 rounded-t-full rounded-bl-full rotate-[-45deg] bg-[#7c3aed]" /> Destination (B)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-5 border-t-4 border-dashed border-[#1fa463]" /> Verified Dijkstra route
        </span>
      </div>
    </div>
  );
}
