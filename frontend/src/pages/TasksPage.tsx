import { useMemo, useState } from 'react'
import { Plus, LayoutGrid, Table2, AlertCircle, Link2, Trash2, Edit3, X } from 'lucide-react'
import { send, j, inr, normalizeStatus } from '../api'
import { AppCtx, EventTask, TaskStatus } from '../types'
import { Panel, PageHeader, Badge, ProgressBar, EmptyState } from '../components/ui'

const STATUSES: TaskStatus[] = ['Not Started', 'In Progress', 'Blocked', 'Completed']
const DEPTS = ['All', 'Logistics', 'Finance', 'Marketing', 'Technical', 'Hospitality', 'Security', 'Registration', 'Sponsorship']

export default function TasksPage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [mode, setMode] = useState<'kanban' | 'table'>('kanban')
  const [prioFilter, setPrioFilter] = useState('All')
  const [deptFilter, setDeptFilter] = useState('All')
  const [sortBy, setSortBy] = useState<'deadline' | 'priority'>('deadline')
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState<EventTask | null>(null)
  const [draft, setDraft] = useState({
    title: '',
    description: '',
    owner: 'Operations Lead',
    department: 'Logistics',
    priority: 'Medium' as 'High' | 'Medium' | 'Low',
    deadline_days_before: 14,
    estimated_cost: 0,
    milestone: false,
    depends_on: '',
  })

  if (!ev) {
    return (
      <div>
        <PageHeader title="Tasks & Execution" subtitle="Kanban board, dependency tracking, and deadline control." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const rawTasks = ev.plan?.tasks || []
  const taskStatusMap = useMemo(() => {
    const m: Record<string, TaskStatus> = {}
    rawTasks.forEach(t => {
      m[t.title] = normalizeStatus(t.status)
    })
    return m
  }, [rawTasks])

  const enriched = useMemo(() => {
    return rawTasks
      .map(t => {
        const normStatus = normalizeStatus(t.status)
        const unresolvedDeps = (t.depends_on || []).filter(d => taskStatusMap[d] && taskStatusMap[d] !== 'Completed')
        const overdue = normStatus !== 'Completed' && t.deadline_days_before <= 3
        return { ...t, normStatus, unresolvedDeps, overdue }
      })
      .filter(t => (prioFilter === 'All' ? true : t.priority === prioFilter))
      .filter(t => (deptFilter === 'All' ? true : (t.department || 'Logistics') === deptFilter))
      .sort((a, b) => {
        if (sortBy === 'priority') {
          const rank: Record<string, number> = { High: 0, Medium: 1, Low: 2 }
          return (rank[a.priority] ?? 2) - (rank[b.priority] ?? 2)
        }
        return (b.deadline_days_before || 0) - (a.deadline_days_before || 0)
      })
  }, [rawTasks, taskStatusMap, prioFilter, deptFilter, sortBy])

  const doneCount = rawTasks.filter(t => normalizeStatus(t.status) === 'Completed').length
  const blockedCount = rawTasks.filter(t => normalizeStatus(t.status) === 'Blocked').length
  const pct = rawTasks.length ? Math.round((doneCount / rawTasks.length) * 100) : 0

  const updateStatus = async (tid: string, status: string) => {
    const updated = await send(`/api/events/${ev.id}/tasks/${tid}`, 'PATCH', { status })
    upsert(updated)
  }

  const createTask = async (e: any) => {
    e.preventDefault()
    if (!draft.title.trim()) return
    const deps = draft.depends_on
      .split(',')
      .map(x => x.trim())
      .filter(Boolean)
    const updated = await send(`/api/events/${ev.id}/tasks`, 'POST', {
      ...draft,
      depends_on: deps,
      status: 'Not Started',
    })
    upsert(updated)
    setShowNew(false)
    setDraft({
      title: '',
      description: '',
      owner: 'Operations Lead',
      department: 'Logistics',
      priority: 'Medium',
      deadline_days_before: 14,
      estimated_cost: 0,
      milestone: false,
      depends_on: '',
    })
  }

  const saveEdit = async (e: any) => {
    e.preventDefault()
    if (!editing) return
    const updated = await send(`/api/events/${ev.id}/tasks/${editing.id}`, 'PATCH', {
      title: editing.title,
      description: editing.description,
      owner: editing.owner,
      department: editing.department,
      priority: editing.priority,
      deadline_days_before: editing.deadline_days_before,
      estimated_cost: editing.estimated_cost,
      milestone: editing.milestone,
      status: editing.status,
    })
    upsert(updated)
    setEditing(null)
  }

  const removeTask = async (tid: string) => {
    if (!confirm('Delete this task?')) return
    const updated = await j(`/api/events/${ev.id}/tasks/${tid}`, { method: 'DELETE' })
    upsert(updated)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks & Execution"
        subtitle={`${ev.name} · ${doneCount}/${rawTasks.length} completed (${pct}%) · ${blockedCount} blocked`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-sand bg-paper p-0.5 text-xs">
              <button
                onClick={() => setMode('kanban')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium ${mode === 'kanban' ? 'bg-lagoon text-paper' : 'text-espresso/70'}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Kanban
              </button>
              <button
                onClick={() => setMode('table')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium ${mode === 'table' ? 'bg-lagoon text-paper' : 'text-espresso/70'}`}
              >
                <Table2 className="h-3.5 w-3.5" /> Table
              </button>
            </div>
            <button
              onClick={() => setShowNew(s => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep"
            >
              <Plus className="h-4 w-4" /> New Task
            </button>
          </div>
        }
      />

      {/* Progress & Filters */}
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[14rem] flex-1">
            <div className="mb-1 flex justify-between text-xs font-medium text-espresso/75">
              <span>Overall Execution Progress</span>
              <span>{pct}%</span>
            </div>
            <ProgressBar pct={pct} color="bg-palm" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={prioFilter} onChange={e => setPrioFilter(e.target.value)} className="rounded-xl border border-sand bg-cream px-3 py-2">
              <option value="All">All Priorities</option>
              <option value="High">High Priority</option>
              <option value="Medium">Medium Priority</option>
              <option value="Low">Low Priority</option>
            </select>
            <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className="rounded-xl border border-sand bg-cream px-3 py-2">
              {DEPTS.map(d => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Departments' : d}
                </option>
              ))}
            </select>
            <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} className="rounded-xl border border-sand bg-cream px-3 py-2">
              <option value="deadline">Sort: Deadline</option>
              <option value="priority">Sort: Priority</option>
            </select>
          </div>
        </div>
      </Panel>

      {/* Create Task Inline Form */}
      {showNew && (
        <Panel title="Create Operational Task" right={<button onClick={() => setShowNew(false)}><X className="h-4 w-4" /></button>}>
          <form onSubmit={createTask} className="grid gap-3 sm:grid-cols-3">
            <input required value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="Task title *" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm sm:col-span-2" />
            <select value={draft.department} onChange={e => setDraft({ ...draft, department: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm">
              {DEPTS.filter(d => d !== 'All').map(d => <option key={d}>{d}</option>)}
            </select>
            <input value={draft.owner} onChange={e => setDraft({ ...draft, owner: e.target.value })} placeholder="Owner" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
            <select value={draft.priority} onChange={e => setDraft({ ...draft, priority: e.target.value as any })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm">
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={draft.deadline_days_before} onChange={e => setDraft({ ...draft, deadline_days_before: +e.target.value })} placeholder="Days before" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
              <input type="number" value={draft.estimated_cost} onChange={e => setDraft({ ...draft, estimated_cost: +e.target.value })} placeholder="Est. cost ₹" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
            </div>
            <input value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} placeholder="Task description" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm sm:col-span-2" />
            <input value={draft.depends_on} onChange={e => setDraft({ ...draft, depends_on: e.target.value })} placeholder="Dependencies (comma-separated titles)" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
            <div className="flex items-center justify-between sm:col-span-3">
              <label className="flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={draft.milestone} onChange={e => setDraft({ ...draft, milestone: e.target.checked })} />
                Flag as Key Milestone
              </label>
              <button type="submit" className="rounded-xl bg-lagoon px-5 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep">
                Save Task
              </button>
            </div>
          </form>
        </Panel>
      )}

      {/* Edit Task Modal */}
      {editing && (
        <Panel title={`Edit Task: ${editing.title}`} right={<button onClick={() => setEditing(null)}><X className="h-4 w-4" /></button>} className="border-lagoon">
          <form onSubmit={saveEdit} className="grid gap-3 sm:grid-cols-3">
            <input required value={editing.title} onChange={e => setEditing({ ...editing, title: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm sm:col-span-2" />
            <select value={normalizeStatus(editing.status)} onChange={e => setEditing({ ...editing, status: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm">
              {STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
            <input value={editing.owner || ''} onChange={e => setEditing({ ...editing, owner: e.target.value })} placeholder="Owner" className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
            <select value={editing.department || 'Logistics'} onChange={e => setEditing({ ...editing, department: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm">
              {DEPTS.filter(d => d !== 'All').map(d => <option key={d}>{d}</option>)}
            </select>
            <select value={editing.priority} onChange={e => setEditing({ ...editing, priority: e.target.value as any })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm">
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
            <input type="number" value={editing.deadline_days_before} onChange={e => setEditing({ ...editing, deadline_days_before: +e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
            <input type="number" value={editing.estimated_cost || 0} onChange={e => setEditing({ ...editing, estimated_cost: +e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm" />
            <input value={editing.description} onChange={e => setEditing({ ...editing, description: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-sm sm:col-span-3" />
            <div className="flex justify-end gap-2 sm:col-span-3">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-sand px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-xl bg-lagoon px-5 py-2 text-xs font-medium text-paper">Save Changes</button>
            </div>
          </form>
        </Panel>
      )}

      {/* Kanban View */}
      {mode === 'kanban' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STATUSES.map(col => {
            const colTasks = enriched.filter(t => t.normStatus === col)
            return (
              <div key={col} className="flex flex-col rounded-2xl border border-sand/60 bg-cream/60 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-espresso/75">{col}</span>
                  <span className="rounded-full bg-paper px-2 py-0.5 text-xs font-semibold text-espresso/70">{colTasks.length}</span>
                </div>
                <div className="space-y-3">
                  {colTasks.map(t => (
                    <div key={t.id} className="rounded-xl border border-sand/70 bg-paper p-3.5 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-semibold text-espresso">{t.title}</div>
                        <div className="flex shrink-0 gap-1">
                          <button onClick={() => setEditing(t)} className="text-espresso/40 hover:text-lagoon-deep" title="Edit task"><Edit3 className="h-3.5 w-3.5" /></button>
                          <button onClick={() => removeTask(t.id)} className="text-espresso/40 hover:text-terra" title="Delete task"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                      {t.description && <p className="mt-1 line-clamp-2 text-xs text-espresso/65">{t.description}</p>}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Badge value={t.priority} />
                        {t.milestone && <span className="rounded-full bg-lagoon/10 px-2 py-0.5 text-[11px] font-medium text-lagoon-deep">Milestone</span>}
                        <span className="rounded-full bg-cream px-2 py-0.5 text-[11px] text-espresso/70">{t.department || 'Logistics'}</span>
                      </div>
                      {(t.unresolvedDeps.length > 0 || t.overdue) && (
                        <div className="mt-2 space-y-1 text-[11px]">
                          {t.unresolvedDeps.length > 0 && (
                            <div className="flex items-center gap-1 text-terra">
                              <Link2 className="h-3 w-3 shrink-0" /> Blocked by: {t.unresolvedDeps[0]}
                            </div>
                          )}
                          {t.overdue && (
                            <div className="flex items-center gap-1 text-amber-800">
                              <AlertCircle className="h-3 w-3 shrink-0" /> Urgent deadline (T-{t.deadline_days_before}d)
                            </div>
                          )}
                        </div>
                      )}
                      <div className="mt-3 flex items-center justify-between border-t border-sand/50 pt-2.5 text-[11px] text-espresso/60">
                        <span>{t.owner || 'Unassigned'} · T-{t.deadline_days_before}d</span>
                        <select
                          value={t.normStatus}
                          onChange={e => updateStatus(t.id, e.target.value)}
                          className="rounded-lg border border-sand bg-cream px-2 py-1 text-[11px] font-medium text-espresso"
                        >
                          {STATUSES.map(s => <option key={s}>{s}</option>)}
                        </select>
                      </div>
                    </div>
                  ))}
                  {!colTasks.length && <div className="rounded-xl border border-dashed border-sand p-4 text-center text-xs text-espresso/45">No tasks</div>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-sand/70 text-espresso/60">
                  <th className="py-2.5 pr-3">Task</th>
                  <th className="py-2.5 pr-3">Department</th>
                  <th className="py-2.5 pr-3">Owner</th>
                  <th className="py-2.5 pr-3">Priority</th>
                  <th className="py-2.5 pr-3">Deadline</th>
                  <th className="py-2.5 pr-3">Est. Cost</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand/50">
                {enriched.map(t => (
                  <tr key={t.id} className="hover:bg-cream/40">
                    <td className="py-3 pr-3">
                      <div className="font-medium text-espresso">{t.title}</div>
                      {t.unresolvedDeps.length > 0 && <div className="text-[11px] text-terra">Depends on: {t.unresolvedDeps.join(', ')}</div>}
                    </td>
                    <td className="py-3 pr-3">{t.department || 'Logistics'}</td>
                    <td className="py-3 pr-3">{t.owner || 'Unassigned'}</td>
                    <td className="py-3 pr-3"><Badge value={t.priority} /></td>
                    <td className="py-3 pr-3">T-{t.deadline_days_before} days</td>
                    <td className="py-3 pr-3">{t.estimated_cost ? inr(t.estimated_cost) : '—'}</td>
                    <td className="py-3 pr-3">
                      <select
                        value={t.normStatus}
                        onChange={e => updateStatus(t.id, e.target.value)}
                        className="rounded-lg border border-sand bg-cream px-2 py-1 text-xs"
                      >
                        {STATUSES.map(s => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <button onClick={() => setEditing(t)} className="mr-2 text-espresso/50 hover:text-lagoon-deep"><Edit3 className="inline h-3.5 w-3.5" /></button>
                      <button onClick={() => removeTask(t.id)} className="text-espresso/50 hover:text-terra"><Trash2 className="inline h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}
