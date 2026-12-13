import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  MessageSquare,
  Copy,
  Wifi,
  WifiOff,
  Check,
  UserPlus,
  Trash2,
  ShieldCheck,
  Backpack,
  Share2,
} from 'lucide-react';
import useStored from '../useStored';
import { api } from '../services/api';

const DEFAULT_KIT = [
  { id: 'k1', label: 'Drinking water (3+ liters per person)', done: false },
  { id: 'k2', label: 'Charged power bank & phone cables', done: false },
  { id: 'k3', label: 'Torch / flashlight & spare batteries', done: false },
  { id: 'k4', label: 'First-aid kit & essential medicines', done: false },
  { id: 'k5', label: 'ID & documents in waterproof bag', done: false },
  { id: 'k6', label: 'Whistle & dry emergency food/snacks', done: false },
];

const box = 'rounded-xl bg-white p-4 text-navy shadow-sm';

export default function ServiceDesk() {
  const [people, setPeople] = useStored('sm-extra-people', []);
  const [kit, setKit] = useStored('sm-emergency-kit', DEFAULT_KIT);
  const [helplines, setHelplines] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [copied, setCopied] = useState('');
  const [checkInMsg, setCheckInMsg] = useState('');
  const [newPerson, setNewPerson] = useState({ name: '', role: '', phone: '' });

  useEffect(() => {
    api
      .getEmergencyContacts()
      .then((res) => setHelplines(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const u = () => setOnline(navigator.onLine);
    addEventListener('online', u);
    addEventListener('offline', u);
    return () => {
      removeEventListener('online', u);
      removeEventListener('offline', u);
    };
  }, []);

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
        role: newPerson.role.trim() || 'Family / Contact',
        phone: newPerson.phone.trim(),
      },
      ...people,
    ]);
    setNewPerson({ name: '', role: '', phone: '' });
  };

  const removePerson = (id) => setPeople(people.filter((p) => p.id !== id));

  const toggleKit = (id) =>
    setKit(kit.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));

  const kitDone = kit.filter((k) => k.done).length;
  const locationLabel = localStorage.getItem('sm-location-label') || 'my current area';
  const safeText = `SURVIMAP Safety Check-In: I am safe at ${locationLabel}.`;

  const handleShareSafe = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'SURVIMAP Safety Check-In', text: safeText });
        setCheckInMsg('Safety status shared!');
        return;
      } catch {
        /* fallback to copy */
      }
    }
    await copy(safeText);
    setCheckInMsg('Safety message copied! Paste it in WhatsApp or SMS.');
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex gap-4">
          <Link to="/" className="inline-flex items-center gap-2 text-white/75 hover:text-warn">
            <ArrowLeft size={18} />
            Home
          </Link>
          <Link to="/dashboard" className="font-bold text-warn">
            Safe Route Map →
          </Link>
        </span>
        <span
          className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold ${
            online ? 'bg-safe' : 'bg-warn text-navy'
          }`}
        >
          {online ? <Wifi size={16} /> : <WifiOff size={16} />}
          {online ? 'Online' : 'Offline: everything here still works'}
        </span>
      </div>

      <h1 className="mt-3 text-3xl font-black">Personal Safety Desk</h1>
      <p className="text-sm text-warn">
        Keep your family contacts ready, share an "I Am Safe" check-in, and track your emergency kit.
      </p>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.15fr]">
        {/* Left: Add More People */}
        <section aria-labelledby="people-h">
          <h2 id="people-h" className="flex items-center gap-2 text-xl font-black">
            <UserPlus size={20} className="text-warn" /> Add More People
          </h2>
          <form onSubmit={addPerson} className={`${box} mt-2 mb-4`}>
            <p className="mb-2 text-xs font-bold text-slate-600">
              Add family members, friends, or neighbors for 1-tap Call / SMS:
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
                  placeholder="Relation (e.g. Mom, Neighbor)"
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
                No people added yet. Use the form above to add your emergency contacts.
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
                      href={`sms:${p.phone}?body=${encodeURIComponent(safeText)}`}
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

        {/* Right: User Safety Check-In + Emergency Kit Checklist + Helplines */}
        <section className="space-y-5">
          <div className={box}>
            <h2 className="flex items-center gap-2 text-lg font-black text-green-700">
              <ShieldCheck size={20} /> "I Am Safe" Family Check-In
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Share your current status ({locationLabel}) in one tap so your family knows you are safe.
            </p>
            <button
              type="button"
              onClick={handleShareSafe}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-safe py-3 text-sm font-black text-white hover:brightness-110"
            >
              <Share2 size={16} /> Share "I Am Safe" Status
            </button>
            {people.length > 0 && (
              <a
                href={`sms:${people.map((p) => p.phone).join(',')}?body=${encodeURIComponent(safeText)}`}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-navy py-2.5 text-xs font-bold text-white hover:brightness-110"
              >
                <MessageSquare size={15} /> Send Safe SMS to Added Contacts (No Internet)
              </a>
            )}
            {checkInMsg && (
              <p role="status" className="mt-2 rounded bg-slate-100 p-2 text-xs font-semibold text-navy">
                {checkInMsg}
              </p>
            )}
          </div>

          <div className={box}>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-black">
                <Backpack size={20} className="text-amber-600" /> Emergency Survival Kit
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold">
                {kitDone} / {kit.length} ready
              </span>
            </div>
            <progress
              className="mt-2 h-2 w-full"
              max={kit.length}
              value={kitDone}
              aria-label="Emergency kit readiness"
            />
            <ul className="mt-3 space-y-2">
              {kit.map((item) => (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 p-2.5 text-sm hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() => toggleKit(item.id)}
                      className="size-4 accent-safe"
                    />
                    <span className={item.done ? 'line-through text-slate-400' : 'font-medium'}>
                      {item.label}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          {helplines.length > 0 && (
            <div className={box}>
              <h2 className="text-lg font-black">Official Emergency Helplines</h2>
              <div className="mt-2 space-y-2">
                {helplines.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-sm"
                  >
                    <div>
                      <p className="font-bold">{c.name}</p>
                      <p className="text-xs text-slate-600">
                        {c.department} · {c.location}
                      </p>
                    </div>
                    <a
                      href={`tel:${c.phone_number}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-alert px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Phone size={13} /> {c.phone_number}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
