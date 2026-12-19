import { useState } from 'react'
import {
  Users,
  TrendingDown,
  Utensils,
  CalendarPlus,
  UserMinus,
  MicOff,
  Building2,
  Sparkles,
  Check,
  X,
  ArrowRight,
  Loader2,
} from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { send, inr } from '../api'
import { AppCtx, SimulationRecord } from '../types'
import { Panel, PageHeader, Badge, EmptyState } from '../components/ui'

const SCENARIOS = [
  {
    id: 'add_attendees',
    label: '+100 Additional Attendees',
    desc: 'Scales catering, accommodation, Wi-Fi, seating, registration tasks & capacity risks.',
    icon: Users,
    defaultParam: 100,
    paramLabel: 'Additional attendees',
    badge: 'Deterministic Engine',
  },
  {
    id: 'budget_reduction',
    label: 'Budget Decreases by 20%',
    desc: 'Recalculates ceiling, trims non-essential categories, flags scope & vendor actions.',
    icon: TrendingDown,
    defaultParam: 20,
    paramLabel: 'Reduction %',
    badge: 'Deterministic Engine',
  },
  {
    id: 'catering_increase',
    label: 'Catering Prices +15%',
    desc: 'Simulates food inflation across hospitality categories and identifies reserve impact.',
    icon: Utensils,
    defaultParam: 15,
    paramLabel: 'Price increase %',
    badge: 'Deterministic Engine',
  },
  {
    id: 'extend_day',
    label: 'Extend Event by 1 Day',
    desc: 'Adds an extra schedule day and scales venue, food, accommodation & staff spend.',
    icon: CalendarPlus,
    defaultParam: 1,
    paramLabel: 'Extra days',
    badge: 'Deterministic Engine',
  },
  {
    id: 'volunteer_shortage',
    label: '20% Volunteers Unavailable',
    desc: 'Adjusts volunteer roster, adds check-in automation tasks and coverage risks.',
    icon: UserMinus,
    defaultParam: 20,
    paramLabel: 'Shortage %',
    badge: 'Deterministic Engine',
  },
  {
    id: 'speaker_cancel',
    label: 'Main Speaker Cancels',
    desc: 'AI-assisted operational assessment for keynote replacement and schedule recovery.',
    icon: MicOff,
    defaultParam: 0,
    paramLabel: '',
    badge: 'AI Advisory',
  },
  {
    id: 'venue_unavailable',
    label: 'Primary Venue Unavailable',
    desc: 'AI-assisted fallback venue impact, logistics shifts, and risk mitigation.',
    icon: Building2,
    defaultParam: 0,
    paramLabel: '',
    badge: 'AI Advisory',
  },
]

