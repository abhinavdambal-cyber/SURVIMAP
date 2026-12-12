import { MapPinned, Siren, ShieldCheck, CloudRain, TriangleAlert, Backpack, Waves, House, ClipboardCheck } from 'lucide-react'

const steps = [[MapPinned,'Check your area','See the risk level and shelter for your zone.'],[Siren,'Press SAVE ME','Open emergency guidance in one tap.'],[ShieldCheck,'Follow safety instructions','Act on clear steps and call for help.']]
const cards = [
  [CloudRain,'Understanding floods','Heavy rain can overflow drains, nalas and lakes. Low-lying streets and underpasses fill first.'],
  [TriangleAlert,'Warning signs','Long heavy rain, fast-rising water, blocked drains, and muddy or debris-filled flow.'],
  [Backpack,'Before a flood','Keep documents, medicines, water, a torch and a power bank in one waterproof bag.'],
  [Waves,'During a flood','Go to higher ground. Never walk or drive through flowing water. Stay away from power lines.'],
  [House,'After a flood','Return only when told it is safe. Boil or treat water. Have wiring checked before use.'],
  [ClipboardCheck,'Emergency preparedness','Agree on a family meeting point, save emergency numbers and learn your route to shelter.'],
]

export default function Info() {
  return (<>
    <section id="how" className="bg-coal px-5 py-20">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-3xl font-black">How SurvieMap works</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {steps.map(([Icon, title, text], i) => (
            <li key={title} className="border-t-2 border-warn pt-5">
              <div className="flex justify-between"><span className="text-4xl font-black text-warn">0{i + 1}</span><Icon size={32} /></div>
              <h3 className="mt-3 text-xl font-bold">{title}</h3><p className="text-white/70">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
    <section id="info" className="bg-slate-100 px-5 py-20 text-navy">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-3xl font-black">Flood awareness</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(([Icon, title, text]) => (
            <article key={title} className="rounded-2xl bg-white p-6 shadow-sm">
              <Icon className="text-alert" /><h3 className="mt-3 text-lg font-bold">{title}</h3><p className="mt-1 text-slate-600">{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  </>)
}
