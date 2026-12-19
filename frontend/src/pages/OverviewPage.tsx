import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  Legend,
} from 'recharts'
import {
  Calendar,
  Wallet,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
  ArrowRight,
  Database,
  Clock,
  Activity,
} from 'lucide-react'
import { inr, normalizeStatus } from '../api'
import { DEMO } from '../demo'
import { AppCtx } from '../types'
import { Panel, PageHeader, StatCard, Badge, ProgressBar } from '../components/ui'

const COLORS = ['#12858F', '#4E6B3A', '#C25934', '#9A846B', '#0B4F57']

export default function OverviewPage({ events, setAid, setView, seedDemo }: AppCtx) {
  const isDemo = events.length === 0
  const list = isDemo ? [DEMO] : events

  const totalEvents = list.length
  const totalBudget = list.reduce((s, e) => s + Number(e.requirements?.budget_inr || 0), 0)
  const totalEstimated = list.reduce(
    (s, e) =>
      s + (e.plan?.budget?.categories || []).reduce((a: number, c: any) => a + Number(c.estimated || 0), 0),
    0
  )
  const totalActual = list.reduce(
    (s, e) => s + (e.expenses || []).reduce((a: number, x: any) => a + Number(x.amount || 0), 0),
    0
  )
  const budgetUtilisationPct = totalBudget > 0 ? Math.round(((totalActual || totalEstimated) / totalBudget) * 100) : 0

  const allTasks = list.flatMap(e =>
    (e.plan?.tasks || []).map((t: any) => ({ ...t, normStatus: normalizeStatus(t.status), eventName: e.name, eventId: e.id }))
  )
  const completedTasks = allTasks.filter(t => t.normStatus === 'Completed').length
  const taskCompletionPct = allTasks.length ? Math.round((completedTasks / allTasks.length) * 100) : 0

  const allRisks = list.flatMap(e =>
    (e.plan?.risks?.risks || []).map((r: any) => ({ ...r, eventName: e.name }))
  )
  const activeRisks = allRisks.filter(r => (r.status || 'Open') !== 'Resolved').length
  const highRisks = allRisks.filter(r => ['High', 'Critical'].includes(r.severity) && (r.status || 'Open') !== 'Resolved')

  const taskStatusData = [
    { name: 'Not Started', count: allTasks.filter(t => t.normStatus === 'Not Started').length, color: '#B9AA96' },
    { name: 'In Progress', count: allTasks.filter(t => t.normStatus === 'In Progress').length, color: '#12858F' },
    { name: 'Blocked', count: allTasks.filter(t => t.normStatus === 'Blocked').length, color: '#C25934' },
    { name: 'Completed', count: completedTasks, color: '#4E6B3A' },
  ]

  const budgetChartData = (list[0]?.plan?.budget?.categories || []).slice(0, 6).map((c: any) => ({
    name: c.name,
    Allocated: c.allocated,
    Estimated: c.estimated,
  }))

  const upcomingMilestones = allTasks
    .filter(t => t.milestone && t.normStatus !== 'Completed')
    .sort((a, b) => (b.deadline_days_before || 0) - (a.deadline_days_before || 0))
    .slice(0, 5)

  const pendingTasks = allTasks
    .filter(t => t.normStatus !== 'Completed')
    .slice(0, 5)

  const recentLogs = list
    .flatMap(e => (e.log || []).map((l: any) => ({ ...l, eventName: e.name })))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 6)

  const timelinePreview = (list[0]?.plan?.schedule?.days?.[0]?.sessions || []).slice(0, 5)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Overview"
        subtitle="Real-time intelligence across your event portfolio, budgets, execution tasks, and active risks."
        right={
          <>
            {isDemo && (
              <button
                onClick={seedDemo}
                className="inline-flex items-center gap-2 rounded-xl border border-sand bg-paper px-4 py-2 text-sm font-medium text-espresso transition hover:border-lagoon"
              >
                <Database className="h-4 w-4 text-lagoon-deep" />
                Load Demo Hackathon
              </button>
            )}
            <button
              onClick={() => setView('create')}
              className="inline-flex items-center gap-2 rounded-xl bg-lagoon px-4 py-2 text-sm font-medium text-paper transition hover:bg-lagoon-deep"
            >
              Create Event <ArrowRight className="h-4 w-4" />
            </button>
          </>
        }
      />

      {isDemo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-950">
          <div>
            <span className="font-semibold">Sample Data Mode:</span> Displaying preview metrics for{' '}
            <em>National AI and Technology Hackathon</em>. Load the full demo into SQLite or create your own event to persist changes.
          </div>
          <button
            onClick={seedDemo}
            className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-paper hover:bg-amber-950"
          >
            Persist Sample to Database
          </button>
        </div>
      )}

      {/* Top 5 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Total Events"
          value={totalEvents}
          hint={isDemo ? 'Sample preview' : `${list.filter(e => e.status === 'approved').length} approved`}
          icon={Calendar}
        />
        <StatCard
          label="Total Budget"
          value={inr(totalBudget)}
          hint={`Est. ${inr(totalEstimated)}`}
          icon={Wallet}
          tone="teal"
        />
        <StatCard
          label="Budget Utilisation"
          value={`${budgetUtilisationPct}%`}
          hint={totalActual > 0 ? `${inr(totalActual)} recorded` : 'Based on estimated spend'}
          icon={TrendingUp}
        />
        <StatCard
          label="Task Completion"
          value={`${taskCompletionPct}%`}
          hint={`${completedTasks} of ${allTasks.length} tasks done`}
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="Active Risks"
          value={activeRisks}
          hint={`${highRisks.length} high / critical`}
          icon={ShieldAlert}
          tone={highRisks.length > 0 ? 'warn' : 'default'}
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Budget Overview" subtitle="Allocated vs estimated expenditure across top categories">
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetChartData}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={v => `₹${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: any) => inr(v)} />
                <Legend />
                <Bar dataKey="Allocated" fill="#12858F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Estimated" fill="#C25934" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Task Execution Status" subtitle="Distribution across Not Started, In Progress, Blocked, and Completed">
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={taskStatusData.filter(d => d.count > 0)}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {taskStatusData
                      .filter(d => d.count > 0)
                      .map((d, i) => (
                        <Cell key={i} fill={d.color || COLORS[i % COLORS.length]} />
                      ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2.5">
              {taskStatusData.map(d => (
                <div key={d.name} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-espresso/80">{d.name}</span>
                    <span className="text-espresso/60">{d.count}</span>
                  </div>
                  <ProgressBar
                    pct={allTasks.length ? (d.count / allTasks.length) * 100 : 0}
                    color={
                      d.name === 'Completed'
                        ? 'bg-palm'
                        : d.name === 'Blocked'
                        ? 'bg-terra'
                        : d.name === 'In Progress'
                        ? 'bg-lagoon'
                        : 'bg-sand'
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      {/* Operational Lists */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          title="Upcoming Events & Deadlines"
          right={
            <button onClick={() => setView('events')} className="text-xs font-medium text-lagoon-deep hover:underline">
              All events
            </button>
          }
        >
          <div className="space-y-3">
            {list.slice(0, 3).map(e => (
              <div
                key={e.id}
                onClick={() => {
                  if (!e.demo) {
                    setAid(e.id)
                    setView('blueprint')
                  }
                }}
                className="cursor-pointer rounded-xl border border-sand/60 bg-cream/60 p-3 transition hover:border-lagoon"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-espresso">{e.name}</div>
                  <Badge value={e.status} />
                </div>
                <div className="mt-1 text-xs text-espresso/60">
                  {e.requirements?.location} · {e.requirements?.attendees} attendees · {e.requirements?.duration_days}d
                </div>
              </div>
            ))}
            <div className="pt-1">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-espresso/50">Next Milestones</div>
              {upcomingMilestones.length ? (
                <ul className="space-y-2 text-xs">
                  {upcomingMilestones.map(m => (
                    <li key={m.id + m.eventName} className="flex items-center justify-between gap-2">
                      <span className="truncate text-espresso/85">{m.title}</span>
                      <span className="shrink-0 rounded bg-cream px-2 py-0.5 text-espresso/60">
                        T-{m.deadline_days_before}d
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-espresso/55">All milestones completed.</p>
              )}
            </div>
          </div>
        </Panel>

        <Panel
          title="Pending Tasks & Risk Alerts"
          right={
            <button onClick={() => setView('tasks')} className="text-xs font-medium text-lagoon-deep hover:underline">
              Open board
            </button>
          }
        >
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-espresso/50">Open Priority Tasks</div>
              <ul className="space-y-2 text-xs">
                {pendingTasks.map(t => (
                  <li key={t.id + t.eventName} className="flex items-center justify-between gap-2 rounded-lg bg-cream/60 px-2.5 py-2">
                    <span className="truncate font-medium text-espresso/85">{t.title}</span>
                    <Badge value={t.normStatus === 'Blocked' ? 'Blocked' : t.priority} />
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-espresso/50">Critical & High Risks</div>
              {highRisks.length ? (
                <ul className="space-y-1.5 text-xs">
                  {highRisks.slice(0, 3).map((r, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 text-espresso/80">
                      <span className="flex items-center gap-1.5 truncate">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-terra" />
                        {r.title}
                      </span>
                      <Badge value={r.severity} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-espresso/55">No unresolved high/critical risks.</p>
              )}
            </div>
          </div>
        </Panel>

        <Panel title="Timeline Preview & Activity" subtitle="Day 1 highlights and latest audit trail">
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-espresso/50">
                <Clock className="h-3.5 w-3.5" /> Day 1 Schedule
              </div>
              {timelinePreview.length ? (
                <ol className="space-y-1.5 border-l-2 border-lagoon/40 pl-3 text-xs">
                  {timelinePreview.map((s: any, i: number) => (
                    <li key={i}>
                      <span className="font-semibold text-lagoon-deep">
                        {s.start}–{s.end}
                      </span>{' '}
                      <span className="text-espresso/85">{s.title}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-xs text-espresso/55">No sessions scheduled yet.</p>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-espresso/50">
                <Activity className="h-3.5 w-3.5" /> Recent Activity
              </div>
              <ul className="space-y-1.5 text-xs text-espresso/75">
                {recentLogs.map((l, i) => (
                  <li key={i} className="truncate">
                    • {l.action}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  )
}
