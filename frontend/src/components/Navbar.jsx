import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, Menu, X } from 'lucide-react'
import { links } from '../data'

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [solid, setSolid] = useState(false)
  const [locationLabel, setLocationLabel] = useState(
    () => localStorage.getItem('sm-location-label') || 'Locating...'
  );

  useEffect(() => {
    const onUpdate = (e) => {
      if (e.detail) setLocationLabel(e.detail);
    };
    window.addEventListener('sm-location-updated', onUpdate);
    return () => window.removeEventListener('sm-location-updated', onUpdate);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-colors ${solid || open ? 'bg-navy/95 shadow-lg' : ''}`}>
      <a href="#monitor" className="skip">Skip to flood monitor</a>
      <nav className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4">
        <Link to="/#home" className="text-xl font-black tracking-tight shrink-0">
          SURVIE<span className="text-alert">MAP</span>
        </Link>
        <div
          className={`${
            open ? 'flex' : 'hidden'
          } absolute inset-x-0 top-full max-h-[80svh] overflow-y-auto flex-col gap-1 bg-navy p-5 lg:static lg:flex lg:max-h-none lg:overflow-visible lg:flex-row lg:items-center lg:gap-5 lg:bg-transparent lg:p-0`}
        >
          {links.map(([label, id]) => (
            <Link
              key={id}
              to={`/#${id}`}
              onClick={() => setOpen(false)}
              className="py-2 text-base font-medium text-white/85 hover:text-warn whitespace-nowrap lg:py-0 lg:text-sm"
            >
              {label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/servicedesk"
            onClick={() => setOpen(false)}
            className="rounded-lg border border-warn/60 px-2.5 py-1.5 text-xs font-bold text-warn hover:bg-warn hover:text-navy sm:text-sm"
          >
            Service Desk
          </Link>
          <Link
            to="/dashboard"
            onClick={() => setOpen(false)}
            className="rounded-lg bg-warn px-3 py-1.5 text-xs font-bold text-navy hover:brightness-110 sm:text-sm"
          >
            Dashboard
          </Link>
          <span className="hidden max-w-[140px] truncate items-center gap-1 text-xs text-white/85 md:flex">
            <MapPin size={14} className="shrink-0 text-alert" />
            <span className="truncate">{locationLabel}</span>
          </span>
          <button
            className="lg:hidden"
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
            aria-expanded={open}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </nav>
    </header>
  );
}
