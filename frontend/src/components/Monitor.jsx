import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CloudRain,
  Thermometer,
  Wind,
  Droplets,
  TriangleAlert,
  CircleAlert,
  CircleCheck,
  LocateFixed,
  RefreshCw,
  Search,
} from 'lucide-react';
import MapView from './MapView';
import { api } from '../services/api';
import {
  getBrowserLocation,
  getApproximateIpLocation,
  reverseGeocode,
  searchPlaceCoordinates,
} from '../utils/geolocation';

function describeWeatherCode(code) {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy / misty';
  if (code <= 57) return 'Light drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow / sleet';
  if (code <= 82) return 'Heavy rain showers';
  if (code >= 95) return 'Thunderstorms';
  return 'Cloudy';
}

function assessRisk(rainMm, weatherCode) {
  if (rainMm >= 20 || weatherCode >= 95) {
    return {
      label: 'Red: high flood risk',
      color: '#e5322d',
      Icon: TriangleAlert,
      advice: 'Heavy rain or storms detected. Avoid low-lying roads and check nearby shelters.',
    };
  }
  if (rainMm >= 5 || weatherCode >= 61) {
    return {
      label: 'Yellow: caution',
      color: '#f5b700',
      Icon: CircleAlert,
      advice: 'Active rainfall in your area. Watch for waterlogging in underpasses.',
    };
  }
  return {
    label: 'Green: normal conditions',
    color: '#1fa463',
    Icon: CircleCheck,
    advice: 'No heavy rainfall detected at your current location.',
  };
}

const card = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';

