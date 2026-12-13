import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  MessageSquare,
  Copy,
  Wifi,
  WifiOff,
  CloudUpload,
  Check,
  RefreshCw,
  LocateFixed,
  Search,
  Siren,
  UserPlus,
  Trash2,
} from 'lucide-react';
import useStored from '../useStored';
import { api } from '../services/api';
import {
  getBrowserLocation,
  getApproximateIpLocation,
  searchPlaceCoordinates,
} from '../utils/geolocation';

const TYPES = ['Medical help', 'Rescue needed', 'Food or water', 'Power hazard', 'Other'];
const field = 'mt-1 mb-3 block w-full rounded-lg border border-slate-300 p-2 text-sm text-navy';
const box = 'rounded-xl bg-white p-4 text-navy shadow-sm';

export default function ServiceDesk() {
  const [people, setPeople] = useStored('sm-extra-people', []);
  const [tickets, setTickets] = useStored('sm-tickets', []);
  const [liveSos, setLiveSos] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [copied, setCopied] = useState('');
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [newPerson, setNewPerson] = useState({ name: '', role: '', phone: '' });
  const [f, setF] = useState({
    who: '',
    phone: '+91-9876543210',
    where: '',
    latitude: '12.9716',
    longitude: '77.5946',
    type: TYPES[0],
    urgency: 'High',
    notes: '',
  });

  const loadLiveSos = useCallback(async () => {
    try {
      const res = await api.getSosRequests();
      setLiveSos(res.data || []);
    } catch {
      setLiveSos([]);
    }
  }, []);

  useEffect(() => {
    loadLiveSos();
  }, [loadLiveSos]);

  useEffect(() => {
    const u = () => setOnline(navigator.onLine);
    addEventListener('online', u);
    addEventListener('offline', u);
    return () => {
      removeEventListener('online', u);
      removeEventListener('offline', u);
    };
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const unsynced = tickets.filter((t) => !t.synced).length;

  const copy = async (num) => {
    try {
      await navigator.clipboard.writeText(num);
    } catch {
      /* clipboard blocked */
    }
    setCopied(num);
    setTimeout(() => setCopied(''), 1500);
  };

  const addPerson = (e) => {
    e.preventDefault();
    if (!newPerson.name.trim() || !newPerson.phone.trim()) return;
    setPeople([
      {
        id: `p-${Date.now()}`,
        name: newPerson.name.trim(),
        role: newPerson.role.trim() || 'Contact',
        phone: newPerson.phone.trim(),
      },
      ...people,
    ]);
    setNewPerson({ name: '', role: '', phone: '' });
  };

  const removePerson = (id) => setPeople(people.filter((p) => p.id !== id));

  const handleUseGps = async () => {
    setMsg('Detecting location...');
    try {
      const { latitude, longitude } = await getBrowserLocation();
      setF((prev) => ({ ...prev, latitude, longitude }));
      setMsg(`GPS location updated (${latitude}, ${longitude}).`);
    } catch {
      try {
        const approx = await getApproximateIpLocation();
        setF((prev) => ({
          ...prev,
          latitude: approx.latitude,
          longitude: approx.longitude,
          where: prev.where || approx.city || `${approx.latitude}, ${approx.longitude}`,
        }));
        setMsg(
          `Approximate location set (${approx.city || `${approx.latitude}, ${approx.longitude}`}).`
        );
      } catch (err) {
        setMsg(err.message || 'Could not detect location. Use Find instead.');
      }
    }
  };

  const handleFindPlace = async () => {
    if (!placeQuery.trim()) return;
    setMsg('Searching place...');
    try {
      const found = await searchPlaceCoordinates(placeQuery);
      setF((prev) => ({
        ...prev,
        latitude: found.latitude,
        longitude: found.longitude,
        where: prev.where || found.displayName,
      }));
      setMsg(`Location set to ${found.displayName}.`);
    } catch (err) {
      setMsg(err.message);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!f.who.trim() || !f.where.trim()) {
      return setMsg('Please enter who needs help and where they are.');
    }

    setSubmitting(true);
    let synced = false;
    let syncError = '';
    if (online) {
      try {
        await api.createSos({
          user_name: f.who,
          phone_number: f.phone || '+91-0000000000',
          latitude: Number(f.latitude) || 12.9716,
          longitude: Number(f.longitude) || 77.5946,
          message: `[${f.type} | ${f.urgency}] ${f.where}. ${f.notes}`.trim(),
        });
        synced = true;
        await loadLiveSos();
      } catch (err) {
        synced = false;
        syncError = err.message || 'Backend sync failed.';
      }
    }

    setTickets([{ ...f, id: Date.now(), status: 'Open', synced, at: Date.now() }, ...tickets]);
    setF((prev) => ({ ...prev, who: '', where: '', notes: '' }));
    setMsg(
      synced
        ? 'Request saved to SOS queue and local device.'
        : `Saved on this device (${syncError || 'offline'}). You can call/text or click Sync now later.`
    );
    setSubmitting(false);
  };

  const syncPending = async () => {
    const updated = [];
    for (const t of tickets) {
      if (t.synced) {
        updated.push(t);
        continue;
      }
      try {
        await api.createSos({
          user_name: t.who,
          phone_number: t.phone || '+91-0000000000',
          latitude: Number(t.latitude) || 12.9716,
          longitude: Number(t.longitude) || 77.5946,
          message: `[${t.type} | ${t.urgency}] ${t.where}. ${t.notes}`.trim(),
        });
        updated.push({ ...t, synced: true });
      } catch {
        updated.push(t);
      }
    }
    setTickets(updated);
    await loadLiveSos();
  };

  const patch = (id, p) => setTickets(tickets.map((t) => (t.id === id ? { ...t, ...p } : t)));

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex gap-4">
          <Link to="/" className="inline-flex items-center gap-2 text-white/75 hover:text-warn">
            <ArrowLeft size={18} />
            Home
          </Link>
          <Link to="/dashboard" className="font-bold text-warn">
            Dashboard →
          </Link>
        </span>
        <span
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${
            online ? 'bg-safe' : 'bg-warn text-navy'
          }`}
        >
          {online ? <Wifi size={16} /> : <WifiOff size={16} />}
          {online ? 'Online' : 'Offline: local desk still works'}
        </span>
      </div>

      <h1 className="mt-3 text-3xl font-black">Service desk</h1>
      <p className="text-sm text-warn">
        Add people/contacts for quick Call & SMS, and log or dispatch emergency help requests.
      </p>

      {/* Quick Summary Bar */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-coal p-3">
          <p className="text-xs text-white/70">Added People</p>
          <p className="text-2xl font-black text-safe">{people.length}</p>
        </div>
        <div className="rounded-xl bg-coal p-3">
          <p className="text-xs text-white/70">Live SOS Alerts</p>
          <p className="text-2xl font-black text-alert">{liveSos.length}</p>
        </div>
        <div className="rounded-xl bg-coal p-3">
          <p className="text-xs text-white/70">Pending Local Sync</p>
          <p className="text-2xl font-black text-warn">{unsynced}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        {/* Left: Add More People */}
        <section aria-labelledby="people-h">
          <h2 id="people-h" className="flex items-center gap-2 text-xl font-black">
            <UserPlus size={20} className="text-warn" /> Add More People
          </h2>
          <form onSubmit={addPerson} className={`${box} mt-2 mb-4`}>
            <p className="mb-2 text-xs font-bold text-slate-600">
              Add family members, teammates, or volunteers for quick Call / SMS:
            </p>
            <div className="space-y-2">
              <input
                required
                placeholder="Full Name"
                className="w-full rounded-lg border border-slate-300 p-2 text-sm text-navy"
                value={newPerson.name}
                onChange={(e) => setNewPerson({ ...newPerson, name: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Role / Relation (optional)"
                  className="w-full rounded-lg border border-slate-300 p-2 text-sm text-navy"
                  value={newPerson.role}
                  onChange={(e) => setNewPerson({ ...newPerson, role: e.target.value })}
                />
                <input
                  required
                  placeholder="Phone (+91-98...)"
                  className="w-full rounded-lg border border-slate-300 p-2 text-sm text-navy"
                  value={newPerson.phone}
                  onChange={(e) => setNewPerson({ ...newPerson, phone: e.target.value })}
                />
              </div>
            </div>
            <button
              type="submit"
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-navy py-2.5 text-sm font-bold text-white hover:brightness-110"
            >
              <UserPlus size={16} /> Add Person
            </button>
          </form>

          <ul className="space-y-3">
            {people.length === 0 ? (
              <li className="rounded-xl bg-coal p-4 text-sm text-white/75">
                No people added yet. Use the form above to add contacts.
              </li>
            ) : (
              people.map((p) => (
                <li key={p.id} className={box}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-black">{p.name}</p>
                      <p className="text-sm text-slate-600">
                        {p.role} · {p.phone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removePerson(p.id)}
                      aria-label={`Remove ${p.name}`}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-alert"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-sm font-bold">
                    <a
                      href={`tel:${p.phone}`}
                      className="flex items-center justify-center gap-1 rounded-lg bg-alert py-2 text-white"
                    >
                      <Phone size={16} />
                      Call
                    </a>
                    <a
                      href={`sms:${p.phone}?body=${encodeURIComponent('SURVIMAP emergency check-in: please respond.')}`}
                      className="flex items-center justify-center gap-1 rounded-lg bg-navy py-2 text-white"
                    >
                      <MessageSquare size={16} />
                      SMS
                    </a>
                    <button
                      type="button"
                      onClick={() => copy(p.phone)}
                      className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 py-2"
                    >
                      {copied === p.phone ? <Check size={16} /> : <Copy size={16} />}
                      {copied === p.phone ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>

        {/* Right: Log & dispatch help request + Live SOS */}
        <section aria-labelledby="req-h">
          <div className="flex items-center justify-between">
            <h2 id="req-h" className="text-xl font-black">
              Log & dispatch help request
            </h2>
            <button
              type="button"
              onClick={() =>
                setF((prev) => ({
                  ...prev,
                  who: 'Suresh Patil (3 people)',
                  phone: '+91-9876543210',
                  where: 'Near Hubballi Bus Stand',
                  notes: 'Elderly couple needs boat evacuation.',
                }))
              }
              className="rounded-lg bg-coal px-3 py-1 text-xs font-bold text-warn hover:bg-slate-700"
            >
              Fill Demo
            </button>
          </div>
          <form onSubmit={add} className={`${box} mt-2`}>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Who needs help
                <input
                  value={f.who}
                  onChange={set('who')}
                  className={field}
                  placeholder="Name / people count"
                />
              </label>
              <label>
                Contact phone
                <input value={f.phone} onChange={set('phone')} className={field} />
              </label>
            </div>

            <label>
              Where (landmark or road)
              <input
                value={f.where}
                onChange={set('where')}
                className={field}
                placeholder="e.g. Near Hubballi Bus Stand"
              />
            </label>

            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                placeholder="Search place for coordinates..."
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-navy"
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleFindPlace();
                  }
                }}
              />
              <button
                type="button"
                onClick={handleFindPlace}
                className="inline-flex items-center gap-1 rounded-lg bg-navy px-2.5 py-1.5 text-xs font-bold text-white"
              >
                <Search size={12} /> Find
              </button>
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-navy"
              >
                <LocateFixed size={12} /> GPS
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label>
                Type
                <select value={f.type} onChange={set('type')} className={field}>
                  {TYPES.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Urgency
                <select value={f.urgency} onChange={set('urgency')} className={field}>
                  {['High', 'Medium', 'Low'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Notes (optional)
              <textarea value={f.notes} onChange={set('notes')} rows="2" className={field} />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-alert py-3 font-bold text-white hover:brightness-110 disabled:opacity-50"
            >
              {submitting ? 'Saving & Sending...' : 'Save & send request'}
            </button>
            {msg && (
              <p role="status" className="mt-2 rounded bg-slate-100 p-2 text-xs font-semibold text-navy">
                {msg}
              </p>
            )}
          </form>

          {/* Live SOS Queue */}
          <div className="mt-6 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-lg font-black text-warn">
              <Siren size={18} /> Live SOS Queue ({liveSos.length})
            </h3>
            <button
              type="button"
              onClick={loadLiveSos}
              className="inline-flex items-center gap-1 rounded-lg bg-coal px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700"
            >
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
          <ul className="mt-2 space-y-2">
            {liveSos.length === 0 ? (
              <li className="rounded-xl bg-coal p-3 text-sm text-white/70">
                No live SOS requests loaded.
              </li>
            ) : (
              liveSos.slice(0, 5).map((sos) => (
                <li key={sos.id} className={box}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-black">
                      {sos.user_name} · {sos.phone_number}
                    </p>
                    <span className="rounded-full bg-alert/15 px-2 py-0.5 text-xs font-bold uppercase text-alert">
                      {sos.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm">{sos.message}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Coords: {sos.latitude}, {sos.longitude}
                  </p>
                </li>
              ))
            )}
          </ul>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">
              Local desk: {tickets.length} saved · {unsynced} pending sync
            </p>
            <button
              disabled={!online || !unsynced}
              onClick={syncPending}
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-bold text-navy disabled:opacity-40"
            >
              <CloudUpload size={16} />
              Sync now
            </button>
          </div>
          <ul className="mt-3 space-y-3">
            {tickets.length === 0 && (
              <li className="rounded-xl bg-coal p-4 text-sm text-white/70">
                No local requests yet. Saved requests stay on this device until synced.
              </li>
            )}
            {tickets.map((t) => (
              <li key={t.id} className={box}>
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-black">
                    {t.type} · {t.urgency}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      t.synced ? 'bg-safe text-white' : 'bg-warn text-navy'
                    }`}
                  >
                    {t.synced ? 'Synced to SOS API' : 'Saved on device'}
                  </span>
                </div>
                <p className="text-sm">
                  {t.who} · {t.where}
                </p>
                {t.notes && <p className="text-sm text-slate-600">{t.notes}</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
                  {t.status === 'Open' && (
                    <button
                      onClick={() => patch(t.id, { status: 'In progress' })}
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    >
                      Start
                    </button>
                  )}
                  {t.status !== 'Resolved' && (
                    <button
                      onClick={() => patch(t.id, { status: 'Resolved' })}
                      className="rounded-lg border border-slate-300 px-3 py-2"
                    >
                      Mark resolved
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
