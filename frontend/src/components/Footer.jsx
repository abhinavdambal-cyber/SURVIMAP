import { Link } from 'react-router-dom'
import { links, contacts } from '../data'

export default function Footer() {
  return (
    <footer id="about" className="bg-[#06101e] px-5 py-12">
      <div className="mx-auto grid max-w-7xl gap-8 md:grid-cols-3">
        <div>
          <p className="text-xl font-black">SURVIE<span className="text-alert">MAP</span></p>
          <p className="mt-2 text-white/70">A flood safety and emergency guidance project for Hubballi, Karnataka. It is not an official government service.</p>
        </div>
        <div><h3 className="font-bold">Useful links</h3>
          {[...links, ['Emergency Guidance'], ['Service Desk', '/servicedesk']].map(([label, id]) => <Link key={label} to={id ? (id.startsWith('/') ? id : `/#${id}`) : '/guidance'} className="mt-1 block text-white/70 hover:text-warn">{label}</Link>)}
        </div>
        <div><h3 className="font-bold">Emergency contacts</h3>
          {contacts.map(([n, num]) => <a key={num} href={`tel:${num}`} className="mt-1 block text-white/70 hover:text-warn">{n}: {num}</a>)}
        </div>
      </div>
    </footer>
  )
}
