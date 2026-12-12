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
} from 'lucide-react';
import useStored from '../useStored';
import { team as startTeam } from '../data';
import { api } from '../services/api';
import {
  getBrowserLocation,
  getApproximateIpLocation,
  searchPlaceCoordinates,
} from '../utils/geolocation';

const STATUS = {
  Available: 'bg-safe text-white',
  Busy: 'bg-warn text-navy',
  'Off duty': 'bg-slate-500 text-white',
};
const NEXT = { Available: 'Busy', Busy: 'Off duty', 'Off duty': 'Available' };
const TYPES = ['Medical help', 'Rescue needed', 'Food or water', 'Power hazard', 'Other'];
const field = 'mt-1 mb-3 block w-full rounded-lg border border-slate-300 p-2 text-sm text-navy';
const box = 'rounded-xl bg-white p-4 text-navy shadow-sm';

export default function ServiceDesk() {
  const [team, setTeam] = useStored('sm-team', startTeam);
  const [tickets, setTickets] = useStored('sm-tickets', []);
  const [liveSos, setLiveSos] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [copied, setCopied] = useState('');
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [newMember, setNewMember] = useState({ name: '', role: '', phone: '' });
  const [f, setF] = useState({
    who: '',
    phone: '+91-9876543210',
    where: '',
    latitude: '12.9716',
    longitude: '77.5946',
    type: TYPES[0],
    urgency: 'High',
    notes: '',
    to: team[0]?.id,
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
  const who = (id) => team.find((t) => t.id === id);

  const shown = team.filter((t) => {
    const matchesText = (t.name + t.role).toLowerCase().includes(q.toLowerCase());
    const matchesStatus = statusFilter === 'All' || t.status === statusFilter;
    return matchesText && matchesStatus;
  });

  const availableCount = team.filter((t) => t.status === 'Available').length;
  const unsynced = tickets.filter((t) => !t.synced).length;
  const smsBody = (t) =>
    `SurvieMap help request: ${t.type}, urgency ${t.urgency}. Who: ${t.who}. Where: ${t.where}. ${t.notes}`.trim();

  const copy = async (num) => {
    try {
      await navigator.clipboard.writeText(num);
    } catch {
      /* clipboard blocked */
    }
    setCopied(num);
    setTimeout(() => setCopied(''), 1500);
  };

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
        ? 'Request saved to Supabase SOS queue and local device.'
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

  const addTeammate = (e) => {
    e.preventDefault();
    if (!newMember.name.trim() || !newMember.phone.trim()) return;
    setTeam([
      {
        id: `t-${Date.now()}`,
        name: newMember.name.trim(),
        role: newMember.role.trim() || 'Responder',
        phone: newMember.phone.trim(),
        status: 'Available',
      },
      ...team,
    ]);
    setNewMember({ name: '', role: '', phone: '' });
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
        Dispatch responders, call/SMS offline, and view live SOS alerts synced with Supabase.
      </p>

      {/* Quick Summary Bar */}
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-coal p-3">
          <p className="text-xs text-white/70">Available Responders</p>
          <p className="text-2xl font-black text-safe">
            {availableCount} / {team.length}
          </p>
        </div>
        <div className="rounded-xl bg-coal p-3">
          <p className="text-xs text-white/70">Live Supabase SOS</p>
          <p className="text-2xl font-black text-alert">{liveSos.length}</p>
        </div>
        <div className="rounded-xl bg-coal p-3">
          <p className="text-xs text-white/70">Pending Local Sync</p>
          <p className="text-2xl font-black text-warn">{unsynced}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        <section aria-labelledby="team-h">
          <h2 id="team-h" className="text-xl font-black">
            Team directory
          </h2>
          <form onSubmit={addTeammate} className={`${box} mt-2 mb-3`}>
            <p className="mb-2 text-xs font-black uppercase text-slate-600">+ Add Teammate for Demo</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                required
                placeholder="Name"
                className="rounded-lg border border-slate-300 p-2 text-sm text-navy"
                value={newMember.name}
                onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
              />
              <input
                placeholder="Role (e.g. Rescue)"
                className="rounded-lg border border-slate-300 p-2 text-sm text-navy"
                value={newMember.role}
                onChange={(e) => setNewMember({ ...newMember, role: e.target.value })}
              />
              <input
                required
                placeholder="+91-98..."
                className="rounded-lg border border-slate-300 p-2 text-sm text-navy"
                value={newMember.phone}
                onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
              />
            </div>
            <button
              type="submit"
              className="mt-2 w-full rounded-lg bg-navy py-2 text-xs font-bold text-white hover:brightness-110"
            >
              Add Teammate
            </button>
          </form>
          <label className="mt-2 block text-sm">
            Search by name or role
            <input
              id="team-search"
              name="team-search"
              placeholder="Type a name or role..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className={`${field} bg-white text-navy`}
            />
          </label>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {['All', 'Available', 'Busy', 'Off duty'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1 text-xs font-bold ${
                  statusFilter === st ? 'bg-warn text-navy' : 'bg-coal text-white/80'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <ul className="space-y-3">
            {shown.length === 0 && (
              <li className="rounded-xl bg-coal p-4">No team member matches “{q}”.</li>
            )}
            {shown.map((t) => (
              <li key={t.id} className={box}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-black">{t.name}</p>
                    <p className="text-sm text-slate-600">
                      {t.role} · {t.phone}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      setTeam(team.map((x) => (x.id === t.id ? { ...x, status: NEXT[x.status] } : x)))
                    }
                    className={`rounded-full px-3 py-1 text-sm font-bold ${STATUS[t.status]}`}
                  >
                    {t.status}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-sm font-bold">
                  <a
                    href={`tel:${t.phone}`}
                    className="flex items-center justify-center gap-1 rounded-lg bg-alert py-2 text-white"
                  >
                    <Phone size={16} />
                    Call
                  </a>
                  <a
                    href={`sms:${t.phone}?body=${encodeURIComponent('SurvieMap service desk: please call me back.')}`}
                    className="flex items-center justify-center gap-1 rounded-lg bg-navy py-2 text-white"
                  >
                    <MessageSquare size={16} />
                    SMS
                  </a>
                  <button
                    onClick={() => copy(t.phone)}
                    className="flex items-center justify-center gap-1 rounded-lg border border-slate-300 py-2"
                  >
                    {copied === t.phone ? <Check size={16} /> : <Copy size={16} />}
                    {copied === t.phone ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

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
              Assign to
              <select value={f.to} onChange={set('to')} className={field}>
                {team.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.status})
                  </option>
                ))}
              </select>
            </label>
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

          {/* Live SOS Queue from Supabase */}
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
                No live SOS requests in Supabase yet.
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
                <p className="mt-1 text-sm">
                  Assigned to <b>{who(t.to)?.name ?? 'Unassigned'}</b> · Status <b>{t.status}</b> ·{' '}
                  {new Date(t.at).toLocaleTimeString()}
                </p>
                <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
                  {who(t.to) && (
                    <a
                      href={`sms:${who(t.to).phone}?body=${encodeURIComponent(smsBody(t))}`}
                      className="rounded-lg bg-navy px-3 py-2 text-white"
                    >
                      Text details to {who(t.to).name.split(' ')[0]}
                    </a>
                  )}
                  {who(t.to) && (
                    <a
                      href={`tel:${who(t.to).phone}`}
                      className="rounded-lg bg-alert px-3 py-2 text-white"
                    >
                      Call
                    </a>
                  )}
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
