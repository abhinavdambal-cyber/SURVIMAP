import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MapPin, Navigation, RefreshCw, ShieldCheck, AlertTriangle, LocateFixed, Search } from 'lucide-react';
import MapView from '../components/MapView';
import ShelterConsole from '../components/ShelterConsole';
import { api } from '../services/api';
import {
  getBrowserLocation,
  getApproximateIpLocation,
  reverseGeocode,
  searchPlaceCoordinates,
} from '../utils/geolocation';

const TABS = ['Map and route', 'Report hazard', 'Admin verify', 'Shelter console', 'Analytics'];
const TAB_KEYS = {
  route: TABS[0],
  report: TABS[1],
  verify: TABS[2],
  shelters: TABS[3],
  analytics: TABS[4],
};
const HAZARD_TYPES = [
  'flood',
  'landslide',
  'road_collapse',
  'fallen_tree',
  'power_line',
  'fire',
  'blocked_road',
  'other',
];
const SEVERITIES = ['low', 'medium', 'high', 'critical'];

const box = 'rounded-xl bg-white p-4 text-navy shadow-sm';
const field = 'mt-1 mb-3 block w-full rounded-lg border border-slate-300 p-2 text-sm text-navy';

export default function Dashboard() {
  const [searchParams] = useSearchParams();
  const initialTab = TAB_KEYS[searchParams.get('tab')] || TABS[0];
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    const requested = TAB_KEYS[searchParams.get('tab')];
    if (requested) setTab(requested);
  }, [searchParams]);
  const [backendLive, setBackendLive] = useState(false);
  const [shelters, setShelters] = useState([]);
  const [hazards, setHazards] = useState([]);
  const [blockedRoads, setBlockedRoads] = useState([]);
  const [summary, setSummary] = useState(null);
  const [reports, setReports] = useState([]);
  const [sosRequests, setSosRequests] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [adminKey, setAdminKey] = useState('');

  // Safe route state
  const [startCoords, setStartCoords] = useState({ latitude: '12.9716', longitude: '77.5946' });
  const [endCoords, setEndCoords] = useState({ latitude: '12.9765', longitude: '77.6060' });
  const [pickMode, setPickMode] = useState(null);
  const [focusPoint, setFocusPoint] = useState(null);
  const [startPlaceQuery, setStartPlaceQuery] = useState('');
  const [endPlaceQuery, setEndPlaceQuery] = useState('');
  const [reportPlaceQuery, setReportPlaceQuery] = useState('');
  const [routeData, setRouteData] = useState(null);
  const [selectedAltIndex, setSelectedAltIndex] = useState(-1);
  const [routeError, setRouteError] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);

  // Citizen report form state
  const [reportForm, setReportForm] = useState({
    latitude: '12.9740',
    longitude: '77.5960',
    hazard_type: 'flood',
    severity: 'high',
    description: '',
    reporter_name: '',
    reporter_phone: '',
    image_url: '',
  });
  const [reportStatus, setReportStatus] = useState({ type: '', text: '' });
  const [detectedAddress, setDetectedAddress] = useState('');
  const [autoLocating, setAutoLocating] = useState(false);

  // Admin add official hazard state
  const [officialHazard, setOfficialHazard] = useState({
    title: '',
    description: '',
    latitude: '12.9753',
    longitude: '77.5998',
    hazard_type: 'flood',
    severity: 'critical',
  });
  const [adminStatus, setAdminStatus] = useState({ type: '', text: '' });

  const loadAll = useCallback(async () => {
    const [hRes, sRes, hzRes, rRes, cRes, sosRes, netRes, sumRes] = await Promise.allSettled([
      api.checkHealth(),
      api.getShelters(),
      api.getHazards(),
      api.getReports(),
      api.getEmergencyContacts(),
      api.getSosRequests(adminKey),
      api.getBlockedRoads(),
      api.getAnalyticsSummary(),
    ]);

    setBackendLive(
      hRes.status === 'fulfilled' && Boolean(hRes.value?.database?.connected)
    );

    if (sRes.status === 'fulfilled') {
      const list = sRes.value.data || [];
      setShelters(list);
      try { localStorage.setItem('sm-cached-shelters', JSON.stringify(list)); } catch {}
    } else {
      try {
        const cached = JSON.parse(localStorage.getItem('sm-cached-shelters') || '[]');
        if (cached.length) setShelters(cached);
      } catch {}
    }
    if (hzRes.status === 'fulfilled') {
      const list = hzRes.value.data || [];
      setHazards(list);
      try { localStorage.setItem('sm-cached-hazards', JSON.stringify(list)); } catch {}
    } else {
      try {
        const cached = JSON.parse(localStorage.getItem('sm-cached-hazards') || '[]');
        if (cached.length) setHazards(cached);
      } catch {}
    }
    if (rRes.status === 'fulfilled') setReports(rRes.value.data || []);
    if (cRes.status === 'fulfilled') setContacts(cRes.value.data || []);
    if (sosRes.status === 'fulfilled') setSosRequests(sosRes.value.data || []);
    else setSosRequests([]);
    if (netRes.status === 'fulfilled') setBlockedRoads(netRes.value.data || []);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value.data || null);
  }, [adminKey]);

  useEffect(() => {
    loadAll();

    // Auto-sync queued offline hazard reports when connectivity returns
    const syncOfflineReports = async () => {
      let pending = [];
      try {
        pending = JSON.parse(localStorage.getItem('sm-pending-reports') || '[]');
      } catch {
        pending = [];
      }
      if (!pending.length) return;
      const remaining = [];
      for (const item of pending) {
        try {
          await api.createReport(item);
        } catch {
          remaining.push(item);
        }
      }
      try {
        localStorage.setItem('sm-pending-reports', JSON.stringify(remaining));
      } catch {}
      if (remaining.length < pending.length) {
        setReportStatus({
          type: 'success',
          text: 'Connection restored — queued offline hazard report(s) synced!',
        });
        loadAll();
      }
    };

    const pollId = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        loadAll();
      }
    }, 15000);

    window.addEventListener('online', syncOfflineReports);
    if (navigator.onLine) syncOfflineReports();
    return () => {
      clearInterval(pollId);
      window.removeEventListener('online', syncOfflineReports);
    };
  }, [loadAll]);

  // Automatically detect hazard location when user opens the "Report hazard" tab
  useEffect(() => {
    if (tab !== TABS[1]) return;
    let cancelled = false;

    async function autoDetectReportLocation() {
      setAutoLocating(true);
      setDetectedAddress('Detecting your location automatically...');
      try {
        const gps = await getBrowserLocation();
        if (cancelled) return;
        setReportForm((prev) => ({ ...prev, latitude: gps.latitude, longitude: gps.longitude }));
        setFocusPoint({ latitude: Number(gps.latitude), longitude: Number(gps.longitude) });
        const address = await reverseGeocode(gps.latitude, gps.longitude).catch(() => '');
        if (!cancelled) {
          setDetectedAddress(
            address ? `Auto-detected (GPS): ${address}` : `Auto-detected (GPS): ${gps.latitude}, ${gps.longitude}`
          );
        }
      } catch {
        try {
          const approx = await getApproximateIpLocation();
          if (cancelled) return;
          setReportForm((prev) => ({
            ...prev,
            latitude: approx.latitude,
            longitude: approx.longitude,
          }));
          setFocusPoint({ latitude: Number(approx.latitude), longitude: Number(approx.longitude) });
          const address = await reverseGeocode(approx.latitude, approx.longitude).catch(() => '');
          if (!cancelled) {
            setDetectedAddress(
              `Auto-detected (approx. network): ${address || approx.city || `${approx.latitude}, ${approx.longitude}`} — click map to fine-tune`
            );
          }
        } catch {
          if (!cancelled) {
            setDetectedAddress('Could not auto-detect location. Use "Pick on map" or "Find" below.');
          }
        }
      } finally {
        if (!cancelled) setAutoLocating(false);
      }
    }

    autoDetectReportLocation();
    return () => {
      cancelled = true;
    };
  }, [tab]);

  function handleMapPick({ latitude, longitude }) {
    if (!pickMode) return;
    const lat = String(latitude);
    const lng = String(longitude);
    if (pickMode === 'start') {
      setStartCoords({ latitude: lat, longitude: lng });
      setRouteData(null);
      setRouteError('');
    } else if (pickMode === 'end') {
      setEndCoords({ latitude: lat, longitude: lng });
      setRouteData(null);
      setRouteError('');
    } else if (pickMode === 'report') {
      setReportForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
      reverseGeocode(lat, lng)
        .then((addr) => setDetectedAddress(addr ? `Pinned: ${addr}` : `Pinned: ${lat}, ${lng}`))
        .catch(() => setDetectedAddress(`Pinned: ${lat}, ${lng}`));
    }
    setFocusPoint({ latitude, longitude });
    setPickMode(null);
  }

  async function handleGpsFor(target) {
    setRouteError('');
    setReportStatus({ type: '', text: '' });
    try {
      const { latitude, longitude } = await getBrowserLocation();
      if (target === 'start') {
        setStartCoords({ latitude, longitude });
        setRouteData(null);
      }
      if (target === 'end') {
        setEndCoords({ latitude, longitude });
        setRouteData(null);
      }
      if (target === 'report') setReportForm((prev) => ({ ...prev, latitude, longitude }));
      setFocusPoint({ latitude: Number(latitude), longitude: Number(longitude) });
    } catch (err) {
      if (target === 'report') {
        setReportStatus({ type: 'error', text: err.message });
      } else {
        setRouteError(err.message);
      }
    }
  }

  async function handleSearchLocation(target) {
    const query =
      target === 'start' ? startPlaceQuery : target === 'end' ? endPlaceQuery : reportPlaceQuery;
    if (!query.trim()) return;
    setRouteError('');
    setReportStatus({ type: '', text: '' });
    try {
      const found = await searchPlaceCoordinates(query);
      if (target === 'start') {
        setStartCoords({ latitude: found.latitude, longitude: found.longitude });
        setRouteData(null);
      }
      if (target === 'end') {
        setEndCoords({ latitude: found.latitude, longitude: found.longitude });
        setRouteData(null);
      }
      if (target === 'report') {
        setReportForm((prev) => ({ ...prev, latitude: found.latitude, longitude: found.longitude }));
        setDetectedAddress(`Found: ${found.displayName}`);
      }
      setFocusPoint({ latitude: Number(found.latitude), longitude: Number(found.longitude) });
    } catch (err) {
      if (target === 'report') {
        setReportStatus({ type: 'error', text: err.message });
      } else {
        setRouteError(err.message);
      }
    }
  }

  function handleRouteToShelter(shelter) {
    setEndCoords({ latitude: String(shelter.latitude), longitude: String(shelter.longitude) });
    setFocusPoint({ latitude: shelter.latitude, longitude: shelter.longitude });
    setRouteData(null);
    setRouteError('');
    setPickMode(null);
    setTab(TABS[0]);
  }

  async function handleCalculateRoute(e) {
    e.preventDefault();
    setRouteError('');
    setRouteLoading(true);
    setSelectedAltIndex(-1);
    const sLat = Number(startCoords.latitude);
    const sLng = Number(startCoords.longitude);
    const eLat = Number(endCoords.latitude);
    const eLng = Number(endCoords.longitude);

    try {
      const res = await api.calculateSafeRoute({
        start_latitude: sLat,
        start_longitude: sLng,
        end_latitude: eLat,
        end_longitude: eLng,
      });
      setRouteData(res.data);
    } catch (err) {
      const isNetworkIssue =
        !navigator.onLine || (err.message && err.message.includes('Cannot reach SURVIMAP backend'));
      if (
        isNetworkIssue &&
        Number.isFinite(sLat) &&
        Number.isFinite(sLng) &&
        Number.isFinite(eLat) &&
        Number.isFinite(eLng)
      ) {
        const toRad = (d) => (d * Math.PI) / 180;
        const dLat = toRad(eLat - sLat);
        const dLng = toRad(eLng - sLng);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(sLat)) * Math.cos(toRad(eLat)) * Math.sin(dLng / 2) ** 2;
        const meters = Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));

        setRouteData({
          nodes: [
            { id: 'offline-start', name: 'Start Location (Offline)', latitude: sLat, longitude: sLng },
            { id: 'offline-end', name: 'Destination (Offline)', latitude: eLat, longitude: eLng },
          ],
          coordinates: [
            { latitude: sLat, longitude: sLng },
            { latitude: eLat, longitude: eLng },
          ],
          total_distance: meters,
          total_distance_km: Number((meters / 1000).toFixed(2)),
          safety_summary: {
            verified_safe: false,
            avoided_blocked_roads: 0,
            avoided_critical_hazard_roads: 0,
            warnings: [
              {
                id: 'offline-notice',
                title: 'Offline Mode: Direct guidance only (road blockages not live)',
                severity: 'medium',
                distance_meters: 0,
              },
            ],
          },
        });
      } else {
        setRouteData(null);
        setRouteError(err.message);
      }
    } finally {
      setRouteLoading(false);
    }
  }

  async function handleSubmitReport(e) {
    e.preventDefault();
    setReportStatus({ type: '', text: '' });
    const payload = {
      latitude: Number(reportForm.latitude),
      longitude: Number(reportForm.longitude),
      hazard_type: reportForm.hazard_type,
      severity: reportForm.severity,
      description: reportForm.description,
      reporter_name: reportForm.reporter_name || undefined,
      reporter_phone: reportForm.reporter_phone || undefined,
      image_url: reportForm.image_url || undefined,
    };
    try {
      await api.createReport(payload);
      setReportStatus({
        type: 'success',
        text: 'Report saved (Pending Verification). An admin can approve it in Admin Verify.',
      });
      setReportForm((prev) => ({ ...prev, description: '', image_url: '' }));
      await loadAll();
    } catch (err) {
      const isOffline =
        !navigator.onLine || (err.message && err.message.includes('Cannot reach SURVIMAP backend'));
      if (isOffline) {
        try {
          const pending = JSON.parse(localStorage.getItem('sm-pending-reports') || '[]');
          pending.push(payload);
          localStorage.setItem('sm-pending-reports', JSON.stringify(pending));
        } catch {}
        setReportForm((prev) => ({ ...prev, description: '', image_url: '' }));
        setReportStatus({
          type: 'success',
          text: 'Offline Mode: Report queued on your device and will auto-sync when online.',
        });
      } else {
        setReportStatus({ type: 'error', text: err.message });
      }
    }
  }

  function handleReportImageChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setReportStatus({ type: 'error', text: 'Only PNG, JPEG, or WebP images are allowed.' });
      return;
    }
    if (file.size > 1_000_000) {
      setReportStatus({ type: 'error', text: 'Image must be smaller than 1 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setReportForm((prev) => ({ ...prev, image_url: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  }

  async function handleVerifyReport(reportId, action) {
    setAdminStatus({ type: '', text: '' });
    try {
      const res = await api.verifyReport(reportId, action, '', adminKey);
      setAdminStatus({
        type: 'success',
        text: res.message || `Report ${action}d.`,
      });
      await loadAll();
    } catch (err) {
      setAdminStatus({ type: 'error', text: err.message });
    }
  }

  async function handleUpdateSosStatus(id, nextStatus) {
    setAdminStatus({ type: '', text: '' });
    try {
      await api.updateSosStatus(id, nextStatus, nextStatus === 'assigned' ? 'Rescue Team A' : undefined, adminKey);
      setAdminStatus({ type: 'success', text: `SOS request marked as ${nextStatus}.` });
      await loadAll();
    } catch (err) {
      setAdminStatus({ type: 'error', text: err.message });
    }
  }

  async function handleCreateOfficialHazard(e) {
    e.preventDefault();
    setAdminStatus({ type: '', text: '' });
    try {
      await api.createHazard({
        ...officialHazard,
        latitude: Number(officialHazard.latitude),
        longitude: Number(officialHazard.longitude),
        status: 'verified',
      });
      setAdminStatus({ type: 'success', text: 'Verified hazard published to Supabase.' });
      setOfficialHazard((prev) => ({ ...prev, title: '', description: '' }));
      await loadAll();
    } catch (err) {
      setAdminStatus({ type: 'error', text: err.message });
    }
  }

  async function handleUpdateHazardStatus(id, status) {
    setAdminStatus({ type: '', text: '' });
    try {
      await api.updateHazard(id, { status });
      setAdminStatus({ type: 'success', text: `Hazard marked as ${status}.` });
      await loadAll();
    } catch (err) {
      setAdminStatus({ type: 'error', text: err.message });
    }
  }

  const pendingReports = reports.filter((r) => r.status === 'pending');

  const parsedStart =
    Number.isFinite(Number(startCoords.latitude)) && Number.isFinite(Number(startCoords.longitude))
      ? { latitude: Number(startCoords.latitude), longitude: Number(startCoords.longitude) }
      : null;

  const parsedEnd =
    Number.isFinite(Number(endCoords.latitude)) && Number.isFinite(Number(endCoords.longitude))
      ? { latitude: Number(endCoords.latitude), longitude: Number(endCoords.longitude) }
      : null;

  const parsedReport =
    Number.isFinite(Number(reportForm.latitude)) && Number.isFinite(Number(reportForm.longitude))
      ? { latitude: Number(reportForm.latitude), longitude: Number(reportForm.longitude) }
      : null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex gap-4">
          <Link to="/" className="text-white/75 hover:text-warn">
            ← Home
          </Link>
          <Link to="/servicedesk" className="font-bold text-warn">
            Service Desk →
          </Link>
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-full bg-coal px-3 py-1 text-xs font-bold text-white hover:bg-slate-700"
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      <h1 className="mt-3 text-3xl font-black">SurvieMap dashboard</h1>
      <p className="text-sm text-warn">
        Real-time flood shelters, hazard reporting, and safe route navigation. In a real emergency call 112.
      </p>
      {!backendLive && (
        <p className="mt-2 inline-block rounded-lg bg-warn/20 px-3 py-1 text-xs font-bold text-warn">
          Offline / Cached Mode — Showing last saved map data (not live).
        </p>
      )}

      {summary && (
        <div className="mt-4 space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="rounded-xl bg-coal p-3">
              <p className="text-[11px] font-semibold text-white/70">Active Hazards</p>
              <p className="text-2xl font-black text-alert">{summary.active_hazards}</p>
            </div>
            <div className="rounded-xl bg-coal p-3">
              <p className="text-[11px] font-semibold text-white/70">Shelters (Free Beds)</p>
              <p className="text-2xl font-black text-safe">
                {summary.total_shelters} <span className="text-xs font-bold text-white/70">({summary.available_beds})</span>
              </p>
            </div>
            <div className="rounded-xl bg-coal p-3">
              <p className="text-[11px] font-semibold text-white/70">Active SOS</p>
              <p className="text-2xl font-black text-warn">{summary.active_sos_requests}</p>
            </div>
            <div className="rounded-xl bg-coal p-3">
              <p className="text-[11px] font-semibold text-white/70">Reported Incidents</p>
              <p className="text-2xl font-black text-white">{summary.total_reported_incidents}</p>
            </div>
            <div className="rounded-xl bg-coal p-3">
              <p className="text-[11px] font-semibold text-white/70">Resolved</p>
              <p className="text-2xl font-black text-emerald-400">{summary.resolved_incidents}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-white/70">Active by Category:</span>
            <span className="rounded-full bg-sky-600/25 px-2.5 py-0.5 font-bold text-sky-300">
              Flood: {summary.hazard_categories?.flood ?? 0}
            </span>
            <span className="rounded-full bg-red-600/25 px-2.5 py-0.5 font-bold text-red-300">
              Fire: {summary.hazard_categories?.fire ?? 0}
            </span>
            <span className="rounded-full bg-amber-600/25 px-2.5 py-0.5 font-bold text-amber-300">
              Landslide: {summary.hazard_categories?.landslide ?? 0}
            </span>
            <span className="rounded-full bg-rose-600/25 px-2.5 py-0.5 font-bold text-rose-300">
              Roadblock: {summary.hazard_categories?.roadblock ?? 0}
            </span>
            <span className="rounded-full bg-slate-600/40 px-2.5 py-0.5 font-bold text-slate-200">
              Other: {summary.hazard_categories?.other ?? 0}
            </span>
          </div>
        </div>
      )}

      <div className="my-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setPickMode(null);
              setTab(t);
            }}
            aria-pressed={tab === t}
            className={`rounded-lg px-4 py-2 font-semibold ${
              tab === t ? 'bg-alert text-white' : 'bg-coal text-white/85 hover:bg-slate-700'
            }`}
          >
            {t}
            {t === TABS[2] && pendingReports.length > 0 ? ` (${pendingReports.length})` : ''}
          </button>
        ))}
      </div>

      {(tab === TABS[0] || tab === TABS[1]) && (
        <div className="grid gap-4 lg:grid-cols-[310px_1fr]">
          {tab === TABS[0] ? (
            <div className={box}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-black">Find a Safe Route</h2>
                <button
                  type="button"
                  onClick={() => {
                    setStartCoords({ latitude: '12.9716', longitude: '77.5946' });
                    setEndCoords({ latitude: '12.9765', longitude: '77.6060' });
                    setRouteData(null);
                  }}
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Try Demo
                </button>
              </div>

              <form onSubmit={handleCalculateRoute} className="space-y-4">
                {/* Step 1: Start */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-black uppercase text-slate-700">1. Where are you?</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleGpsFor('start')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-navy py-2 text-xs font-bold text-white hover:brightness-110"
                    >
                      <LocateFixed size={14} /> Use My GPS
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickMode(pickMode === 'start' ? null : 'start')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
                        pickMode === 'start'
                          ? 'border-navy bg-warn text-navy'
                          : 'border-slate-300 bg-white text-navy hover:bg-slate-100'
                      }`}
                    >
                      <MapPin size={14} />
                      {pickMode === 'start' ? 'Click map...' : 'Pick on Map'}
                    </button>
                  </div>
                  <div className="mt-2 flex gap-1">
                    <input
                      type="text"
                      placeholder="Or type street / city..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-navy"
                      value={startPlaceQuery}
                      onChange={(e) => setStartPlaceQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSearchLocation('start');
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleSearchLocation('start')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Search size={12} /> Find
                    </button>
                  </div>
                </div>

                {/* Step 2: Destination */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-black uppercase text-slate-700">2. Where to go?</p>
                  <select
                    className="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-2 text-xs font-semibold text-navy"
                    value={
                      shelters.find(
                        (s) =>
                          Number(s.latitude).toFixed(4) === Number(endCoords.latitude).toFixed(4) &&
                          Number(s.longitude).toFixed(4) === Number(endCoords.longitude).toFixed(4)
                      )?.id || ''
                    }
                    onChange={(e) => {
                      const s = shelters.find((x) => x.id === e.target.value);
                      if (s) {
                        setEndCoords({ latitude: String(s.latitude), longitude: String(s.longitude) });
                        setFocusPoint({ latitude: s.latitude, longitude: s.longitude });
                        setRouteData(null);
                        setRouteError('');
                      }
                    }}
                  >
                    <option value="">Choose a Relief Shelter ({shelters.length})...</option>
                    {shelters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.status}, {s.available_capacity} beds)
                      </option>
                    ))}
                  </select>

                  <div className="mt-2 flex gap-1">
                    <input
                      type="text"
                      placeholder="Or search destination..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-navy"
                      value={endPlaceQuery}
                      onChange={(e) => setEndPlaceQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSearchLocation('end');
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleSearchLocation('end')}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white"
                    >
                      <Search size={12} /> Find
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickMode(pickMode === 'end' ? null : 'end')}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                        pickMode === 'end'
                          ? 'border-navy bg-warn text-navy'
                          : 'border-slate-300 bg-white text-navy hover:bg-slate-100'
                      }`}
                    >
                      <MapPin size={12} />
                      {pickMode === 'end' ? 'Click...' : 'Pick'}
                    </button>
                  </div>
                </div>

                {/* Optional raw coordinates for advanced users */}
                <details className="text-xs text-slate-600">
                  <summary className="cursor-pointer font-semibold hover:text-navy">
                    Advanced: Edit exact coordinates
                  </summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      step="any"
                      required
                      className={field}
                      value={startCoords.latitude}
                      onChange={(e) => {
                        setStartCoords({ ...startCoords, latitude: e.target.value });
                        setRouteData(null);
                      }}
                      placeholder="Start Lat"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      className={field}
                      value={startCoords.longitude}
                      onChange={(e) => {
                        setStartCoords({ ...startCoords, longitude: e.target.value });
                        setRouteData(null);
                      }}
                      placeholder="Start Lng"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      className={field}
                      value={endCoords.latitude}
                      onChange={(e) => {
                        setEndCoords({ ...endCoords, latitude: e.target.value });
                        setRouteData(null);
                      }}
                      placeholder="End Lat"
                    />
                    <input
                      type="number"
                      step="any"
                      required
                      className={field}
                      value={endCoords.longitude}
                      onChange={(e) => {
                        setEndCoords({ ...endCoords, longitude: e.target.value });
                        setRouteData(null);
                      }}
                      placeholder="End Lng"
                    />
                  </div>
                </details>

                <button
                  type="submit"
                  disabled={routeLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-safe py-3.5 text-base font-black text-white shadow hover:brightness-110 disabled:opacity-50"
                >
                  <Navigation size={18} />
                  {routeLoading ? 'Calculating Safe Route...' : 'Find Safe Route'}
                </button>
              </form>

              {routeError && (
                <p role="alert" className="mt-3 rounded-lg bg-alert/15 p-2.5 text-xs font-bold text-red-700">
                  {routeError}
                </p>
              )}

              {routeData && (() => {
                const activeRoute =
                  selectedAltIndex >= 0 && routeData.alternative_routes?.[selectedAltIndex]
                    ? routeData.alternative_routes[selectedAltIndex]
                    : routeData;
                return (
                  <div role="status" className="mt-4 rounded-lg bg-slate-100 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1 text-xs font-bold text-green-700">
                        <ShieldCheck size={15} />
                        {selectedAltIndex >= 0 ? `Alternative Route ${selectedAltIndex + 1}` : 'Recommended Route'}
                      </p>
                      {activeRoute.risk_classification && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            activeRoute.risk_classification === 'Low Risk'
                              ? 'bg-safe/20 text-green-800'
                              : activeRoute.risk_classification === 'Moderate Risk'
                                ? 'bg-warn/30 text-amber-900'
                                : 'bg-alert/15 text-red-700'
                          }`}
                        >
                          {activeRoute.risk_classification}
                        </span>
                      )}
                    </div>

                    <p className="text-lg font-black">
                      {activeRoute.total_distance_km} km ({activeRoute.total_distance} m)
                    </p>

                    {activeRoute.estimated_travel_time && (
                      <p className="text-xs font-semibold text-slate-700">
                        Est. time: ~{activeRoute.estimated_travel_time.driving_minutes} min drive • ~
                        {activeRoute.estimated_travel_time.walking_minutes} min walk
                      </p>
                    )}

                    <p className="text-xs text-slate-600">
                      Avoided {routeData.safety_summary?.avoided_blocked_roads || 0} blocked &{' '}
                      {routeData.safety_summary?.avoided_critical_hazard_roads || 0} critical-hazard roads
                    </p>

                    {routeData.alternative_routes?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedAltIndex(-1)}
                          className={`rounded px-2 py-1 text-[11px] font-bold ${
                            selectedAltIndex === -1
                              ? 'bg-navy text-white'
                              : 'border border-slate-300 bg-white text-navy'
                          }`}
                        >
                          Primary ({routeData.total_distance_km} km)
                        </button>
                        {routeData.alternative_routes.map((alt, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedAltIndex(idx)}
                            className={`rounded px-2 py-1 text-[11px] font-bold ${
                              selectedAltIndex === idx
                                ? 'bg-navy text-white'
                                : 'border border-slate-300 bg-white text-navy'
                            }`}
                          >
                            Alt {idx + 1} ({alt.total_distance_km} km)
                          </button>
                        ))}
                      </div>
                    )}

                    {routeData.excluded_roads?.length > 0 && (
                      <details className="text-xs text-slate-700">
                        <summary className="cursor-pointer font-bold text-red-700">
                          Why {routeData.excluded_roads.length} road(s) were excluded
                        </summary>
                        <ul className="mt-1 space-y-1 pl-2">
                          {routeData.excluded_roads.slice(0, 5).map((ex, i) => (
                            <li key={`${ex.edge_id}-${i}`}>
                              • <b>{ex.from_name} ↔ {ex.to_name}:</b> {ex.reason}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}

                    {routeData.safety_summary?.warnings?.length > 0 && (
                      <div className="text-xs text-amber-800">
                        <span className="inline-flex items-center gap-1 font-bold">
                          <AlertTriangle size={12} /> Caution near route:
                        </span>
                        {routeData.safety_summary.warnings.map((w) => (
                          <div key={w.id}>• {w.title} (~{w.distance_meters}m)</div>
                        ))}
                      </div>
                    )}

                    <ol className="list-decimal pl-5 text-xs font-semibold">
                      {(activeRoute.nodes || []).map((n) => (
                        <li key={n.id}>{n.name}</li>
                      ))}
                    </ol>

                    {routeData.safety_disclaimer && (
                      <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                        {routeData.safety_disclaimer}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className={box}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-black">Report flood or hazard</h2>
                <button
                  type="button"
                  onClick={() =>
                    setReportForm((prev) => ({
                      ...prev,
                      hazard_type: 'flood',
                      severity: 'high',
                      description: 'Knee-deep floodwater blocking the main underpass.',
                      reporter_name: 'Ravi Kumar',
                    }))
                  }
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Fill Demo
                </button>
              </div>

              <form onSubmit={handleSubmitReport} className="mt-1">
                <label className="text-xs font-bold text-slate-600">
                  Hazard type
                <select
                  className={field}
                  value={reportForm.hazard_type}
                  onChange={(e) => setReportForm({ ...reportForm, hazard_type: e.target.value })}
                >
                  {HAZARD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-bold text-slate-600">
                Severity
                <select
                  className={field}
                  value={reportForm.severity}
                  onChange={(e) => setReportForm({ ...reportForm, severity: e.target.value })}
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-600">
                  Location {autoLocating ? '(auto-detecting...)' : '(auto-detected)'}
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => handleGpsFor('report')}
                    className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-navy hover:bg-slate-200"
                  >
                    <LocateFixed size={12} /> GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickMode(pickMode === 'report' ? null : 'report')}
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold ${
                      pickMode === 'report' ? 'bg-navy text-warn' : 'bg-slate-100 text-navy'
                    }`}
                  >
                    <MapPin size={12} />
                    {pickMode === 'report' ? 'Click map...' : 'Pick on map'}
                  </button>
                </div>
              </div>
              <div className="mt-1 flex gap-1">
                <input
                  type="text"
                  placeholder="Search street or area..."
                  className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs text-navy"
                  value={reportPlaceQuery}
                  onChange={(e) => setReportPlaceQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSearchLocation('report');
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleSearchLocation('report')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-navy px-2.5 py-1 text-xs font-bold text-white"
                >
                  <Search size={12} /> Find
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  className={field}
                  value={reportForm.latitude}
                  onChange={(e) => setReportForm({ ...reportForm, latitude: e.target.value })}
                />
                <input
                  type="number"
                  step="any"
                  required
                  className={field}
                  value={reportForm.longitude}
                  onChange={(e) => setReportForm({ ...reportForm, longitude: e.target.value })}
                />
              </div>
              {detectedAddress && (
                <p className="-mt-1 mb-2 rounded bg-slate-100 px-2 py-1.5 text-[11px] font-medium text-slate-700">
                  {detectedAddress}
                </p>
              )}

              <label className="text-xs font-bold text-slate-600">
                Description
                <textarea
                  rows={3}
                  required
                  className={field}
                  placeholder="Water depth, blocked bridge, fallen pole..."
                  value={reportForm.description}
                  onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })}
                />
              </label>

              <label className="text-xs font-bold text-slate-600">
                Your name (optional)
                <input
                  className={field}
                  placeholder="Anonymous"
                  value={reportForm.reporter_name}
                  onChange={(e) => setReportForm({ ...reportForm, reporter_name: e.target.value })}
                />
              </label>

              <label className="block text-xs font-bold text-slate-600">
                Attach hazard photo (optional, max 1 MB)
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReportImageChange}
                  className="mt-1 mb-3 block w-full text-xs text-slate-600 file:mr-2 file:rounded file:border-0 file:bg-slate-200 file:px-2.5 file:py-1 file:text-xs file:font-bold"
                />
              </label>
              {reportForm.image_url && (
                <img
                  src={reportForm.image_url}
                  alt="Hazard upload preview"
                  className="mb-3 h-24 w-full rounded-lg border border-slate-200 object-cover"
                />
              )}

              <button type="submit" className="w-full rounded-lg bg-alert py-3 font-bold text-white hover:brightness-110">
                Save & Send Report
              </button>

              {reportStatus.text && (
                <p
                  role="status"
                  className={`mt-3 rounded-lg p-2.5 text-xs font-bold ${
                    reportStatus.type === 'error'
                      ? 'bg-alert/15 text-red-700'
                      : 'bg-safe/15 text-green-800'
                  }`}
                >
                  {reportStatus.text}
                </p>
              )}
            </form>
            </div>
          )}

          <MapView
            shelters={shelters}
            hazards={hazards}
            blockedRoads={blockedRoads}
            routeData={
              tab === TABS[0]
                ? selectedAltIndex >= 0 && routeData?.alternative_routes?.[selectedAltIndex]
                  ? routeData.alternative_routes[selectedAltIndex]
                  : routeData
                : null
            }
            startPoint={tab === TABS[0] ? parsedStart : null}
            endPoint={tab === TABS[0] ? parsedEnd : null}
            reportPoint={tab === TABS[1] ? parsedReport : null}
            focusPoint={focusPoint}
            pickMode={pickMode}
            onMapPick={handleMapPick}
            onRouteToShelter={handleRouteToShelter}
            heightClass="h-[28rem] sm:h-[34rem]"
          />
        </div>
      )}

      {tab === TABS[2] && (
        <div className="space-y-6">
          {adminStatus.text && (
            <p
              className={`rounded-lg px-4 py-2 text-sm font-bold text-white ${
                adminStatus.type === 'error' ? 'bg-alert' : 'bg-safe'
              }`}
            >
              {adminStatus.text}
            </p>
          )}

          <section className={box}>
            <h2 className="text-lg font-black">Citizen hazard reports ({reports.length})</h2>
            <div className="mt-3 space-y-2">
              {reports.length === 0 ? (
                <p className="text-sm text-slate-500">No citizen reports submitted yet.</p>
              ) : (
                reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold">
                          {r.hazard_type.replace(/_/g, ' ')} • {r.severity} ({r.latitude}, {r.longitude})
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            r.status === 'verified'
                              ? 'bg-safe/20 text-green-800'
                              : r.status === 'resolved'
                                ? 'bg-slate-200 text-slate-700'
                                : r.status === 'rejected'
                                  ? 'bg-alert/15 text-red-700'
                                  : 'bg-warn/30 text-amber-900'
                          }`}
                        >
                          {r.status === 'pending' ? 'Unverified' : r.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">{r.description}</p>
                      {r.image_url && (
                        <img
                          src={r.image_url}
                          alt="Reported hazard"
                          className="mt-1 h-20 w-32 rounded border border-slate-200 object-cover"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {r.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleVerifyReport(r.id, 'approve')}
                            className="rounded-lg bg-safe px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                          >
                            Approve & Publish
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifyReport(r.id, 'reject')}
                            className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {(r.status === 'pending' || r.status === 'verified') && (
                        <button
                          type="button"
                          onClick={() => handleVerifyReport(r.id, 'resolve')}
                          className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <form onSubmit={handleCreateOfficialHazard} className={box}>
              <h2 className="text-lg font-black">Publish official hazard</h2>
              <label className="mt-2 block text-xs font-bold text-slate-600">
                Title
                <input
                  required
                  className={field}
                  placeholder="Underpass Flood Closure"
                  value={officialHazard.title}
                  onChange={(e) => setOfficialHazard({ ...officialHazard, title: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-bold text-slate-600">
                  Type
                  <select
                    className={field}
                    value={officialHazard.hazard_type}
                    onChange={(e) =>
                      setOfficialHazard({ ...officialHazard, hazard_type: e.target.value })
                    }
                  >
                    {HAZARD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-bold text-slate-600">
                  Severity
                  <select
                    className={field}
                    value={officialHazard.severity}
                    onChange={(e) =>
                      setOfficialHazard({ ...officialHazard, severity: e.target.value })
                    }
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  className={field}
                  value={officialHazard.latitude}
                  onChange={(e) =>
                    setOfficialHazard({ ...officialHazard, latitude: e.target.value })
                  }
                />
                <input
                  type="number"
                  step="any"
                  required
                  className={field}
                  value={officialHazard.longitude}
                  onChange={(e) =>
                    setOfficialHazard({ ...officialHazard, longitude: e.target.value })
                  }
                />
              </div>
              <textarea
                rows={2}
                required
                className={field}
                placeholder="Official responder notes..."
                value={officialHazard.description}
                onChange={(e) =>
                  setOfficialHazard({ ...officialHazard, description: e.target.value })
                }
              />
              <button type="submit" className="w-full rounded-lg bg-alert py-2.5 font-bold text-white">
                Publish verified hazard
              </button>
            </form>

            <div className={box}>
              <h2 className="text-lg font-black">Active & resolved hazards ({hazards.length})</h2>
              <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                {hazards.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3"
                  >
                    <div>
                      <p className="font-bold">
                        {h.title} ({h.severity})
                      </p>
                      <p className="text-xs text-slate-600">
                        {h.hazard_type} • Status: <b>{h.status}</b>
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {h.status !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateHazardStatus(h.id, 'verified')}
                          className="rounded bg-warn px-2.5 py-1 text-xs font-bold text-navy"
                        >
                          Verify
                        </button>
                      )}
                      {h.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateHazardStatus(h.id, 'resolved')}
                          className="rounded bg-safe px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-black">SOS distress requests ({sosRequests.length})</h2>
              <input
                type="password"
                placeholder="Optional x-admin-key"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
              />
            </div>
            <div className="mt-3 space-y-2">
              {sosRequests.length === 0 ? (
                <p className="text-sm text-slate-500">No SOS alerts recorded yet.</p>
              ) : (
                sosRequests.map((sos) => (
                  <div key={sos.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                    <div>
                      <p className="font-bold">
                        {sos.user_name} ({sos.phone_number}) — <span className="uppercase">{sos.status}</span>
                        {sos.assigned_to ? ` • ${sos.assigned_to}` : ''}
                      </p>
                      <p className="text-slate-700">{sos.message}</p>
                      <p className="text-xs text-slate-500">
                        Location: {sos.latitude}, {sos.longitude}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['assigned', 'responding', 'resolved'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={sos.status === st}
                          onClick={() => handleUpdateSosStatus(sos.id, st)}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-bold capitalize hover:bg-slate-100 disabled:opacity-40"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === TABS[3] && (
        <ShelterConsole shelters={shelters} emergencyContacts={contacts} onRefresh={loadAll} />
      )}

      {tab === TABS[4] && (
        <div className="grid gap-4 md:grid-cols-2">
          {/* Chart 1: Hazard Distribution */}
          <div className={box}>
            <h2 className="text-lg font-black">Hazard Distribution (Active)</h2>
            <div className="mt-3 space-y-2.5">
              {Object.entries(
                summary?.hazard_categories || { flood: 0, fire: 0, landslide: 0, roadblock: 0, other: 0 }
              ).map(([cat, count]) => {
                const maxVal = Math.max(
                  1,
                  ...Object.values(summary?.hazard_categories || { a: 1 })
                );
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-xs font-bold capitalize">
                      <span>{cat}</span>
                      <span>{count}</span>
                    </div>
                    <div className="mt-1 h-3 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-alert"
                        style={{ width: `${Math.round((count / maxVal) * 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 2: Active vs Resolved */}
          <div className={box}>
            <h2 className="text-lg font-black">Active vs. Resolved Incidents</h2>
            {(() => {
              const active = summary?.active_hazards || 0;
              const resolved = summary?.resolved_incidents || 0;
              const total = Math.max(1, active + resolved);
              return (
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex justify-between text-xs font-bold">
                      <span>Active Hazards</span>
                      <span>{active}</span>
                    </div>
                    <div className="mt-1 h-4 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-alert"
                        style={{ width: `${Math.round((active / total) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-bold">
                      <span>Resolved Incidents</span>
                      <span>{resolved}</span>
                    </div>
                    <div className="mt-1 h-4 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-safe"
                        style={{ width: `${Math.round((resolved / total) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Chart 3: Shelter Occupancy */}
          <div className={box}>
            <h2 className="text-lg font-black">Shelter Occupancy (%)</h2>
            <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {shelters.slice(0, 8).map((s) => {
                const occ =
                  s.capacity > 0
                    ? Math.round(((s.capacity - s.available_capacity) / s.capacity) * 100)
                    : 0;
                return (
                  <div key={s.id}>
                    <div className="flex justify-between text-xs font-bold">
                      <span className="truncate pr-2">{s.name}</span>
                      <span>{occ}%</span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full ${occ >= 90 ? 'bg-alert' : 'bg-safe'}`}
                        style={{ width: `${occ}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chart 4: Most Affected Areas */}
          <div className={box}>
            <h2 className="text-lg font-black">Recent Active Hazards</h2>
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
              {hazards.slice(0, 6).map((h) => (
                <div key={h.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                  <p className="font-bold">{h.title}</p>
                  <p className="text-slate-600">
                    {h.hazard_type.replace(/_/g, ' ')} • {h.severity} • {h.status}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
