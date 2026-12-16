import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Phone, LocateFixed, Siren, CheckCircle2, Search, MessageSquare } from 'lucide-react';
import { contacts } from '../data';
import { api } from '../services/api';
import {
  getBrowserLocation,
  getApproximateIpLocation,
  reverseGeocode,
  searchPlaceCoordinates,
} from '../utils/geolocation';

const steps = [
  ['1. Get to higher ground', 'Go to an upper floor or sturdy roof. Avoid closed attics where water can trap you.'],
  ['2. Stay out of flood water', 'Do not walk, swim, or drive through moving water.'],
  ['3. Stay clear of electricity', 'Switch off mains power only if you are dry and can reach it safely.'],
  ['4. Signal rescuers', 'Use a torch, whistle, or bright cloth from a window or roof.'],
];

export default function Guidance() {
  const [status, setStatus] = useState('');
  const [mapLink, setMapLink] = useState('');
  const [locating, setLocating] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [sosForm, setSosForm] = useState({
    user_name: '',
    phone_number: '',
    latitude: '12.9716',
    longitude: '77.5946',
    message: '',
  });
  const [sosFeedback, setSosFeedback] = useState({ type: '', text: '' });
  const [sending, setSending] = useState(false);
  const [offlineSmsBody, setOfflineSmsBody] = useState('');
  const [sosHistory, setSosHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('sm-sos-history') || '[]');
    } catch {
      return [];
    }
  });

  const locate = useCallback(async () => {
    setLocating(true);
    setStatus('Auto-detecting your location…');
    setMapLink('');
    try {
      const { latitude, longitude } = await getBrowserLocation();
      setSosForm((prev) => ({ ...prev, latitude, longitude }));
      const addr = await reverseGeocode(latitude, longitude).catch(() => '');
      setStatus(
        addr
          ? `Location detected: ${addr} (${latitude}, ${longitude})`
          : `Location detected (${latitude}, ${longitude})`
      );
      setMapLink(`https://maps.google.com/?q=${latitude},${longitude}`);
    } catch {
      try {
        const approx = await getApproximateIpLocation();
        setSosForm((prev) => ({
          ...prev,
          latitude: approx.latitude,
          longitude: approx.longitude,
        }));
        const addr = await reverseGeocode(approx.latitude, approx.longitude).catch(() => '');
        setStatus(
          `Approximate location detected: ${addr || approx.city || `${approx.latitude}, ${approx.longitude}`}`
        );
        setMapLink(`https://maps.google.com/?q=${approx.latitude},${approx.longitude}`);
      } catch {
        setStatus('Offline / GPS unavailable — enter a landmark or use Call 112 / SMS.');
      }
    } finally {
      setLocating(false);
    }
  }, []);

  // Auto-locate on page open & auto-sync any offline SOS alerts when back online
  useEffect(() => {
    locate();

    const syncOfflineSos = async () => {
      let pending = [];
      try {
        pending = JSON.parse(localStorage.getItem('sm-pending-sos') || '[]');
      } catch {
        pending = [];
      }
      if (!pending.length) return;
      const remaining = [];
      for (const item of pending) {
        try {
          await api.createSos(item);
        } catch {
          remaining.push(item);
        }
      }
      try {
        localStorage.setItem('sm-pending-sos', JSON.stringify(remaining));
      } catch {}
      if (remaining.length < pending.length) {
        setSosFeedback({
          type: 'success',
          text: 'Connection restored — queued offline SOS alert synced to rescue desk!',
        });
      }
    };

    window.addEventListener('online', syncOfflineSos);
    if (navigator.onLine) syncOfflineSos();
    return () => window.removeEventListener('online', syncOfflineSos);
  }, [locate]);

  const handlePlaceSearch = async () => {
    if (!placeQuery.trim()) return;
    setSearchingPlace(true);
    setStatus('');
    setMapLink('');
    try {
      const found = await searchPlaceCoordinates(placeQuery);
      setSosForm((prev) => ({
        ...prev,
        latitude: found.latitude,
        longitude: found.longitude,
      }));
      setStatus(`Location updated to: ${found.displayName} (${found.latitude}, ${found.longitude})`);
      setMapLink(`https://maps.google.com/?q=${found.latitude},${found.longitude}`);
    } catch (err) {
      setStatus(err.message);
    } finally {
      setSearchingPlace(false);
    }
  };

  async function handleSendSos(e) {
    e.preventDefault();
    setSending(true);
    setSosFeedback({ type: '', text: '' });
    setOfflineSmsBody('');

    const payload = {
      user_name: sosForm.user_name,
      phone_number: sosForm.phone_number,
      latitude: Number(sosForm.latitude),
      longitude: Number(sosForm.longitude),
      message: sosForm.message,
    };

    try {
      const res = await api.createSos(payload);
      const nextHistory = [
        {
          id: res.data?.id || Date.now(),
          message: payload.message,
          status: res.data?.status || 'pending',
          at: new Date().toISOString(),
        },
        ...sosHistory,
      ].slice(0, 5);
      setSosHistory(nextHistory);
      try {
        localStorage.setItem('sm-sos-history', JSON.stringify(nextHistory));
      } catch {}
      setSosFeedback({
        type: 'success',
        text: res.message || 'SOS recorded in SURVIMAP. Also call 112 if life is in danger.',
      });
      setSosForm((prev) => ({ ...prev, message: '' }));
    } catch {
      // Save offline for auto-sync + offer 1-tap cellular SMS fallback
      try {
        const pending = JSON.parse(localStorage.getItem('sm-pending-sos') || '[]');
        pending.push(payload);
        localStorage.setItem('sm-pending-sos', JSON.stringify(pending));
      } catch {}
      setOfflineSmsBody(
        `SOS SURVIMAP: ${payload.user_name} (${payload.phone_number}) at ${payload.latitude},${payload.longitude}. ${payload.message}`
      );
      setSosFeedback({
        type: 'success',
        text: 'Saved offline on your device! It will auto-send when internet returns, or tap SMS below now.',
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-12 pt-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/" className="inline-flex items-center gap-2 text-white/80 hover:text-warn">
          <ArrowLeft size={18} />
          Back to home
        </Link>
        <Link to="/dashboard?tab=route" className="text-sm font-bold text-warn hover:underline">
          Find Safe Route →
        </Link>
      </div>

      <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-4xl">SAVE ME — Emergency Help</h1>
      <p className="mt-1 text-sm text-warn">
        Call 112 right away if life is in danger, or send your location to the SURVIMAP rescue desk below.
      </p>

      {/* Primary immediate actions at the very top */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <a
          href="tel:112"
          className="flex items-center justify-center gap-3 rounded-2xl bg-alert py-4 text-xl font-black text-white shadow-lg hover:brightness-110"
        >
          <Phone size={22} />
          Call 112 Now
        </a>
        <button
          type="button"
          onClick={locate}
          disabled={locating}
          className="flex items-center justify-center gap-2 rounded-2xl border-2 border-warn bg-coal py-4 text-base font-bold text-warn hover:bg-slate-800 disabled:opacity-60"
        >
          <LocateFixed size={20} />
          {locating ? 'Finding Location...' : 'Get My GPS Location'}
        </button>
      </div>

      {status && (
        <p role="status" className="mt-3 rounded-lg bg-coal p-3 text-sm font-semibold text-white">
          {status}{' '}
          {mapLink && (
            <a href={mapLink} target="_blank" rel="noreferrer" className="ml-2 text-warn underline">
              Open in Maps
            </a>
          )}
        </p>
      )}

      {/* Straight-to-the-point SOS Form */}
      <form onSubmit={handleSendSos} className="mt-5 rounded-2xl bg-white p-6 text-navy shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-black text-alert">
            <Siren size={22} /> Send SOS Alert Now
          </h2>
          <button
            type="button"
            onClick={() =>
              setSosForm((prev) => ({
                ...prev,
                user_name: 'Asha Rao',
                phone_number: '+91-9876543210',
                message: '4 people stranded on ground floor near main road, water rising.',
              }))
            }
            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
          >
            Fill Demo
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Your name, phone, and location are saved immediately for rescue responders.
        </p>

        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-700">
              Your Name
              <input
                required
                placeholder="e.g. Asha Rao"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                value={sosForm.user_name}
                onChange={(e) => setSosForm({ ...sosForm, user_name: e.target.value })}
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Phone Number
              <input
                required
                placeholder="+91-9876543210"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                value={sosForm.phone_number}
                onChange={(e) => setSosForm({ ...sosForm, phone_number: e.target.value })}
              />
            </label>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Search landmark or area (e.g. Hubballi Station)..."
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              value={placeQuery}
              onChange={(e) => setPlaceQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handlePlaceSearch();
                }
              }}
            />
            <button
              type="button"
              onClick={handlePlaceSearch}
              disabled={searchingPlace}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-navy px-3 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
            >
              <Search size={14} />
              {searchingPlace ? '...' : 'Find'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs font-bold text-slate-700">
              Latitude
              <input
                required
                type="number"
                step="any"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                value={sosForm.latitude}
                onChange={(e) => setSosForm({ ...sosForm, latitude: e.target.value })}
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Longitude
              <input
                required
                type="number"
                step="any"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                value={sosForm.longitude}
                onChange={(e) => setSosForm({ ...sosForm, longitude: e.target.value })}
              />
            </label>
          </div>

          <label className="block text-xs font-bold text-slate-700">
            What help do you need?
            <textarea
              required
              rows={3}
              placeholder="e.g. 4 people stranded on ground floor near main road, water rising."
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              value={sosForm.message}
              onChange={(e) => setSosForm({ ...sosForm, message: e.target.value })}
            />
          </label>

          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-xl bg-alert py-3.5 text-base font-black text-white hover:brightness-110 disabled:opacity-50"
          >
            {sending ? 'Sending & Saving SOS...' : 'Save & Send SOS Alert'}
          </button>

          {sosFeedback.text && (
            <p
              role="status"
              className={`flex items-center gap-2 rounded-lg p-3 text-sm font-bold ${
                sosFeedback.type === 'error'
                  ? 'bg-alert/15 text-red-700'
                  : 'bg-safe/15 text-green-800'
              }`}
            >
              {sosFeedback.type === 'success' && <CheckCircle2 size={18} />}
              {sosFeedback.text}
            </p>
          )}
          {offlineSmsBody && (
            <a
              href={`sms:112?body=${encodeURIComponent(offlineSmsBody)}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy py-3 text-sm font-black text-white hover:brightness-110"
            >
              <MessageSquare size={16} /> Send SOS via SMS Now (No Internet)
            </a>
          )}
        </div>
      </form>

      {/* Quick safety checklist right below */}
      {sosHistory.length > 0 && (
        <section className="mt-6 rounded-2xl bg-coal p-5">
          <h2 className="text-base font-black text-warn">Your Recent SOS Requests</h2>
          <div className="mt-2 space-y-2">
            {sosHistory.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-navy/70 p-3 text-xs">
                <div>
                  <p className="font-bold text-white">{item.message}</p>
                  <p className="text-white/60">{new Date(item.at).toLocaleString()}</p>
                </div>
                <span className="rounded-full bg-warn/20 px-2.5 py-0.5 font-bold uppercase text-warn">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6 rounded-2xl bg-coal p-5">
        <h2 className="text-lg font-black text-warn">Quick Flood Safety Checklist</h2>
        <div className="mt-3 space-y-2.5">
          {steps.map(([title, desc]) => (
            <div key={title} className="rounded-xl bg-navy/70 p-3">
              <p className="font-bold text-white">{title}</p>
              <p className="text-sm text-white/75">{desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {contacts.slice(1).map(([n, num]) => (
            <a key={num} href={`tel:${num}`} className="rounded-xl bg-navy p-3 text-center text-sm font-bold hover:text-warn">
              Call {n}: {num}
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}
