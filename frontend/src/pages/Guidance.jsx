import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Phone, LocateFixed, Siren } from 'lucide-react';
import { contacts } from '../data';
import { api } from '../services/api';

const steps = [
  ['Get to higher ground', 'Go to an upper floor or a sturdy roof. Avoid closed attics where water can trap you.'],
  ['Call 112', 'Say where you are, how many people are with you and who is hurt.'],
  ['Stay out of flood water', 'Do not walk, swim or drive through it.'],
  ['Stay clear of electricity', 'Switch off mains power only if you are dry and can reach it safely.'],
  ['Signal rescuers', 'Use a torch, whistle or bright cloth.'],
];
const nav = 'flex-1 rounded-xl py-3 font-bold disabled:cursor-not-allowed disabled:opacity-40';

export default function Guidance() {
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState('');
  const [mapLink, setMapLink] = useState('');
  const [sosForm, setSosForm] = useState({
    user_name: '',
    phone_number: '',
    latitude: '12.9716',
    longitude: '77.5946',
    message: '',
  });
  const [sosFeedback, setSosFeedback] = useState({ type: '', text: '' });
  const [sending, setSending] = useState(false);

  const last = step === steps.length - 1;

  const locate = () => {
    if (!navigator.geolocation) {
      return setStatus('Location is not available. Tell the operator a nearby landmark.');
    }
    setStatus('Finding your location…');
    setMapLink('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = coords.latitude.toFixed(6);
        const lng = coords.longitude.toFixed(6);
        setSosForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        setStatus(`Your location: ${lat}, ${lng}. Filled into the SOS form below.`);
        setMapLink(`https://maps.google.com/?q=${lat},${lng}`);
      },
      () => setStatus('Could not get your location. Tell the operator a nearby landmark.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  async function handleSendSos(e) {
    e.preventDefault();
    setSending(true);
    setSosFeedback({ type: '', text: '' });
    try {
      const res = await api.createSos({
        user_name: sosForm.user_name,
        phone_number: sosForm.phone_number,
        latitude: Number(sosForm.latitude),
        longitude: Number(sosForm.longitude),
        message: sosForm.message,
      });
      setSosFeedback({
        type: 'success',
        text: res.message || 'SOS alert sent to SURVIMAP control room!',
      });
      setSosForm((prev) => ({ ...prev, message: '' }));
    } catch (err) {
      setSosFeedback({ type: 'error', text: err.message });
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 pb-8 pt-6">
      <Link to="/" className="inline-flex items-center gap-2 text-white/75 hover:text-warn">
        <ArrowLeft size={18} />
        Back to home
      </Link>
      <h1 className="mt-6 text-3xl font-black tracking-tight sm:text-4xl">Emergency guidance</h1>
      <p className="mt-2 text-warn">Follow these steps immediately and call 112 in life-threatening situations.</p>

      <p className="mt-6 font-semibold">
        Step {step + 1} of {steps.length}
      </p>
      <div
        role="progressbar"
        aria-label="Guidance progress"
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={step + 1}
        className="mt-2 h-3 rounded-full bg-white/15"
      >
        <div
          className="h-full rounded-full bg-warn transition-all"
          style={{ width: `${((step + 1) / steps.length) * 100}%` }}
        />
      </div>

      <div aria-live="polite" className="mt-4 min-h-52 rounded-2xl bg-white p-6 text-navy shadow-xl sm:p-8">
        <h2 className="text-2xl font-black sm:text-3xl">{steps[step][0]}</h2>
        <p className="mt-3 text-lg leading-relaxed">{steps[step][1]}</p>
      </div>

      <div className="mt-3 flex gap-3">
        <button
          className={`${nav} border border-white/40`}
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          Previous
        </button>
        <button
          className={`${nav} bg-white text-navy`}
          onClick={() => setStep(last ? 0 : step + 1)}
        >
          {last ? 'Start again' : 'Next'}
        </button>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3">
        {contacts.slice(1).map(([n, num]) => (
          <a key={num} href={`tel:${num}`} className="rounded-xl bg-coal p-4 text-center font-bold">
            {n} {num}
          </a>
        ))}
      </div>

      <button
        onClick={locate}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/40 py-4 font-bold"
      >
        <LocateFixed />
        Show my location
      </button>
      <p role="status" className="mt-2 text-sm">
        {status}
      </p>
      {mapLink && (
        <a href={mapLink} target="_blank" rel="noreferrer" className="text-sm text-warn underline">
          Open in Google Maps
        </a>
      )}

      <form onSubmit={handleSendSos} className="mt-8 rounded-2xl bg-white p-6 text-navy shadow-xl">
        <h2 className="flex items-center gap-2 text-xl font-black text-alert">
          <Siren size={22} /> Send SOS Alert to SURVIMAP Control Room
        </h2>
        <div className="mt-4 space-y-3">
          <input
            required
            placeholder="Your name"
            className="w-full rounded-lg border border-slate-300 p-2.5"
            value={sosForm.user_name}
            onChange={(e) => setSosForm({ ...sosForm, user_name: e.target.value })}
          />
          <input
            required
            placeholder="Phone number (e.g. +91-9876543210)"
            className="w-full rounded-lg border border-slate-300 p-2.5"
            value={sosForm.phone_number}
            onChange={(e) => setSosForm({ ...sosForm, phone_number: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              type="number"
              step="any"
              placeholder="Latitude"
              className="w-full rounded-lg border border-slate-300 p-2.5"
              value={sosForm.latitude}
              onChange={(e) => setSosForm({ ...sosForm, latitude: e.target.value })}
            />
            <input
              required
              type="number"
              step="any"
              placeholder="Longitude"
              className="w-full rounded-lg border border-slate-300 p-2.5"
              value={sosForm.longitude}
              onChange={(e) => setSosForm({ ...sosForm, longitude: e.target.value })}
            />
          </div>
          <textarea
            required
            rows={3}
            placeholder="Describe your emergency, number of people, and floor/landmark..."
            className="w-full rounded-lg border border-slate-300 p-2.5"
            value={sosForm.message}
            onChange={(e) => setSosForm({ ...sosForm, message: e.target.value })}
          />
          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-xl bg-alert py-3 font-black text-white disabled:opacity-50"
          >
            {sending ? 'Sending SOS...' : 'Send SOS Request'}
          </button>
          {sosFeedback.text && (
            <p
              className={`rounded-lg p-2.5 text-sm font-bold ${
                sosFeedback.type === 'error'
                  ? 'bg-alert/15 text-red-700'
                  : 'bg-safe/15 text-green-800'
              }`}
            >
              {sosFeedback.text}
            </p>
          )}
        </div>
      </form>

      <div className="mt-6 py-3">
        <a
          href="tel:112"
          className="flex items-center justify-center gap-3 rounded-2xl bg-alert py-4 text-2xl font-black"
        >
          <Phone />
          Call 112 now
        </a>
      </div>
    </main>
  );
}
