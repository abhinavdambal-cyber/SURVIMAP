import { Link } from 'react-router-dom'
import { ChevronDown, MapPin, Siren } from 'lucide-react'
import hero from '../assets/flood-hero.png'

export default function Hero() {
  return (
    <section id="home" className="relative flex min-h-svh items-end overflow-hidden md:items-center">
      <img src={hero} alt="Illustration of a man climbing a ladder out of a flooded street in heavy rain" className="absolute inset-0 h-full w-full object-cover object-[55%_top]" />
      <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/55 to-navy/20 md:bg-gradient-to-r md:from-navy/95 md:via-navy/55 md:to-transparent" />
      <div className="rise relative mx-auto w-full max-w-7xl px-5 pb-24 pt-28">
        <div className="max-w-xl">
          <p className="mb-4 flex items-center gap-2 font-semibold text-warn"><MapPin size={18} />Hubballi, Karnataka, India</p>
          <h1 className="text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">WHEN FLOOD STRIKES, EVERY SECOND MATTERS.</h1>
          <p className="mt-5 text-lg text-white/85">Stay alert. Stay prepared. Stay safe. Your safety starts with the right information.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/guidance" className="flex items-center justify-center gap-3 rounded-xl bg-alert px-10 py-4 text-xl font-black shadow-xl shadow-alert/40 hover:brightness-110"><Siren />SAVE ME</Link>
            <Link to="/#monitor" className="rounded-xl border border-white/50 px-8 py-4 text-center font-semibold backdrop-blur hover:bg-white/10">EXPLORE SAFETY</Link>
          </div>
        </div>
      </div>
      <Link to="/#monitor" aria-label="Scroll to flood monitoring" className="absolute bottom-5 left-1/2 -translate-x-1/2 animate-bounce"><ChevronDown size={32} /></Link>
    </section>
  )
}
