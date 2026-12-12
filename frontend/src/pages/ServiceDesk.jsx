import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Phone, MessageSquare, Copy, Wifi, WifiOff, CloudUpload, Check } from 'lucide-react';
import useStored from '../useStored';
import { team as startTeam } from '../data';
import { api } from '../services/api';

const STATUS = {
  Available: 'bg-safe text-white',
  Busy: 'bg-warn text-navy',
  'Off duty': 'bg-slate-500 text-white',
};
const NEXT = { Available: 'Busy', Busy: 'Off duty', 'Off duty': 'Available' };
const TYPES = ['Medical help', 'Rescue needed', 'Food or water', 'Power hazard', 'Other'];
const field = 'mt-1 mb-3 block w-full rounded-lg border border-slate-300 p-2';
const box = 'rounded-xl bg-white p-4 text-navy shadow-sm';

export default function ServiceDesk() {
  const [team, setTeam] = useStored('sm-team', startTeam);
  const [tickets, setTickets] = useStored('sm-tickets', []);
  const [online, setOnline] = useState(navigator.onLine);
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState('');
  const [msg, setMsg] = useState('');
  const [f, setF] = useState({
    who: '',
    phone: '+91-9876543210',
    where: '',
    type: TYPES[0],
    urgency: 'High',
    notes: '',
    to: team[0]?.id,
  });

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
  const shown = team.filter((t) => (t.name + t.role).toLowerCase().includes(q.toLowerCase()));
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

  const add = async (e) => {
    e.preventDefault();
    if (!f.who.trim() || !f.where.trim()) {
      return setMsg('Please enter who needs help and where they are.');
    }

    let synced = false;
    if (online) {
      try {
        await api.createSos({
          user_name: f.who,
          phone_number: f.phone || '+91-0000000000',
          latitude: 12.9716,
          longitude: 77.5946,
          message: `[${f.type} | ${f.urgency}] ${f.where}. ${f.notes}`.trim(),
        });
        synced = true;
      } catch {
        synced = false;
      }
    }

    setTickets([{ ...f, id: Date.now(), status: 'Open', synced, at: Date.now() }, ...tickets]);
    setF({ ...f, who: '', where: '', notes: '' });
    setMsg(
      synced
        ? 'Request sent to SURVIMAP backend and saved locally.'
        : 'Saved on this device. You can call or text your team now, or sync when online.'
    );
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
          latitude: 12.9716,
          longitude: 77.5946,
          message: `[${t.type} | ${t.urgency}] ${t.where}. ${t.notes}`.trim(),
        });
        updated.push({ ...t, synced: true });
      } catch {
        updated.push(t);
      }
    }
    setTickets(updated);
  };

  const patch = (id, p) => setTickets(tickets.map((t) => (t.id === id ? { ...t, ...p } : t)));

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/" className="inline-flex items-center gap-2 text-white/75 hover:text-warn">
          <ArrowLeft size={18} />
          Home
        </Link>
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
        Calls and SMS use your phone network; help requests sync to the SURVIMAP SOS backend when online.
      </p>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <section aria-labelledby="team-h">
          <h2 id="team-h" className="text-xl font-black">
            Team directory
          </h2>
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
          <h2 id="req-h" className="text-xl font-black">
            Help requests
          </h2>
          <form onSubmit={add} className={`${box} mt-2`}>
            <label>
              Who needs help
              <input
                value={f.who}
                onChange={set('who')}
                className={field}
                placeholder="Name and number of people"
              />
            </label>
            <label>
              Contact phone
              <input value={f.phone} onChange={set('phone')} className={field} />
            </label>
            <label>
              Where (landmark or road)
              <input value={f.where} onChange={set('where')} className={field} />
            </label>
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
            <button className="w-full rounded-lg bg-alert py-3 font-bold text-white">
              Save & send request
            </button>
            <p role="status" className="mt-2 text-sm">
              {msg}
            </p>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">
              {tickets.length} saved · {unsynced} not sent to server
            </p>
            <button
              disabled={!online || !unsynced}
              onClick={syncPending}
              className="flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-bold text-navy disabled:opacity-40"
            >
              <CloudUpload size={16} />
              Sync now
            </button>
          </div>
          <ul className="mt-3 space-y-3">
            {tickets.length === 0 && (
              <li className="rounded-xl bg-coal p-4">
                No requests yet. Saved requests stay on this device until synced.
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
