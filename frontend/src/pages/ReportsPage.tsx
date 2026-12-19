import { Download, Printer } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts'
import { inr, normalizeStatus } from '../api'
import { AppCtx } from '../types'
import { Panel, PageHeader, StatCard, ProgressBar, EmptyState } from '../components/ui'

export default function ReportsPage({ ev, setView, seedDemo }: AppCtx) {
  if (!ev) {
    return (
      <div>
        <PageHeader title="Reports & Analytics" subtitle="Executive readiness scorecards, financial analytics, and exportable briefs." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const tasks = ev.plan.tasks || []
  const done = tasks.filter(t => normalizeStatus(t.status) === 'Completed').length
  const taskScore = tasks.length ? Math.round((done / tasks.length) * 100) : 0

  const totalBudget = Number(ev.requirements.budget_inr || 0)
  const estSpend = (ev.plan.budget.categories || []).reduce((s, c) => s + Number(c.estimated || 0), 0)
  const actualSpend = (ev.expenses || []).reduce((s, x) => s + Number(x.amount || 0), 0)
  const budgetScore = estSpend <= totalBudget ? 100 : Math.max(40, Math.round((totalBudget / estSpend) * 100))

  const risks = ev.plan.risks?.risks || []
  const resolvedOrMitigating = risks.filter(r => r.status === 'Resolved' || r.status === 'Mitigating').length
  const riskScore = risks.length ? Math.round(((resolvedOrMitigating + risks.length * 0.5) / (risks.length * 1.5)) * 100) : 100

  const conflicts = ev.plan.schedule?.conflicts?.length || 0
  const scheduleScore = conflicts === 0 ? 100 : Math.max(50, 100 - conflicts * 15)

  const readiness = Math.round((taskScore * 0.35) + (budgetScore * 0.25) + (riskScore * 0.2) + (scheduleScore * 0.2))

  const deptData = Object.entries(
    tasks.reduce((acc: Record<string, number>, t) => {
      const d = t.department || 'Logistics'
      acc[d] = (acc[d] || 0) + 1
      return acc
    }, {})
  ).map(([department, count]) => ({ department, count }))

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(ev, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${ev.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-blueprint.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle={`${ev.name} · Operational readiness & executive summary`}
        right={
          <div className="no-print flex gap-2">
            <button onClick={downloadJson} className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-paper px-4 py-2 text-xs font-medium hover:border-lagoon">
              <Download className="h-4 w-4" /> Export JSON
            </button>
            <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep">
              <Printer className="h-4 w-4" /> Print Executive Report
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Readiness Index" value={`${readiness}%`} tone="teal" hint="Composite ops score" />
        <StatCard label="Task Completion" value={`${taskScore}%`} hint={`${done}/${tasks.length} tasks done`} tone="green" />
        <StatCard label="Budget Compliance" value={`${budgetScore}%`} hint={`${inr(actualSpend)} actual / ${inr(estSpend)} est.`} />
        <StatCard label="Schedule Integrity" value={`${scheduleScore}%`} hint={`${conflicts} conflict(s)`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Department Workload Distribution" subtitle="Tasks owned per operational department">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptData}>
                <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#12858F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Readiness Breakdown">
          <div className="space-y-4 text-xs">
            {[
              ['Execution Tasks', taskScore, 'bg-palm'],
              ['Financial Balance', budgetScore, 'bg-lagoon'],
              ['Schedule Integrity', scheduleScore, 'bg-lagoon-deep'],
              ['Risk Coverage', riskScore, 'bg-amber-600'],
            ].map(([lbl, val, clr]: any) => (
              <div key={lbl}>
                <div className="mb-1 flex justify-between font-medium">
                  <span>{lbl}</span>
                  <span>{val}%</span>
                </div>
                <ProgressBar pct={val} color={clr} />
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title="Executive Brief Summary">
        <p className="text-sm leading-relaxed text-espresso">{ev.plan.summary}</p>
        <div className="mt-4 grid gap-4 border-t border-sand/50 pt-4 text-xs sm:grid-cols-3">
          <div>
            <b>Location & Scale:</b> {ev.requirements.location} ({ev.requirements.attendees} attendees)
          </div>
          <div>
            <b>Budget Ceiling:</b> {inr(totalBudget)} (Contingency: {inr(ev.plan.budget.contingency)})
          </div>
          <div>
            <b>Team Members:</b> {ev.team_members?.length || 0} registered
          </div>
        </div>
      </Panel>
    </div>
  )
}
