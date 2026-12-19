import { motion, useScroll, useTransform } from 'framer-motion'
import { Bot, Wallet, CalendarRange, CheckCircle2, ShieldAlert, ArrowRight } from 'lucide-react'

const Umbrella = ({ x, s = 1 }: { x: number; s?: number }) => (
  <g transform={`translate(${x} 0) scale(${s})`}>
    <line x1="0" y1="-60" x2="0" y2="30" stroke="#241E1A" strokeWidth="3" />
    <path d="M-70 -55 Q0 -110 70 -55 Z" fill="#FBF9F5" />
    <rect x="-34" y="26" width="68" height="8" fill="#6b4f3a" />
  </g>
)

const float = (d: number) => ({ animate: { y: [0, -9, 0] }, transition: { duration: d, repeat: Infinity, ease: 'easeInOut' } })

export default function Landing({ onStart }: { onStart: () => void }) {
  const { scrollY } = useScroll()
  const sky = useTransform(scrollY, [0, 700], [0, 140])
  const cards = useTransform(scrollY, [0, 700], [0, -70])
  const agents = [
    ['Orchestrator', 'Validates structured specs, coordinates specialist agents, and audits cross-plan conflicts.'],
    ['Event Planning', 'Builds tasks, milestones, department owners, priorities, and dependency chains.'],
    ['Budget Intelligence', 'Allocates funds across categories, protects contingency, and monitors spending variance.'],
    ['Scheduling', 'Creates day-by-day timelines with venues and detects overlapping sessions.'],
    ['Risk & What-If', 'Maps threats to tasks and simulates attendee surges or budget cuts before commitment.'],
  ]
  return (
    <div>
      <section className="relative min-h-screen overflow-hidden bg-espresso text-paper">
        <motion.div style={{ y: sky }} className="absolute inset-0" aria-hidden>
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#1f7f8a 0%,#6fa9a8 38%,#d9ccb8 62%,#b8a98f 100%)' }} />
          <div className="drift absolute -left-20 top-10 h-52 w-[55%] rounded-full bg-cream/70 blur-3xl" />
          <div className="drift absolute right-0 top-32 h-44 w-[45%] rounded-full bg-paper/60 blur-3xl" style={{ animationDuration: '36s' }} />
          <svg className="absolute bottom-0 w-full" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice">
            <g fill="#3f5a2e">{[80, 220, 380, 560, 740, 930, 1110, 1290].map((x, i) => <ellipse key={x} cx={x} cy={120 + (i % 3) * 14} rx={80} ry={70} />)}</g>
            <rect y="170" width="1440" height="20" fill="#d9ccb8" />
            <rect y="190" width="1440" height="230" fill="#12858F" />
            <rect y="190" width="1440" height="230" fill="url(#w)" className="shimmer" />
            <defs><linearGradient id="w" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".35" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
            <g transform="translate(0 160)"><Umbrella x={300} /><Umbrella x={720} s={1.15} /><Umbrella x={1120} /></g>
          </svg>
          <div className="absolute inset-0 bg-espresso/55" />
        </motion.div>

        <nav className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
          <div>
            <span className="font-display text-xl font-semibold">EventPilot AI</span>
            <span className="ml-3 hidden rounded-full border border-paper/30 px-2.5 py-0.5 text-xs text-paper/80 sm:inline-block">Local Ollama · Qwen 2.5 3B</span>
          </div>
          <a href="#how" className="text-sm text-paper/80 hover:text-paper">Architecture</a>
        </nav>

        <div className="relative z-10 mx-auto grid max-w-7xl gap-10 px-6 pb-24 pt-16 lg:grid-cols-[1.1fr_.9fr] lg:pt-24">
          <div>
            <motion.h1 initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .9, ease: [.2, .7, .2, 1] }}
              className="text-5xl font-extrabold leading-[1.04] sm:text-6xl">From Event Planning to Event Execution.</motion.h1>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4, duration: .8 }}
              className="mt-6 max-w-lg text-lg text-paper/85">An AI-powered event operations platform with coordinated LangGraph agents, financial intelligence, task tracking, and what-if simulation.</motion.p>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .7 }} className="mt-9 flex flex-wrap gap-4">
              <button onClick={onStart} className="group flex items-center gap-2 rounded-full bg-lagoon px-7 py-3.5 font-medium text-paper shadow-lg transition hover:bg-lagoon-deep">
                Launch Workspace <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></button>
              <a href="#how" className="rounded-full border border-paper/50 px-7 py-3.5 font-medium transition hover:bg-paper/10">Explore Platform</a>
            </motion.div>
          </div>

          <motion.div style={{ y: cards }} className="relative hidden h-[460px] lg:block" aria-hidden>
            <motion.div {...float(6)} className="glass absolute left-0 top-0 w-60 rounded-2xl p-4 text-espresso">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium"><Bot className="h-4 w-4 text-lagoon" />Parallel Agents</div>
              {['Planning Blueprint', 'Budget & Schedule', 'Risk Matrix'].map((t, i) => <div key={t} className="flex items-center gap-2 py-0.5 text-xs"><span className={`h-2 w-2 rounded-full ${i < 2 ? 'bg-palm' : 'animate-pulse bg-lagoon'}`} />{t}</div>)}
            </motion.div>
            <motion.div {...float(7.5)} className="glass absolute right-0 top-10 w-56 rounded-2xl p-4 text-espresso">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium"><Wallet className="h-4 w-4 text-lagoon" />Budget Intelligence</div>
              {[['Venue', 90, 'bg-lagoon'], ['Catering', 70, 'bg-palm'], ['Tech', 45, 'bg-terra']].map(([n, w, c]: any) => <div key={n} className="mb-1.5"><div className="h-1.5 rounded bg-sand/60"><div className={`h-1.5 rounded ${c}`} style={{ width: w + '%' }} /></div></div>)}
            </motion.div>
            <motion.div {...float(8)} className="glass absolute left-10 top-48 w-64 rounded-2xl p-4 text-espresso">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium"><CalendarRange className="h-4 w-4 text-lagoon" />Hackathon Day 1</div>
              {['08:30 Registration', '10:15 Opening Keynote', '11:00 Track Kickoff'].map(t => <div key={t} className="border-l-2 border-lagoon pl-2 text-xs leading-6">{t}</div>)}
            </motion.div>
            <motion.div {...float(6.5)} className="glass absolute right-6 top-60 w-48 rounded-2xl p-4 text-espresso">
              <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="h-4 w-4 text-palm" />Execution</div>
              <div className="mt-2 font-display text-3xl font-semibold">12 Tasks</div><div className="text-xs text-espresso/60">Kanban + dependencies</div>
            </motion.div>
            <motion.div {...float(7)} className="glass absolute bottom-0 left-24 w-64 rounded-2xl p-4 text-espresso">
              <div className="flex items-center gap-2 text-sm font-medium"><ShieldAlert className="h-4 w-4 text-terra" />What-If Simulator</div>
              <div className="mt-1 text-xs">+100 attendees: ₹67,800 impact previewed before commit</div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-6 py-24">
        <h2 className="max-w-2xl text-4xl font-semibold">Coordinated multi-agent event operations</h2>
        <p className="mt-3 max-w-xl text-espresso/70">Structured 7-step specifications feed a parallelized LangGraph workflow running locally on Ollama, paired with deterministic financial and scenario engines.</p>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl bg-sand md:grid-cols-5">
          {agents.map(([t, d], i) => (
            <motion.li key={t} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .08 }}
              className={`p-6 ${i === 0 ? 'bg-espresso text-paper' : 'bg-paper'}`}>
              <h3 className="text-lg font-semibold">{t}</h3><p className={`mt-2 text-sm ${i === 0 ? 'text-paper/75' : 'text-espresso/70'}`}>{d}</p>
            </motion.li>))}
        </ol>
        <button onClick={onStart} className="mt-12 rounded-full bg-lagoon px-7 py-3.5 font-medium text-paper transition hover:bg-lagoon-deep">Open EventPilot Workspace</button>
      </section>
    </div>
  )
}
