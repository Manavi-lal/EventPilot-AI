import { useState } from 'react'
import { Check, Loader2, Circle, RefreshCw, AlertTriangle, CheckCircle2, Sparkles, Target, Package } from 'lucide-react'
import { stream, send, inr } from '../api'
import { AppCtx } from '../types'
import { Panel, PageHeader, Badge, EmptyState } from '../components/ui'

const STAGES: [string, string][] = [
  ['understand', 'Orchestrator: Parsing requirements'],
  ['planning', 'Planning Agent: Blueprint & tasks'],
  ['budgeting', 'Budget Agent: Financial model (parallel)'],
  ['scheduling', 'Scheduling Agent: Timeline (parallel)'],
  ['risk_check', 'Risk Agent: Threats & mitigations'],
  ['finalize', 'Orchestrator: Cross-check & summary'],
]

export default function BlueprintPage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [change, setChange] = useState('')
  const [stages, setStages] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  if (!ev) {
    return (
      <div>
        <PageHeader title="Event Blueprint" subtitle="AI-generated operational blueprint, strategy, resources, and change control." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const replan = async (text: string) => {
    if (!text.trim()) return
    setBusy(true)
    setErr('')
    setStages({})
    try {
      await stream(`/api/events/${ev.id}/replan/stream`, { change: text }, e => {
        if (e.type === 'agent') setStages(s => ({ ...s, [e.node]: e.status }))
        else if (e.type === 'pending') {
          upsert(e.event)
          setChange('')
        } else if (e.type === 'error') {
          setErr(e.message)
        }
      })
    } catch (x: any) {
      setErr(x.message)
    }
    setBusy(false)
  }

  const approve = async (accept: boolean) => {
    const updated = await send(`/api/events/${ev.id}/approve`, 'POST', { accept })
    upsert(updated)
  }

  const p = ev.pending
  const plan = ev.plan
  const req = ev.requirements

  return (
    <div className="space-y-6">
      <PageHeader
        title="Event Blueprint"
        subtitle={`${ev.name} · ${req.location} · ${req.attendees} attendees · ${req.duration_days} day(s) · ${inr(req.budget_inr)}`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Badge value={ev.status} />
            {ev.status !== 'approved' && !p && (
              <button
                onClick={() => approve(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep"
              >
                <CheckCircle2 className="h-4 w-4" /> Approve Blueprint
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => replan('Regenerate the event plan with sharper execution detail while keeping all requirements.')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-paper px-4 py-2 text-xs font-medium text-espresso hover:border-lagoon disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Regenerate
            </button>
          </div>
        }
      />

      {err && (
        <div role="alert" className="rounded-xl border border-terra/40 bg-terra/10 p-4 text-sm text-terra">
          {err}
        </div>
      )}

      {(busy || Object.keys(stages).length > 0) && (
        <Panel title="Live Multi-Agent Execution" subtitle="Budgeting and Scheduling run in parallel once Planning completes">
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {STAGES.map(([k, l]) => {
              const s = stages[k]
              return (
                <li key={k} className="flex items-center gap-2.5 rounded-xl bg-cream/70 px-3 py-2 text-xs">
                  {s === 'done' ? (
                    <Check className="h-4 w-4 shrink-0 text-palm" />
                  ) : s === 'running' ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-lagoon" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-sand" />
                  )}
                  <span className={s ? 'font-medium text-espresso' : 'text-espresso/45'}>{l}</span>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      {p && (
        <Panel
          title="Pending Replan Proposal"
          subtitle={`Requested change: ${p.change}`}
          className="border-lagoon/50 bg-lagoon-soft/30"
        >
          <p className="text-sm text-espresso">{p.explanation?.summary}</p>
          {p.explanation?.impacts?.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs text-espresso/75">
              {p.explanation.impacts.map((x: string, i: number) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          )}
          <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-sand/60 bg-paper p-3">
              <div className="text-espresso/55">Estimated Spend</div>
              <div className="mt-1 font-semibold">
                {inr(p.diff.estimated_total[0])} → {inr(p.diff.estimated_total[1])}
              </div>
            </div>
            <div className="rounded-xl border border-sand/60 bg-paper p-3">
              <div className="text-espresso/55">Tasks Delta</div>
              <div className="mt-1 font-semibold">
                +{p.diff.tasks_added.length} added, -{p.diff.tasks_removed.length} removed
              </div>
            </div>
            <div className="rounded-xl border border-sand/60 bg-paper p-3">
              <div className="text-espresso/55">New Risks</div>
              <div className="mt-1 font-semibold">
                {p.diff.risks_added.length ? p.diff.risks_added.join(', ') : 'None'}
              </div>
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button onClick={() => approve(true)} className="rounded-xl bg-lagoon px-5 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep">
              Accept Changes
            </button>
            <button onClick={() => approve(false)} className="rounded-xl border border-sand bg-paper px-5 py-2 text-xs font-medium">
              Keep Original Plan
            </button>
          </div>
        </Panel>
      )}

      {(plan.assumed_fields?.length || 0) > 0 && (
        <div className="rounded-2xl border border-lagoon/30 bg-lagoon-soft/60 p-4 text-xs text-lagoon-deep">
          <b>Assumed Values (transparent defaults):</b> {plan.assumed_fields?.join(' · ')}
        </div>
      )}

      {(plan.agent_warnings?.length || 0) > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-950">
          <b>Agent Resilience Notes:</b> {plan.agent_warnings?.join(' | ')}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Executive Summary" className="lg:col-span-2">
          <p className="text-sm leading-relaxed text-espresso">{plan.summary}</p>
          <div className="mt-4 border-t border-sand/50 pt-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-espresso/55">Event Overview</h4>
            <p className="mt-1.5 text-sm leading-relaxed text-espresso/80">{plan.overview}</p>
          </div>
          {plan.planning_strategy && (
            <div className="mt-4 border-t border-sand/50 pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-espresso/55">Planning Strategy</h4>
              <p className="mt-1.5 text-sm leading-relaxed text-espresso/80">{plan.planning_strategy}</p>
            </div>
          )}
          {plan.conflicts_found?.length > 0 && (
            <div className="mt-4 rounded-xl border border-terra/30 bg-terra/10 p-3 text-xs text-terra">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4" /> Cross-Agent Conflicts Detected
              </div>
              <ul className="mt-1 list-disc pl-5">
                {plan.conflicts_found.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="Event Metadata" subtitle="Structured specifications">
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between gap-2 border-b border-sand/40 pb-2">
              <dt className="text-espresso/55">Format / Scale</dt>
              <dd className="font-medium text-right">{req.event_type}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-sand/40 pb-2">
              <dt className="text-espresso/55">Location</dt>
              <dd className="font-medium text-right">{req.location}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-sand/40 pb-2">
              <dt className="text-espresso/55">Duration</dt>
              <dd className="font-medium">{req.duration_days} day(s)</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-sand/40 pb-2">
              <dt className="text-espresso/55">Attendees</dt>
              <dd className="font-medium">{req.attendees}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-sand/40 pb-2">
              <dt className="text-espresso/55">Budget Ceiling</dt>
              <dd className="font-semibold text-lagoon-deep">{inr(req.budget_inr)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-espresso/55">Tasks / Sessions</dt>
              <dd className="font-medium">
                {plan.tasks.length} tasks · {plan.schedule.days.reduce((s, d) => s + d.sessions.length, 0)} sessions
              </dd>
            </div>
          </dl>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button onClick={() => setView('tasks')} className="rounded-xl bg-cream px-3 py-2 text-xs font-medium hover:bg-sand/40">
              View Tasks
            </button>
            <button onClick={() => setView('budget')} className="rounded-xl bg-cream px-3 py-2 text-xs font-medium hover:bg-sand/40">
              View Budget
            </button>
            <button onClick={() => setView('schedule')} className="rounded-xl bg-cream px-3 py-2 text-xs font-medium hover:bg-sand/40">
              View Schedule
            </button>
            <button onClick={() => setView('simulator')} className="rounded-xl bg-lagoon/10 px-3 py-2 text-xs font-medium text-lagoon-deep hover:bg-lagoon/20">
              What-If Sim
            </button>
          </div>
        </Panel>
      </div>

      {/* Replan prompt bar */}
      <Panel title="Request Blueprint Adjustment" subtitle="The Orchestrator reruns agents and presents a side-by-side diff before applying anything">
        <div className="flex flex-wrap gap-3">
          <input
            value={change}
            onChange={e => setChange(e.target.value)}
            placeholder="e.g. Increase the audience from 300 to 450 and add a startup pitch track"
            className="min-w-[16rem] flex-1 rounded-xl border border-sand bg-cream px-4 py-2.5 text-sm outline-none focus:border-lagoon"
          />
          <button
            disabled={busy || !change.trim()}
            onClick={() => replan(change)}
            className="rounded-xl bg-lagoon px-5 py-2.5 text-sm font-medium text-paper hover:bg-lagoon-deep disabled:opacity-50"
          >
            Replan with AI
          </button>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Required Resources" right={<Package className="h-4 w-4 text-espresso/40" />}>
          <div className="flex flex-wrap gap-2">
            {plan.resources.map((r, i) => (
              <span key={i} className="rounded-lg border border-sand/60 bg-cream/70 px-2.5 py-1 text-xs font-medium text-espresso">
                {r}
              </span>
            ))}
          </div>
        </Panel>

        <Panel title="Success Metrics" right={<Target className="h-4 w-4 text-espresso/40" />}>
          <ul className="space-y-2 text-xs text-espresso/80">
            {(plan.success_metrics || []).map((m, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-palm" />
                <span>{m}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="AI Recommendations" right={<Sparkles className="h-4 w-4 text-lagoon" />}>
          <ul className="space-y-2 text-xs text-espresso/80">
            {plan.recommendations.map((r, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-lagoon" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
