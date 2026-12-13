import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, MapPin, Navigation, Siren, TriangleAlert } from 'lucide-react';
import hero from '../assets/flood-hero.jpg';

export default function Hero() {
  const [locationLabel, setLocationLabel] = useState(
    () => localStorage.getItem('sm-location-label') || 'Detecting location...'
  );

  useEffect(() => {
    const onUpdate = (e) => {
      if (e.detail) setLocationLabel(e.detail);
    };
    window.addEventListener('sm-location-updated', onUpdate);
    return () => window.removeEventListener('sm-location-updated', onUpdate);
  }, []);

  return (
    <section id="home" className="relative flex min-h-svh items-end overflow-hidden md:items-center">
      <img
        src={hero}
        alt="Illustration of a man climbing a ladder out of a flooded street in heavy rain"
        className="absolute inset-0 h-full w-full object-cover object-[55%_top]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/65 to-navy/25 md:bg-gradient-to-r md:from-navy/95 md:via-navy/65 md:to-transparent" />
      <div className="rise relative mx-auto w-full max-w-7xl px-5 pb-20 pt-28">
        <div className="max-w-2xl">
          <p className="mb-4 flex items-center gap-2 font-semibold text-warn">
            <MapPin size={18} />
            {locationLabel}
          </p>
          <h1 className="text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            WHEN FLOOD STRIKES, EVERY SECOND MATTERS.
          </h1>
          <p className="mt-4 text-lg text-white/90">
            Get instant help, find a flood-safe route to the nearest open shelter, or report a blocked road in seconds.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <Link
              to="/guidance"
              className="flex items-center justify-center gap-2 rounded-xl bg-alert px-5 py-4 text-lg font-black text-white shadow-xl shadow-alert/40 hover:brightness-110"
            >
              <Siren size={22} />
              SAVE ME (SOS)
            </Link>
            <Link
              to="/dashboard?tab=route"
              className="flex items-center justify-center gap-2 rounded-xl bg-safe px-5 py-4 text-base font-black text-white shadow-lg hover:brightness-110"
            >
              <Navigation size={20} />
              SAFE ROUTE
            </Link>
            <Link
              to="/dashboard?tab=report"
              className="flex items-center justify-center gap-2 rounded-xl bg-warn px-5 py-4 text-base font-black text-navy shadow-lg hover:brightness-110"
            >
              <TriangleAlert size={20} />
              REPORT FLOOD
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-white/80">
            <Link to="/#monitor" className="underline hover:text-warn">
              View live flood map & shelters ↓
            </Link>
            <Link to="/#contacts" className="underline hover:text-warn">
              Emergency phone numbers (112 / 101 / 108)
            </Link>
          </div>
        </div>
      </div>
      <Link
        to="/#monitor"
        aria-label="Scroll to flood monitoring"
        className="absolute bottom-5 left-1/2 -translate-x-1/2 animate-bounce"
      >
        <ChevronDown size={32} />
      </Link>
    </section>
  );
}