export default function SimulatorPage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [selected, setSelected] = useState(SCENARIOS[0].id)
  const [param, setParam] = useState<number>(100)
  const [customQ, setCustomQ] = useState('')
  const [activeSim, setActiveSim] = useState<SimulationRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!ev) {
    return (
      <div>
        <PageHeader title="What-If Simulator" subtitle="Stress-test budget cuts, attendee surges, and operational disruptions before committing changes." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const currentScenario = SCENARIOS.find(s => s.id === selected) || SCENARIOS[0]

  const runSimulation = async (scenarioId = selected, parameter = param, question = customQ) => {
    setBusy(true)
    setErr('')
    try {
      const res = await send(`/api/events/${ev.id}/simulate`, 'POST', {
        scenario_type: scenarioId,
        parameter: currentScenario.paramLabel ? parameter : undefined,
        question,
      })
      setActiveSim(res.simulation)
      upsert(res.event)
    } catch (e: any) {
      setErr(e.message)
    }
    setBusy(false)
  }

  const decide = async (accept: boolean) => {
    if (!activeSim) return
    setBusy(true)
    try {
      const res = await send(`/api/events/${ev.id}/simulations/${activeSim.id}/decision`, 'POST', { accept })
      setActiveSim(res.simulation)
      upsert(res.event)
    } catch (e: any) {
      setErr(e.message)
    }
    setBusy(false)
  }

  const r = activeSim?.result
  const orig = r?.original
  const mod = r?.modified
  const diff = r?.difference

  const fmtDelta = (val: number, money = false) => {
    if (!val) return 'No change'
    const sign = val > 0 ? '+' : ''
    return money ? `${sign}${inr(val)}` : `${sign}${val}`
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="What-If Scenario Simulator"
        subtitle={`${ev.name} · Preview financial, schedule, task & risk impact before modifying the live plan`}
      />

      {/* Scenario Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SCENARIOS.map(sc => {
          const Icon = sc.icon
          const active = selected === sc.id
          return (
            <button
              key={sc.id}
              onClick={() => {
                setSelected(sc.id)
                setParam(sc.defaultParam)
              }}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                active ? 'border-lagoon bg-lagoon-soft/50 shadow-sm' : 'border-sand/60 bg-paper hover:border-lagoon/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <Icon className={`h-4 w-4 ${active ? 'text-lagoon-deep' : 'text-espresso/60'}`} />
                  <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-medium text-espresso/70">{sc.badge}</span>
                </div>
                <div className="mt-2.5 text-sm font-semibold text-espresso">{sc.label}</div>
                <p className="mt-1 text-xs text-espresso/65">{sc.desc}</p>
              </div>
            </button>
          )
        })}

        <button
          onClick={() => setSelected('custom')}
          className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
            selected === 'custom' ? 'border-lagoon bg-lagoon-soft/50 shadow-sm' : 'border-sand/60 bg-paper hover:border-lagoon/50'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <Sparkles className="h-4 w-4 text-lagoon-deep" />
              <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-medium text-espresso/70">Custom AI</span>
            </div>
            <div className="mt-2.5 text-sm font-semibold text-espresso">Custom Scenario</div>
            <p className="mt-1 text-xs text-espresso/65">Describe any custom operational change or shock to evaluate.</p>
          </div>
        </button>
      </div>

      {/* Controls Bar */}
      <Panel title="Configure & Preview Simulation">
        <div className="flex flex-wrap items-end gap-4">
          {selected === 'custom' || !currentScenario.paramLabel ? (
            <label className="min-w-[18rem] flex-1 text-xs font-medium text-espresso/75">
              Scenario Description
              <input
                value={customQ}
                onChange={e => setCustomQ(e.target.value)}
                placeholder={selected === 'custom' ? 'e.g. What if outdoor rain forces shifting 3 sessions indoors?' : currentScenario.label}
                className="mt-1 w-full rounded-xl border border-sand bg-cream px-3 py-2.5 text-sm"
              />
            </label>
          ) : (
            <label className="w-60 text-xs font-medium text-espresso/75">
              {currentScenario.paramLabel}
              <input
                type="number"
                value={param}
                onChange={e => setParam(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-sand bg-cream px-3 py-2.5 text-sm font-semibold"
              />
            </label>
          )}
          <button
            disabled={busy}
            onClick={() => runSimulation()}
            className="inline-flex items-center gap-2 rounded-xl bg-lagoon px-5 py-2.5 text-sm font-medium text-paper hover:bg-lagoon-deep disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Preview Changes
          </button>
        </div>
        {err && <div className="mt-3 rounded-xl border border-terra/40 bg-terra/10 p-3 text-xs text-terra">{err}</div>}
      </Panel>

      {/* Comparison View: Original | Modified | Difference */}
      {r && orig && mod && diff && (
        <div className="space-y-6">
          <Panel
            title={r.title}
            subtitle={`Simulation Mode: ${r.mode === 'deterministic' ? 'Deterministic Python Model' : 'AI-Assisted Assessment'} · Status: ${activeSim?.status}`}
            className="border-lagoon/50"
            right={
              activeSim?.status === 'preview' ? (
                <div className="flex gap-2">
                  <button
                    disabled={busy}
                    onClick={() => decide(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-palm px-4 py-2 text-xs font-medium text-paper hover:opacity-90"
                  >
                    <Check className="h-4 w-4" /> Accept Changes
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => decide(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-paper px-4 py-2 text-xs font-medium text-espresso hover:border-terra hover:text-terra"
                  >
                    <X className="h-4 w-4" /> Reject Changes
                  </button>
                </div>
              ) : (
                <Badge value={activeSim?.status || 'preview'} />
              )
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-sand/70 bg-cream/60 text-espresso/70">
                    <th className="px-3 py-2.5">Metric</th>
                    <th className="px-3 py-2.5">Original Plan</th>
                    <th className="px-3 py-2.5">Modified Plan</th>
                    <th className="px-3 py-2.5">Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand/50">
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Attendees</td>
                    <td className="px-3 py-2.5">{orig.attendees}</td>
                    <td className="px-3 py-2.5 font-semibold">{mod.attendees}</td>
                    <td className="px-3 py-2.5 font-semibold text-lagoon-deep">{fmtDelta(diff.attendees_delta)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Event Duration</td>
                    <td className="px-3 py-2.5">{orig.duration_days} day(s)</td>
                    <td className="px-3 py-2.5 font-semibold">{mod.duration_days} day(s)</td>
                    <td className="px-3 py-2.5 font-semibold text-lagoon-deep">{fmtDelta(diff.duration_delta)} day(s)</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Total Budget Ceiling</td>
                    <td className="px-3 py-2.5">{inr(orig.total_budget)}</td>
                    <td className="px-3 py-2.5 font-semibold">{inr(mod.total_budget)}</td>
                    <td className={`px-3 py-2.5 font-semibold ${diff.total_budget_delta < 0 ? 'text-terra' : 'text-lagoon-deep'}`}>
                      {fmtDelta(diff.total_budget_delta, true)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Estimated Expenditure</td>
                    <td className="px-3 py-2.5">{inr(orig.estimated_spend)}</td>
                    <td className="px-3 py-2.5 font-semibold">{inr(mod.estimated_spend)}</td>
                    <td className={`px-3 py-2.5 font-semibold ${diff.estimated_spend_delta > 0 ? 'text-terra' : 'text-palm'}`}>
                      {fmtDelta(diff.estimated_spend_delta, true)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Remaining Headroom</td>
                    <td className="px-3 py-2.5">{inr(orig.remaining_budget)}</td>
                    <td className={`px-3 py-2.5 font-semibold ${mod.remaining_budget < 0 ? 'text-terra' : 'text-palm'}`}>
                      {inr(mod.remaining_budget)}
                    </td>
                    <td className="px-3 py-2.5 font-semibold">{fmtDelta(mod.remaining_budget - orig.remaining_budget, true)}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Execution Tasks</td>
                    <td className="px-3 py-2.5">{orig.task_count}</td>
                    <td className="px-3 py-2.5 font-semibold">{mod.task_count}</td>
                    <td className="px-3 py-2.5 font-semibold text-lagoon-deep">+{diff.tasks_added_count} new</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2.5 font-medium">Identified Risks</td>
                    <td className="px-3 py-2.5">{orig.risk_count}</td>
                    <td className="px-3 py-2.5 font-semibold">{mod.risk_count}</td>
                    <td className="px-3 py-2.5 font-semibold text-terra">+{diff.risks_added_count} new</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Category-Wise Budget Impact" subtitle="Original vs Modified estimated spend">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={diff.category_diffs}>
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={v => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: any) => inr(v)} />
                    <Legend />
                    <Bar dataKey="original_estimated" name="Original" fill="#9A846B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="modified_estimated" name="Modified" fill="#12858F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel title="Operational Impacts & Corrective Recommendations">
              <div className="space-y-4 text-xs">
                {diff.schedule_impacts?.length > 0 && (
                  <div>
                    <div className="font-semibold uppercase tracking-wider text-espresso/60">Schedule Impacts</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-espresso/85">
                      {diff.schedule_impacts.map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                  </div>
                )}
                {diff.tasks_added?.length > 0 && (
                  <div>
                    <div className="font-semibold uppercase tracking-wider text-espresso/60">New Tasks Added</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-espresso/85">
                      {diff.tasks_added.map((t: any, i: number) => <li key={i}><b>{t.title}</b> ({t.department})</li>)}
                    </ul>
                  </div>
                )}
                {diff.risks_added?.length > 0 && (
                  <div>
                    <div className="font-semibold uppercase tracking-wider text-terra">Additional Risks Flagged</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-terra">
                      {diff.risks_added.map((rk: any, i: number) => <li key={i}><b>{rk.title}</b> — {rk.impact}</li>)}
                    </ul>
                  </div>
                )}
                <div>
                  <div className="font-semibold uppercase tracking-wider text-lagoon-deep">Recommended Corrective Actions</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-espresso/85">
                    {(r.recommendations || []).map((rec: string, i: number) => <li key={i}>{rec}</li>)}
                  </ul>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* Simulation History */}
      {(ev.simulations?.length || 0) > 0 && (
        <Panel title="Saved Simulation History" subtitle="Persisted scenario runs in SQLite">
          <div className="space-y-2">
            {ev.simulations?.map(s => (
              <div
                key={s.id}
                onClick={() => setActiveSim(s)}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border border-sand/50 bg-cream/50 px-4 py-2.5 text-xs hover:border-lagoon"
              >
                <div>
                  <span className="font-semibold text-espresso">{s.title}</span>
                  <span className="ml-2 text-espresso/55">{new Date(s.created_at).toLocaleString()}</span>
                </div>
                <Badge value={s.status} />
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}
