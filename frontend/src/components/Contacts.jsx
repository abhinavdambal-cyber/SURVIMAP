import { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { contacts as defaultContacts } from '../data';
import { api } from '../services/api';

export default function Contacts() {
  const [liveContacts, setLiveContacts] = useState([]);

  useEffect(() => {
    api
      .getEmergencyContacts()
      .then((res) => setLiveContacts(res.data || []))
      .catch(() => {});
  }, []);

  const cards =
    liveContacts.length > 0
      ? liveContacts.map((c) => [c.name, c.phone_number, `${c.department} • ${c.location}`])
      : defaultContacts.map(([name, num]) => [name, num, '24/7 Emergency Helpline']);

  return (
    <section id="contacts" className="mx-auto max-w-7xl px-5 py-20">
      <h2 className="text-3xl font-black">Emergency contacts</h2>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {cards.map(([name, num, sub]) => (
          <div key={`${name}-${num}`} className="rounded-2xl border-t-4 border-alert bg-coal p-6 shadow-lg">
            <h3 className="font-semibold text-white/85">{name}</h3>
            <p className="mt-1 text-xs text-white/60">{sub}</p>
            <p className="my-3 text-5xl font-black">{num}</p>
            <a
              href={`tel:${num}`}
              className="flex items-center justify-center gap-2 rounded-xl bg-alert py-3 font-bold hover:brightness-110"
            >
              <Phone size={18} />
              Call {num}
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}
