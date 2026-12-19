import { useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { Trash2, AlertTriangle } from 'lucide-react'
import { send, j, inr } from './api'
import { DEMO } from './demo'

const COLORS = ['#12858F', '#566F3E', '#C8663F', '#CDBBA4', '#0B4F57', '#8a6a4f', '#6fa9a8']
export const Panel = ({ title, children, right }: any) => (
  <section className="rounded-2xl bg-paper p-5 shadow-[0_1px_0_rgba(42,33,27,.08),0_8px_24px_-12px_rgba(42,33,27,.25)]">
    <div className="mb-4 flex items-center justify-between"><h3 className="text-xl font-semibold">{title}</h3>{right}</div>{children}
  </section>
)
export const Empty = ({ setView, text }: any) => (
  <div className="mx-auto max-w-md rounded-2xl bg-paper p-10 text-center">
    <h2 className="text-2xl font-semibold">Nothing to show yet</h2><p className="mt-2 text-espresso/70">{text || 'Describe an event and the agents will build a plan.'}</p>
    <button onClick={() => setView('planner')} className="mt-5 rounded-full bg-lagoon px-6 py-2.5 text-paper hover:bg-lagoon-deep">Plan an event</button>
  </div>
)
const Badge = ({ v }: { v: string }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${v === 'High' ? 'bg-terra/20 text-terra' : v === 'Medium' ? 'bg-sand text-espresso' : 'bg-palm/20 text-palm'}`}>{v}</span>
)
const Stat = ({ l, v }: any) => <div className="rounded-2xl bg-paper p-5"><div className="text-sm text-espresso/60">{l}</div><div className="mt-1 font-display text-3xl font-semibold">{v}</div></div>
const Bar2 = ({ pct }: { pct: number }) => <div className="h-2 rounded-full bg-sand/70"><div className="h-2 rounded-full bg-lagoon transition-all" style={{ width: pct + '%' }} /></div>

// ---------------- Overview ----------------
export function Overview({ events, setView }: any) {
  const demo = !events.length
  const list = demo ? [DEMO] : events
  const tasks = list.flatMap((e: any) => e.plan.tasks)
  const done = tasks.filter((t: any) => t.status === 'done').length
  const alloc = list.reduce((s: number, e: any) => s + e.plan.budget.categories.reduce((a: number, c: any) => a + c.allocated, 0), 0)
  const miles = list.flatMap((e: any) => e.plan.tasks.filter((t: any) => t.milestone && t.status !== 'done').map((t: any) => ({ ...t, ev: e.name }))).sort((a: any, b: any) => b.deadline_days_before - a.deadline_days_before).slice(0, 5)
  const risks = list.flatMap((e: any) => e.plan.risks.risks.filter((r: any) => r.severity === 'High' || r.probability === 'High').map((r: any) => ({ ...r, ev: e.name })))
  const logs = list.flatMap((e: any) => e.log || []).sort((a: any, b: any) => b.at.localeCompare(a.at)).slice(0, 6)
  const data = [{ n: 'To do', v: tasks.filter((t: any) => t.status === 'todo').length }, { n: 'In progress', v: tasks.filter((t: any) => t.status === 'in_progress').length }, { n: 'Done', v: done }]
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-4xl font-semibold">Overview</h1>
        {demo && <span className="rounded-full bg-terra/20 px-3 py-1 text-xs font-medium text-terra">Sample data. Plan your own event to replace it.</span>}</div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat l="Active events" v={list.length} /><Stat l="Allocated budget" v={inr(alloc)} /><Stat l="Pending tasks" v={tasks.length - done} /><Stat l="Completed tasks" v={done} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Task progress"><div className="h-48"><ResponsiveContainer><BarChart data={data}><XAxis dataKey="n" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="v" radius={[6, 6, 0, 0]}>{data.map((_, i) => <Cell key={i} fill={['#CDBBA4', '#12858F', '#566F3E'][i]} />)}</Bar></BarChart></ResponsiveContainer></div></Panel>
        <Panel title="Upcoming milestones">{miles.length ? <ul className="space-y-2 text-sm">{miles.map((m: any) => <li key={m.id + m.ev} className="flex justify-between gap-3"><span>{m.title}</span><span className="text-espresso/60">{m.deadline_days_before} days before</span></li>)}</ul> : <p className="text-sm text-espresso/60">No open milestones.</p>}</Panel>
        <Panel title="Risk alerts">{risks.length ? <ul className="space-y-2 text-sm">{risks.map((r: any, i: number) => <li key={i} className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-terra" />{r.title}</li>)}</ul> : <p className="text-sm text-espresso/60">No high-severity risks.</p>}</Panel>
        <Panel title="Recent AI activity"><ul className="space-y-2 text-sm">{logs.map((l: any, i: number) => <li key={i}>{l.action}<span className="ml-2 text-xs text-espresso/50">{new Date(l.at).toLocaleString()}</span></li>)}</ul></Panel>
      </div>
      {demo && <button onClick={() => setView('planner')} className="rounded-full bg-lagoon px-6 py-2.5 text-paper hover:bg-lagoon-deep">Plan a real event</button>}
    </div>
  )
}

// ---------------- My Events ----------------
export function EventsView({ events, setAid, setView, reload }: any) {
  if (!events.length) return <Empty setView={setView} />
  return (
    <div className="space-y-5"><h1 className="text-4xl font-semibold">My Events</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {events.map((e: any) => {
          const t = e.plan.tasks, d = t.filter((x: any) => x.status === 'done').length
          return (<div key={e.id} className="rounded-2xl bg-paper p-5">
            <div className="flex items-start justify-between gap-3"><h3 className="text-xl font-semibold">{e.name}</h3><Badge v={e.status === 'approved' ? 'Low' : 'Medium'} /></div>
            <p className="mt-1 text-sm text-espresso/60">{e.requirements.location}, {e.requirements.attendees} attendees, {inr(e.requirements.budget_inr)}</p>
            <div className="mt-4"><Bar2 pct={t.length ? d / t.length * 100 : 0} /><p className="mt-1 text-xs text-espresso/60">{d}/{t.length} tasks done</p></div>
            <div className="mt-4 flex gap-3">
              <button onClick={() => { setAid(e.id); setView('planner') }} className="rounded-full bg-lagoon px-5 py-2 text-sm text-paper hover:bg-lagoon-deep">Open</button>
              <button aria-label="Delete event" onClick={async () => { if (confirm('Delete this event?')) { await j('/api/events/' + e.id, { method: 'DELETE' }); setAid(null); reload() } }} className="rounded-full border border-sand p-2 text-espresso/60 hover:text-terra"><Trash2 className="h-4 w-4" /></button>
            </div></div>)
        })}
      </div></div>
  )
}

// ---------------- Tasks ----------------
export function TasksBody({ ev, upsert, roadmap }: any) {
  const tasks = [...ev.plan.tasks].sort((a, b) => b.deadline_days_before - a.deadline_days_before)
  const done = tasks.filter(t => t.status === 'done').length
  const set = async (id: string, status: string) => upsert(await send(`/api/events/${ev.id}/tasks/${id}`, 'PATCH', { status }))
  return (<div>
    <Bar2 pct={tasks.length ? done / tasks.length * 100 : 0} /><p className="mb-4 mt-1 text-sm text-espresso/60">{done} of {tasks.length} completed</p>
    <ul className="divide-y divide-sand/60">{tasks.map(t => (
      <li key={t.id} className="flex flex-wrap items-center gap-3 py-3">
        <div className="min-w-[14rem] flex-1"><div className={`font-medium ${t.status === 'done' ? 'line-through opacity-50' : ''}`}>{t.milestone && <span className="mr-2 rounded bg-lagoon/15 px-1.5 text-xs text-lagoon-deep">Milestone</span>}{t.title}</div>
          {!roadmap && <p className="text-sm text-espresso/60">{t.description}</p>}
          {t.depends_on?.length > 0 && <p className="text-xs text-espresso/50">Depends on: {t.depends_on.join(', ')}</p>}</div>
        <Badge v={t.priority} /><span className="w-28 text-sm text-espresso/60">{t.deadline_days_before} days before</span>
        <select value={t.status} onChange={e => set(t.id, e.target.value)} className="rounded-lg border border-sand bg-cream px-2 py-1 text-sm" aria-label="Task status">
          <option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Completed</option></select>
      </li>))}</ul></div>)
}
export const TasksView = ({ ev, upsert, setView }: any) => !ev ? <Empty setView={setView} /> : <div className="space-y-5"><h1 className="text-4xl font-semibold">Tasks</h1><Panel title={ev.name}><TasksBody ev={ev} upsert={upsert} /></Panel></div>

// ---------------- Budget ----------------
export function BudgetBody({ ev, upsert }: any) {
  const b = ev.plan.budget, total = ev.requirements.budget_inr
  const [cats, setCats] = useState<any[]>(b.categories)
  const alloc = cats.reduce((s, c) => s + c.allocated, 0), est = cats.reduce((s, c) => s + c.estimated, 0)
  const over = alloc + b.contingency > total
  const save = async (next: any[]) => upsert(await send(`/api/events/${ev.id}/plan`, 'PUT', { budget: { ...b, categories: next } }))
  return (<div className="space-y-5">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat l="Total budget" v={inr(total)} /><Stat l="Estimated spend" v={inr(est)} /><Stat l="Remaining" v={inr(total - est)} /><Stat l="Contingency" v={inr(b.contingency)} /></div>
    {(over || est > total) && <div className="rounded-xl border border-terra/40 bg-terra/10 p-3 text-sm">Allocations plus contingency exceed the total budget by {inr(alloc + b.contingency - total)}. Reduce a category.</div>}
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="h-64"><ResponsiveContainer><PieChart><Pie data={[...cats.map(c => ({ name: c.name, v: c.allocated })), { name: 'Contingency', v: b.contingency }]} dataKey="v" innerRadius={55} outerRadius={95} paddingAngle={2}>{cats.concat([0 as any]).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v: any) => inr(v)} /><Legend /></PieChart></ResponsiveContainer></div>
      <div className="h-64"><ResponsiveContainer><BarChart data={cats}><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tickFormatter={(v: any) => v / 1000 + 'k'} /><Tooltip formatter={(v: any) => inr(v)} /><Legend /><Bar dataKey="allocated" fill="#12858F" radius={[4, 4, 0, 0]} /><Bar dataKey="estimated" fill="#C8663F" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
    </div>
    <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-espresso/60"><th className="py-2">Category</th><th>Allocated (editable)</th><th>Estimated</th><th>Notes</th></tr></thead><tbody>
      {cats.map((c, i) => (<tr key={c.name} className="border-t border-sand/60"><td className="py-2 font-medium">{c.name}</td>
        <td><input type="number" value={c.allocated} onChange={e => setCats(cats.map((x, k) => k === i ? { ...x, allocated: +e.target.value } : x))} onBlur={() => save(cats)} className="w-32 rounded-lg border border-sand bg-cream px-2 py-1" aria-label={`${c.name} allocation`} /></td>
        <td className={c.estimated > c.allocated ? 'text-terra' : ''}>{inr(c.estimated)}</td><td className="text-espresso/60">{c.notes}</td></tr>))}</tbody></table></div>
    {b.warnings.length > 0 && <ul className="space-y-1 text-sm">{b.warnings.map((w: string) => <li key={w} className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0 text-terra" />{w}</li>)}</ul>}
    {b.optimizations.length > 0 && <div><h4 className="font-semibold">Cost optimisation</h4><ul className="list-disc pl-5 text-sm text-espresso/80">{b.optimizations.map((w: string) => <li key={w}>{w}</li>)}</ul></div>}
  </div>)
}
export const BudgetView = ({ ev, upsert, setView }: any) => !ev ? <Empty setView={setView} /> : <div className="space-y-5"><h1 className="text-4xl font-semibold">Budget</h1><Panel title={ev.name}><BudgetBody key={ev.id + ev.log.length} ev={ev} upsert={upsert} /></Panel></div>

// ---------------- Schedule ----------------
export function ScheduleBody({ ev, upsert }: any) {
  const s = ev.plan.schedule
  const rename = async (di: number, si: number, title: string) => {
    const next = JSON.parse(JSON.stringify(s)); next.days[di].sessions[si].title = title
    upsert(await send(`/api/events/${ev.id}/plan`, 'PUT', { schedule: next }))
  }
  return (<div className="space-y-5">
    {s.conflicts.length > 0 ? <div className="rounded-xl border border-terra/40 bg-terra/10 p-3 text-sm"><b>Schedule conflicts</b><ul className="list-disc pl-5">{s.conflicts.map((c: string) => <li key={c}>{c}</li>)}</ul></div>
      : <div className="rounded-xl bg-palm/15 p-3 text-sm text-palm">No schedule conflicts detected.</div>}
    <div className="grid gap-5 lg:grid-cols-2">{s.days.map((d: any, di: number) => (
      <div key={d.day}><h4 className="mb-2 text-lg font-semibold">Day {d.day}</h4>
        <ol className="space-y-1.5 border-l-2 border-lagoon/40 pl-4">{d.sessions.map((x: any, si: number) => (
          <li key={si} className="text-sm"><span className="mr-2 font-medium text-lagoon-deep">{x.start}-{x.end}</span>
            <input defaultValue={x.title} onBlur={e => e.target.value !== x.title && rename(di, si, e.target.value)} className="w-[60%] rounded bg-transparent px-1 hover:bg-cream focus:bg-cream" aria-label="Session title" />
            <span className="ml-1 text-espresso/50">{x.kind}{x.speaker ? `, ${x.speaker}` : ''}</span></li>))}</ol></div>))}</div>
    {s.notes && <p className="text-sm text-espresso/70">{s.notes}</p>}
    <div><h4 className="mb-2 text-lg font-semibold">Milestone deadlines</h4><ul className="space-y-1 text-sm">{ev.plan.tasks.filter((t: any) => t.milestone).sort((a: any, b: any) => b.deadline_days_before - a.deadline_days_before).map((t: any) => <li key={t.id}>{t.deadline_days_before} days before: {t.title}</li>)}</ul></div>
  </div>)
}
export const ScheduleView = ({ ev, upsert, setView }: any) => !ev ? <Empty setView={setView} /> : <div className="space-y-5"><h1 className="text-4xl font-semibold">Schedule</h1><Panel title={ev.name}><ScheduleBody ev={ev} upsert={upsert} /></Panel></div>

// ---------------- Risks ----------------
export function RisksBody({ ev }: any) {
  const r = ev.plan.risks
  return (<div className="space-y-4">
    {r.risks.map((x: any) => (<div key={x.title} className="rounded-xl border border-sand/70 p-4">
      <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">{x.title}</h4><span className="text-xs text-espresso/60">Probability</span><Badge v={x.probability} /><span className="text-xs text-espresso/60">Severity</span><Badge v={x.severity} /></div>
      <p className="mt-2 text-sm"><b>Impact:</b> {x.impact}</p><p className="text-sm"><b>Mitigation:</b> {x.mitigation}</p><p className="text-sm"><b>If it happens:</b> {x.contingency}</p></div>))}
    {r.missing_resources.length > 0 && <div><h4 className="font-semibold">Missing resources</h4><ul className="list-disc pl-5 text-sm">{r.missing_resources.map((m: string) => <li key={m}>{m}</li>)}</ul></div>}
  </div>)
}
export const RisksView = ({ ev, setView }: any) => !ev ? <Empty setView={setView} /> : <div className="space-y-5"><h1 className="text-4xl font-semibold">Risk Intelligence</h1><Panel title={ev.name}><RisksBody ev={ev} /></Panel></div>

// ---------------- Settings ----------------
export function SettingsView({ health }: any) {
  return (<div className="max-w-xl space-y-5"><h1 className="text-4xl font-semibold">Settings</h1>
    <Panel title="AI configuration">
      {!health ? <p className="text-terra">Backend not reachable.</p> : health.ai_configured
        ? <p className="text-palm">AI provider: {health.provider} · Model: {health.model}</p>
        : <p className="text-terra">AI provider is not configured. Check backend/.env and make sure the selected provider is running.</p>}
      <p className="mt-3 text-sm text-espresso/60">EventPilot can run with a local Ollama model; no paid API key is required in local mode.</p></Panel></div>)
}
