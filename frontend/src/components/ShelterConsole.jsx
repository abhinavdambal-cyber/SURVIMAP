import { useState } from 'react';
import { api } from '../services/api';

const field = 'mt-1 block w-full rounded-lg border border-slate-300 p-2 text-navy';
const stepBtn = 'mt-1 rounded-lg border border-slate-300 px-4 text-xl font-bold disabled:opacity-40';

export default function ShelterConsole({ shelters, emergencyContacts = [], onRefresh }) {
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [newShelter, setNewShelter] = useState({
    name: '',
    address: '',
    latitude: '12.9770',
    longitude: '77.5990',
    capacity: '200',
    available_capacity: '200',
    contact_number: '',
    facilities: 'Drinking Water, First Aid, Power Backup',
  });

  async function patchShelter(id, updates, label) {
    setBusyId(id);
    setError('');
    setMessage('');
    try {
      await api.updateShelter(id, updates);
      setMessage(label);
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateShelter(e) {
    e.preventDefault();
    setBusyId('create');
    setError('');
    setMessage('');
    try {
      await api.createShelter({
        name: newShelter.name,
        address: newShelter.address,
        latitude: Number(newShelter.latitude),
        longitude: Number(newShelter.longitude),
        capacity: Number(newShelter.capacity),
        available_capacity: Number(newShelter.available_capacity),
        contact_number: newShelter.contact_number,
        facilities: newShelter.facilities,
      });
      setMessage('New shelter created in Supabase.');
      setNewShelter((prev) => ({ ...prev, name: '', address: '', contact_number: '' }));
      await onRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-white/80">
        Update available beds, shelter status, or add new relief centers below.
      </p>

      {message && <p className="rounded-lg bg-safe px-4 py-2 text-sm font-bold text-white">{message}</p>}
      {error && <p className="rounded-lg bg-alert px-4 py-2 text-sm font-bold text-white">{error}</p>}

      <div className="grid gap-4 md:grid-cols-3">
        {shelters.map((s) => {
          const isBusy = busyId === s.id;
          return (
            <div key={s.id} className="rounded-xl bg-white p-4 text-navy shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-black">{s.name}</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                    s.status === 'open'
                      ? 'bg-safe/20 text-green-800'
                      : s.status === 'full'
                        ? 'bg-warn/30 text-amber-900'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {s.status}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{s.address}</p>
              <p className="mt-1 text-[11px] font-medium text-slate-600">
                Facilities: {s.facilities || 'Drinking Water, First Aid'}
              </p>
              <p className={`mt-2 font-bold ${s.available_capacity > 0 ? 'text-green-700' : 'text-red-700'}`}>
                {s.available_capacity} of {s.capacity} beds free (
                {s.capacity > 0 ? Math.round(((s.capacity - s.available_capacity) / s.capacity) * 100) : 0}% occupied)
              </p>
              <progress
                className="h-2 w-full"
                max={Math.max(1, s.capacity)}
                value={Math.max(0, s.capacity - s.available_capacity)}
                aria-label={`${s.name} occupancy`}
              />

              <label className="mt-3 block text-sm font-semibold">Adjust available beds</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={stepBtn}
                  disabled={isBusy || s.available_capacity <= 0}
                  onClick={() =>
                    patchShelter(
                      s.id,
                      { available_capacity: s.available_capacity - 1 },
                      `Updated available beds for ${s.name}.`
                    )
                  }
                >
                  −
                </button>
                <input
                  type="number"
                  readOnly
                  className={field}
                  value={s.available_capacity}
                />
                <button
                  type="button"
                  className={stepBtn}
                  disabled={isBusy || s.available_capacity >= s.capacity}
                  onClick={() =>
                    patchShelter(
                      s.id,
                      { available_capacity: s.available_capacity + 1 },
                      `Updated available beds for ${s.name}.`
                    )
                  }
                >
                  +
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {['open', 'full', 'closed'].map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    disabled={isBusy || s.status === nextStatus}
                    onClick={() =>
                      patchShelter(s.id, { status: nextStatus }, `Marked ${s.name} as ${nextStatus}.`)
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold uppercase disabled:opacity-40"
                  >
                    {nextStatus}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleCreateShelter} className="rounded-xl bg-white p-5 text-navy shadow-sm">
        <h3 className="text-lg font-black">Add a new relief shelter</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-semibold">
            Name
            <input
              required
              className={field}
              placeholder="Ward 4 Community Hall"
              value={newShelter.name}
              onChange={(e) => setNewShelter({ ...newShelter, name: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold">
            Address
            <input
              required
              className={field}
              placeholder="22 Park Road"
              value={newShelter.address}
              onChange={(e) => setNewShelter({ ...newShelter, address: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold">
            Contact phone
            <input
              className={field}
              placeholder="+91-80-2222-1003"
              value={newShelter.contact_number}
              onChange={(e) => setNewShelter({ ...newShelter, contact_number: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold sm:col-span-2 lg:col-span-3">
            Facilities (comma-separated)
            <input
              className={field}
              placeholder="Drinking Water, Medical Kit, Generator, Food"
              value={newShelter.facilities}
              onChange={(e) => setNewShelter({ ...newShelter, facilities: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold">
            Latitude
            <input
              required
              type="number"
              step="any"
              className={field}
              value={newShelter.latitude}
              onChange={(e) => setNewShelter({ ...newShelter, latitude: e.target.value })}
            />
          </label>
          <label className="text-sm font-semibold">
            Longitude
            <input
              required
              type="number"
              step="any"
              className={field}
              value={newShelter.longitude}
              onChange={(e) => setNewShelter({ ...newShelter, longitude: e.target.value })}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm font-semibold">
              Capacity
              <input
                required
                type="number"
                min="0"
                className={field}
                value={newShelter.capacity}
                onChange={(e) => setNewShelter({ ...newShelter, capacity: e.target.value })}
              />
            </label>
            <label className="text-sm font-semibold">
              Available
              <input
                required
                type="number"
                min="0"
                className={field}
                value={newShelter.available_capacity}
                onChange={(e) =>
                  setNewShelter({ ...newShelter, available_capacity: e.target.value })
                }
              />
            </label>
          </div>
        </div>
        <button
          type="submit"
          disabled={busyId === 'create'}
          className="mt-4 rounded-lg bg-navy px-5 py-2.5 font-bold text-white disabled:opacity-50"
        >
          {busyId === 'create' ? 'Saving...' : 'Create shelter'}
        </button>
      </form>

      {emergencyContacts.length > 0 && (
        <div className="rounded-xl bg-coal p-4">
          <h3 className="font-bold">Emergency helpline directory</h3>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            {emergencyContacts.map((c) => (
              <a key={c.id} href={`tel:${c.phone_number}`} className="underline hover:text-warn">
                {c.name} ({c.department}): {c.phone_number}
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
