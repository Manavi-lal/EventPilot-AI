import { useEffect, useState, useCallback } from 'react'
import {
  LayoutDashboard,
  PlusCircle,
  FolderOpen,
  FileText,
  ListChecks,
  Wallet,
  CalendarRange,
  Users,
  ShieldAlert,
  SlidersHorizontal,
  BarChart3,
  Settings as Cog,
  Menu,
  X,
  Cpu,
} from 'lucide-react'
import { j, send } from './api'
import { EventRecord } from './types'
import OverviewPage from './pages/OverviewPage'
import CreateWizardPage from './pages/CreateWizardPage'
import EventsPage from './pages/EventsPage'
import BlueprintPage from './pages/BlueprintPage'
import TasksPage from './pages/TasksPage'
import BudgetPage from './pages/BudgetPage'
import SchedulePage from './pages/SchedulePage'
import TeamPage from './pages/TeamPage'
import RisksPage from './pages/RisksPage'
import SimulatorPage from './pages/SimulatorPage'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'

const NAV: [string, string, any][] = [
  ['overview', 'Overview', LayoutDashboard],
  ['create', 'Create Event', PlusCircle],
  ['events', 'My Events', FolderOpen],
  ['blueprint', 'Event Blueprint', FileText],
  ['tasks', 'Tasks & Execution', ListChecks],
  ['budget', 'Budget Intelligence', Wallet],
  ['schedule', 'Schedule & Timeline', CalendarRange],
  ['team', 'Team Management', Users],
  ['risks', 'Risk Intelligence', ShieldAlert],
  ['simulator', 'What-If Simulator', SlidersHorizontal],
  ['reports', 'Reports & Analytics', BarChart3],
  ['settings', 'Settings', Cog],
]

export default function Shell({ onHome }: { onHome: () => void }) {
  const [view, setView] = useState('overview')
  const [events, setEvents] = useState<EventRecord[]>([])
  const [aid, setAid] = useState<number | null>(null)
  const [health, setHealth] = useState<any>(null)
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    try {
      const e = await j('/api/events')
      setEvents(e)
      setErr('')
      setAid(a => (a && e.some((x: any) => x.id === a) ? a : e[0]?.id ?? null))
    } catch {
      setErr('Cannot reach the backend API on port 8000. Start it with: uvicorn main:app --port 8000')
    }
  }, [])

  useEffect(() => {
    load()
    j('/api/health').then(setHealth).catch(() => {})
  }, [load])

  const ev = events.find(e => e.id === aid) || null

  const upsert = (e: EventRecord) => {
    setEvents(p => (p.some(x => x.id === e.id) ? p.map(x => (x.id === e.id ? e : x)) : [e, ...p]))
    setAid(e.id)
  }

  const seedDemo = async () => {
    try {
      const seeded = await send('/api/demo/seed', 'POST')
      upsert(seeded)
      setView('overview')
    } catch (x: any) {
      setErr(x.message)
    }
  }

  const ctx = { events, ev, upsert, reload: load, setAid, setView, health, seedDemo }

  const PAGES: Record<string, any> = {
    overview: OverviewPage,
    create: CreateWizardPage,
    events: EventsPage,
    blueprint: BlueprintPage,
    tasks: TasksPage,
    budget: BudgetPage,
    schedule: SchedulePage,
    team: TeamPage,
    risks: RisksPage,
    simulator: SimulatorPage,
    reports: ReportsPage,
    settings: SettingsPage,
  }
  const Page = PAGES[view] || OverviewPage

  const nav = (
    <nav className="flex h-full flex-col justify-between p-4">
      <div>
        <button onClick={onHome} className="mb-1 block px-3 text-left font-display text-xl font-semibold text-paper">
          EventPilot AI
        </button>
        <p className="mb-5 px-3 text-[11px] text-paper/55">From Planning to Execution</p>
        <div className="flex flex-col gap-1">
          {NAV.map(([k, l, I]) => (
            <button
              key={k}
              onClick={() => {
                setView(k)
                setOpen(false)
              }}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition ${
                view === k ? 'bg-lagoon text-paper shadow-sm' : 'text-paper/72 hover:bg-paper/10 hover:text-paper'
              }`}
            >
              <I className="h-4 w-4 shrink-0" />
              <span className="truncate">{l}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-paper/10 bg-paper/5 p-3 text-[11px] text-paper/70">
        <div className="flex items-center gap-1.5 font-semibold text-paper/90">
          <Cpu className="h-3.5 w-3.5 text-lagoon" />
          {health?.model || 'qwen2.5:3b'}
        </div>
        <div className="mt-1">
          {health?.ollama_reachable ? 'Ollama local inference ready' : 'Local AI mode (Ollama)'}
        </div>
      </div>
    </nav>
  )

  return (
    <div className="flex min-h-screen bg-cream">
      <aside className="hidden w-64 shrink-0 bg-espresso lg:block">{nav}</aside>

      {open && (
        <div className="fixed inset-0 z-40 w-64 bg-espresso lg:hidden">
          <button
            className="absolute right-3 top-3 text-paper"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
          {nav}
        </div>
      )}

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-sand/70 bg-paper/90 px-5 py-3 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu />
            </button>
            <span className="text-xs font-medium uppercase tracking-wider text-espresso/50">Active Event:</span>
            {events.length > 0 ? (
              <select
                value={aid ?? ''}
                onChange={e => setAid(Number(e.target.value))}
                className="max-w-xs rounded-xl border border-sand bg-cream px-3 py-1.5 text-xs font-semibold text-espresso outline-none focus:border-lagoon"
              >
                {events.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.status})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-espresso/60">No persisted events yet</span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
                health?.ollama_reachable && health?.model_available
                  ? 'bg-palm/12 text-palm'
                  : 'bg-amber-500/15 text-amber-900'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.ollama_reachable && health?.model_available ? 'bg-palm' : 'bg-amber-600'
                }`}
              />
              {health ? `${health.provider} · ${health.model}` : 'Checking AI...'}
            </span>
          </div>
        </header>

        {err && (
          <div className="m-5 rounded-xl border border-terra/40 bg-terra/10 p-4 text-sm text-terra">{err}</div>
        )}

        <div className="p-5 lg:p-8">
          <Page {...ctx} />
        </div>
      </main>
    </div>
  )
}
