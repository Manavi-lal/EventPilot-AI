import { useState } from 'react'
import { Plus, Link2, ShieldAlert } from 'lucide-react'
import { send } from '../api'
import { AppCtx } from '../types'
import { Panel, PageHeader, Badge, StatCard, EmptyState } from '../components/ui'

const PROBS = ['High', 'Medium', 'Low'] as const
const SEVS = ['Low', 'Medium', 'High', 'Critical'] as const

const scoreRisk = (prob: string, sev: string) => {
  const p = prob === 'High' ? 3 : prob === 'Medium' ? 2 : 1
  const s = sev === 'Critical' ? 4 : sev === 'High' ? 3 : sev === 'Medium' ? 2 : 1
  return p * s
}

export default function RisksPage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({
    title: '',
    probability: 'Medium',
    severity: 'High',
    impact: '',
    mitigation: '',
    contingency: '',
    linked_task: '',
  })

  if (!ev) {
    return (
      <div>
        <PageHeader title="Risk Intelligence" subtitle="Threat matrix, task linkage, mitigation playbooks, and contingency readiness." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const risks = ev.plan?.risks?.risks || []
  const missing = ev.plan?.risks?.missing_resources || []
  const tasks = ev.plan?.tasks || []

  const criticalCount = risks.filter(r => r.severity === 'Critical' && r.status !== 'Resolved').length
  const highCount = risks.filter(r => r.severity === 'High' && r.status !== 'Resolved').length
  const resolvedCount = risks.filter(r => r.status === 'Resolved').length

  const updateStatus = async (idx: number, status: string) => {
    const updated = await send(`/api/events/${ev.id}/risks/${idx}`, 'PATCH', { status })
    upsert(updated)
  }

  const addRisk = async (e: any) => {
    e.preventDefault()
    if (!form.title.trim()) return
    const updated = await send(`/api/events/${ev.id}/risks`, 'POST', {
      ...form,
      linked_task: form.linked_task || null,
      status: 'Open',
    })
    upsert(updated)
    setShowAdd(false)
    setForm({ title: '', probability: 'Medium', severity: 'High', impact: '', mitigation: '', contingency: '', linked_task: '' })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Risk Intelligence"
        subtitle={`${ev.name} · ${risks.length} identified risk(s) mapped to operational tasks`}
        right={
          <button
            onClick={() => setShowAdd(s => !s)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep"
          >
            <Plus className="h-4 w-4" /> Add Risk
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Risks" value={risks.length} />
        <StatCard label="Critical Unresolved" value={criticalCount} tone={criticalCount > 0 ? 'warn' : 'default'} />
        <StatCard label="High Severity" value={highCount} tone={highCount > 0 ? 'warn' : 'default'} />
        <StatCard label="Resolved" value={resolvedCount} tone="green" />
      </div>

      {/* Risk Matrix */}
      <Panel title="Risk Assessment Matrix" subtitle="Probability vs Severity distribution (counts of active risks)">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center text-xs">
            <thead>
              <tr>
                <th className="p-2 text-left text-espresso/60">Probability \ Severity</th>
                {SEVS.map(s => (
                  <th key={s} className="p-2 font-semibold text-espresso/80">{s}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PROBS.map(prob => (
                <tr key={prob}>
                  <td className="border border-sand/50 bg-cream/60 p-2.5 text-left font-semibold text-espresso/80">{prob}</td>
                  {SEVS.map(sev => {
                    const items = risks.filter(r => r.probability === prob && r.severity === sev && r.status !== 'Resolved')
                    const sc = scoreRisk(prob, sev)
                    const bg =
                      sc >= 9 ? 'bg-terra/20 text-terra' : sc >= 6 ? 'bg-amber-500/15 text-amber-900' : sc >= 3 ? 'bg-lagoon/10 text-lagoon-deep' : 'bg-palm/10 text-palm'
                    return (
                      <td key={sev} className={`border border-sand/50 p-2.5 ${bg}`}>
                        <div className="text-base font-bold">{items.length}</div>
                        <div className="text-[10px] opacity-75">Score {sc}</div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {showAdd && (
        <Panel title="Register New Risk">
          <form onSubmit={addRisk} className="grid gap-3 sm:grid-cols-3">
            <input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Risk title *" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs sm:col-span-2" />
            <select value={form.linked_task} onChange={e => setForm({ ...form, linked_task: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs">
              <option value="">Link to task (optional)</option>
              {tasks.map(t => <option key={t.id} value={t.title}>{t.title}</option>)}
            </select>
            <select value={form.probability} onChange={e => setForm({ ...form, probability: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs">
              {PROBS.map(p => <option key={p}>{p}</option>)}
            </select>
            <select value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs">
              {SEVS.map(s => <option key={s}>{s}</option>)}
            </select>
            <input required value={form.impact} onChange={e => setForm({ ...form, impact: e.target.value })} placeholder="Operational impact *" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input required value={form.mitigation} onChange={e => setForm({ ...form, mitigation: e.target.value })} placeholder="Preventive mitigation *" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs sm:col-span-2" />
            <input required value={form.contingency} onChange={e => setForm({ ...form, contingency: e.target.value })} placeholder="Contingency action *" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <button type="submit" className="rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper sm:col-span-3 sm:w-fit">Save Risk</button>
          </form>
        </Panel>
      )}

      {/* Risk Register Cards */}
      <div className="space-y-4">
        {risks.map((r, idx) => {
          const score = scoreRisk(r.probability, r.severity)
          return (
            <Panel key={idx}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-terra" />
                    <h4 className="text-base font-semibold text-espresso">{r.title}</h4>
                    <Badge value={`Severity: ${r.severity}`} />
                    <Badge value={`Prob: ${r.probability}`} />
                    <span className="rounded-full bg-cream px-2.5 py-0.5 text-xs font-semibold text-espresso/75">
                      Score: {score}/12
                    </span>
                  </div>
                  {r.linked_task && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-xs text-lagoon-deep">
                      <Link2 className="h-3.5 w-3.5" /> Linked Task: {r.linked_task}
                    </div>
                  )}
                </div>
                <select
                  value={r.status || 'Open'}
                  onChange={e => updateStatus(idx, e.target.value)}
                  className="rounded-xl border border-sand bg-cream px-3 py-1.5 text-xs font-medium"
                >
                  <option value="Open">Open</option>
                  <option value="Mitigating">Mitigating</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-xl bg-cream/60 p-3">
                  <div className="font-semibold text-espresso/70">Impact</div>
                  <p className="mt-1 text-espresso/85">{r.impact}</p>
                </div>
                <div className="rounded-xl bg-cream/60 p-3">
                  <div className="font-semibold text-espresso/70">Mitigation Strategy</div>
                  <p className="mt-1 text-espresso/85">{r.mitigation}</p>
                </div>
                <div className="rounded-xl bg-cream/60 p-3">
                  <div className="font-semibold text-espresso/70">Contingency Fallback</div>
                  <p className="mt-1 text-espresso/85">{r.contingency}</p>
                </div>
              </div>
            </Panel>
          )
        })}
      </div>

      {missing.length > 0 && (
        <Panel title="Identified Resource Gaps">
          <ul className="list-disc pl-5 text-xs text-espresso/80">
            {missing.map((m, i) => <li key={i}>{m}</li>)}
          </ul>
        </Panel>
      )}
    </div>
  )
}