export default function Monitor() {
  const [shelters, setShelters] = useState([]);
  const [hazards, setHazards] = useState([]);
  const [backendOk, setBackendOk] = useState(false);

  const [locationName, setLocationName] = useState('Detecting your location...');
  const [placeInput, setPlaceInput] = useState('');
  const [coords, setCoords] = useState(null);
  const [weather, setWeather] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(true);

  const loadWeatherForCoords = useCallback(async (lat, lng, label) => {
    setLoadingWeather(true);
    setCoords({ latitude: Number(lat), longitude: Number(lng) });
    if (label) setLocationName(label);

    try {
      const [weatherRes, addr] = await Promise.all([
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
            lat
          )}&longitude=${encodeURIComponent(
            lng
          )}&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m&timezone=auto`
        ),
        label ? Promise.resolve(label) : reverseGeocode(lat, lng).catch(() => ''),
      ]);

      if (addr) {
        setLocationName(addr);
        const shortLabel = addr.split(',').slice(0, 2).join(',').trim();
        try {
          localStorage.setItem('sm-location-label', shortLabel);
          window.dispatchEvent(new CustomEvent('sm-location-updated', { detail: shortLabel }));
        } catch {}
      }
      if (weatherRes.ok) {
        const json = await weatherRes.json();
        if (json?.current) {
          setWeather(json.current);
        }
      }
    } catch {
      // Keep last known weather if offline
    } finally {
      setLoadingWeather(false);
    }
  }, []);

  const detectCurrentLocation = useCallback(async () => {
    setLocationName('Detecting your current location...');
    try {
      const gps = await getBrowserLocation();
      await loadWeatherForCoords(gps.latitude, gps.longitude);
    } catch {
      try {
        const approx = await getApproximateIpLocation();
        await loadWeatherForCoords(
          approx.latitude,
          approx.longitude,
          approx.city ? `${approx.city} (approx.)` : undefined
        );
      } catch {
        await loadWeatherForCoords(15.3647, 75.124, 'Hubballi, Karnataka (default)');
      }
    }
  }, [loadWeatherForCoords]);

  useEffect(() => {
    detectCurrentLocation();
  }, [detectCurrentLocation]);

  useEffect(() => {
    let active = true;
    async function load() {
      const [hRes, sRes, hzRes] = await Promise.allSettled([
        api.checkHealth(),
        api.getShelters(),
        api.getHazards(),
      ]);
      if (!active) return;
      setBackendOk(
        hRes.status === 'fulfilled' && Boolean(hRes.value?.database?.connected)
      );
      if (sRes.status === 'fulfilled') {
        const list = sRes.value.data || [];
        setShelters(list);
        try {
          localStorage.setItem('sm-cached-shelters', JSON.stringify(list));
        } catch {}
      } else {
        try {
          const cached = JSON.parse(localStorage.getItem('sm-cached-shelters') || '[]');
          if (cached.length) setShelters(cached);
        } catch {}
      }
      if (hzRes.status === 'fulfilled') {
        const list = hzRes.value.data || [];
        setHazards(list);
        try {
          localStorage.setItem('sm-cached-hazards', JSON.stringify(list));
        } catch {}
      } else {
        try {
          const cached = JSON.parse(localStorage.getItem('sm-cached-hazards') || '[]');
          if (cached.length) setHazards(cached);
        } catch {}
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const rainMm = Number(weather?.precipitation ?? weather?.rain ?? 0);
  const windKmh = Number(weather?.wind_speed_10m ?? 0);
  const weatherCode = Number(weather?.weather_code ?? 0);
  const risk = assessRisk(rainMm, weatherCode);
  const RiskIcon = risk.Icon;
  const weatherAlerts = [];
  if (weatherCode >= 95) weatherAlerts.push('Thunderstorm alert at your location.');
  if (rainMm >= 15) weatherAlerts.push(`Heavy rainfall warning (${rainMm} mm).`);
  if (windKmh >= 40) weatherAlerts.push(`Strong wind advisory (${windKmh} km/h).`);

  return (
    <section id="monitor" className="bg-slate-100 px-4 py-16 text-navy sm:px-5 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">MONITOR YOUR SURROUNDINGS</h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              backendOk ? 'bg-safe text-white' : 'bg-warn text-navy'
            }`}
          >
            {backendOk ? '● Live Map Connected' : '○ Offline — Showing Cached Data (Not Live)'}
          </span>
        </div>

        {weatherAlerts.length > 0 && (
          <div role="alert" className="mt-4 rounded-xl border border-alert bg-alert/10 p-3 text-sm font-bold text-red-800">
            Weather Alert: {weatherAlerts.join(' ')}
          </div>
        )}

        {/* Live Location & Risk Banner */}
        <div
          style={{ borderLeftColor: risk.color }}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 border-l-8 bg-white p-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <RiskIcon size={30} color={risk.color} className="mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-black uppercase tracking-wide" style={{ color: risk.color }}>
                {risk.label}
              </p>
              <p className="text-sm font-bold text-navy">{locationName}</p>
              <p className="text-xs text-slate-600">{risk.advice}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Check another city/area..."
              value={placeInput}
              onChange={(e) => setPlaceInput(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && placeInput.trim()) {
                  e.preventDefault();
                  try {
                    const found = await searchPlaceCoordinates(placeInput);
                    await loadWeatherForCoords(found.latitude, found.longitude, found.displayName);
                  } catch {}
                }
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs text-navy"
            />
            <button
              type="button"
              onClick={async () => {
                if (!placeInput.trim()) return;
                try {
                  const found = await searchPlaceCoordinates(placeInput);
                  await loadWeatherForCoords(found.latitude, found.longitude, found.displayName);
                } catch {}
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-navy hover:bg-slate-100"
            >
              <Search size={14} /> Check
            </button>
            <button
              type="button"
              onClick={detectCurrentLocation}
              disabled={loadingWeather}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
            >
              {loadingWeather ? <RefreshCw size={14} className="animate-spin" /> : <LocateFixed size={14} />}
              {loadingWeather ? 'Updating...' : 'Refresh My Location'}
            </button>
          </div>
        </div>

        {/* Live Weather & Extras Grid */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
          <div className={card}>
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <Thermometer className="text-alert" size={18} />
              Temperature
            </p>
            <p className="mt-2 text-3xl font-black tabular-nums">
              {weather ? `${weather.temperature_2m} °C` : '--'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {weather
                ? `Feels like ${weather.apparent_temperature} °C • ${describeWeatherCode(weatherCode)}`
                : 'Loading live weather...'}
            </p>
          </div>

          <div className={card}>
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <CloudRain className="text-sky-700" size={18} />
              Rainfall (Current)
            </p>
            <p className="mt-2 text-3xl font-black tabular-nums">
              {weather ? `${rainMm} mm` : '--'}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {rainMm >= 20 ? 'Heavy rainfall' : rainMm >= 5 ? 'Moderate rain' : 'Light / no rain'}
            </p>
          </div>

          <div className={card}>
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <Droplets className="text-sky-600" size={18} />
              Humidity
            </p>
            <p className="mt-2 text-3xl font-black tabular-nums">
              {weather ? `${weather.relative_humidity_2m}%` : '--'}
            </p>
            <p className="mt-1 text-xs text-slate-600">Relative air humidity</p>
          </div>

          <div className={card}>
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <Wind className="text-emerald-700" size={18} />
              Wind Speed
            </p>
            <p className="mt-2 text-3xl font-black tabular-nums">
              {weather ? `${weather.wind_speed_10m} km/h` : '--'}
            </p>
            <p className="mt-1 text-xs text-slate-600">Surface wind speed</p>
          </div>
        </div>

        <div className="mt-6">
          <MapView shelters={shelters} hazards={hazards} focusPoint={coords} />
        </div>

        <Link
          to="/dashboard"
          className="mt-5 inline-block rounded-xl bg-navy px-6 py-3 font-bold text-white hover:brightness-110"
        >
          Open safe route & admin dashboard
        </Link>
      </div>
    </section>
  );
}
