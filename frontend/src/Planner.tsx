import { useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Loader2, Circle, Send } from 'lucide-react'
import { stream, send, inr } from './api'
import { Panel, TasksBody, BudgetBody, ScheduleBody, RisksBody } from './Views'

const STAGES: [string, string][] = [['understand', 'Understanding requirements'], ['planning', 'Creating event blueprint'], ['budgeting', 'Calculating budget'],
  ['scheduling', 'Optimizing schedule'], ['risk_check', 'Assessing risks'], ['finalize', 'Finalizing the plan']]
const EXAMPLES = [
  'I want to organize a two-day technology conference in Bhubaneswar for 300 attendees with a budget of ₹5,00,000. Include speakers, venue, food, accommodation, registration, and a complete schedule.',
  'Plan a one-day college cultural fest in Bengaluru for 800 students with a budget of ₹3 lakh.',
  'Organise a 3-day corporate offsite in Goa for 60 employees with a budget of ₹8 lakh.',
]

export default function Planner({ ev, upsert, setView }: any) {
  const [prompt, setPrompt] = useState('')
  const [stages, setStages] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<any>(null)
  const [clarify, setClarify] = useState<any>(null)
  const [answer, setAnswer] = useState('')
  const [change, setChange] = useState('')
  const [q, setQ] = useState('')
  const [wi, setWi] = useState<any>(null)

  const run = async (url: string, body: any) => {
    setBusy(true); setErr(null); setStages({}); setClarify(null); setWi(null)
    try {
      await stream(url, body, e => {
        if (e.type === 'agent') setStages(s => ({ ...s, [e.node]: e.status }))
        else if (e.type === 'clarify') setClarify(e.requirements)
        else if (e.type === 'saved' || e.type === 'pending') { upsert(e.event); if (e.type === 'saved') { setPrompt(''); setAnswer('') } }
        else if (e.type === 'error') setErr(e)
      })
    } catch (x: any) { setErr({ message: x.message }) }
    setBusy(false)
  }
  const create = (text: string) => text.trim() && run('/api/plan/stream', { prompt: text })
  const replan = (c: string) => c.trim() && run(`/api/events/${ev.id}/replan/stream`, { change: c })
  const approve = async (accept: boolean) => upsert(await send(`/api/events/${ev.id}/approve`, 'POST', { accept }))
  const ask = async () => { setBusy(true); setErr(null); try { setWi(await send(`/api/events/${ev.id}/whatif`, 'POST', { question: q })) } catch (x: any) { setErr({ message: x.message }) } setBusy(false) }
  const [edit, setEdit] = useState<any>(null)
  const applyEdit = () => {
    const r = ev.requirements, parts: string[] = []
    if (edit.attendees && +edit.attendees !== r.attendees) parts.push(`audience size to ${edit.attendees}`)
    if (edit.budget_inr && +edit.budget_inr !== r.budget_inr) parts.push(`budget to ₹${edit.budget_inr}`)
    if (edit.duration_days && +edit.duration_days !== r.duration_days) parts.push(`duration to ${edit.duration_days} days`)
    if (edit.location && edit.location !== r.location) parts.push(`location to ${edit.location}`)
    if (parts.length) replan('Change ' + parts.join(', ') + '.'); setEdit(null)
  }
  const p = ev?.pending

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-4xl font-semibold">AI Event Planner</h1>
      <Panel title="Describe your event">
        <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={4} placeholder="Describe your event in plain English: type, place, audience, budget, what you need."
          className="w-full resize-none rounded-xl border border-sand bg-cream p-4 outline-none focus:border-lagoon" aria-label="Event description" />
        <div className="mt-3 flex flex-wrap gap-2">{EXAMPLES.map(x => <button key={x} onClick={() => setPrompt(x)} className="max-w-xs truncate rounded-full border border-sand px-3 py-1 text-xs hover:border-lagoon hover:text-lagoon-deep">{x}</button>)}</div>
        <button disabled={busy || !prompt.trim()} onClick={() => create(prompt)} className="mt-4 flex items-center gap-2 rounded-full bg-lagoon px-6 py-2.5 text-paper transition hover:bg-lagoon-deep disabled:opacity-50"><Send className="h-4 w-4" />Generate plan</button>
      </Panel>

      {err && <div role="alert" className={`rounded-xl border p-4 text-sm ${err.code === 'no_key' ? 'border-lagoon/40 bg-lagoon/10' : 'border-terra/40 bg-terra/10'}`}>
        <b>{err.code === 'no_key' ? 'AI is not configured' : 'Something went wrong'}</b><p className="mt-1">{err.message}</p></div>}

      {(busy || Object.keys(stages).length > 0) && (
        <Panel title="Agent activity"><ul className="grid gap-2 sm:grid-cols-2">{STAGES.map(([k, l]) => {
          const s = stages[k]
          return (<li key={k} className="flex items-center gap-3 text-sm">{s === 'done' ? <Check className="h-4 w-4 text-palm" /> : s === 'running' ? <Loader2 className="h-4 w-4 animate-spin text-lagoon" /> : <Circle className="h-4 w-4 text-sand" />}<span className={s ? '' : 'text-espresso/40'}>{l}</span></li>)
        })}</ul></Panel>)}

      {clarify && (
        <Panel title="A few details are missing">
          <ul className="mb-3 list-disc space-y-1 pl-5 text-sm">{clarify.questions.map((x: string) => <li key={x}>{x}</li>)}</ul>
          <textarea value={answer} onChange={e => setAnswer(e.target.value)} rows={2} placeholder="Answer here" className="w-full rounded-xl border border-sand bg-cream p-3" aria-label="Answers" />
          <button disabled={busy || !answer.trim()} onClick={() => create(prompt + '\n' + answer)} className="mt-3 rounded-full bg-lagoon px-6 py-2 text-paper disabled:opacity-50">Continue planning</button></Panel>)}

      {ev && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
          {p ? (
            <Panel title="Replanned version awaiting your approval">
              <p className="text-sm text-espresso/60">Change: {p.change}</p>
              <p className="mt-2">{p.explanation.summary}</p>
              <ul className="mt-2 list-disc pl-5 text-sm">{p.explanation.impacts.map((x: string) => <li key={x}>{x}</li>)}</ul>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-xl bg-cream p-3"><b>Estimated spend</b><br />{inr(p.diff.estimated_total[0])} to {inr(p.diff.estimated_total[1])}</div>
                <div className="rounded-xl bg-cream p-3"><b>Tasks</b><br />+{p.diff.tasks_added.length} added, -{p.diff.tasks_removed.length} removed</div>
                <div className="rounded-xl bg-cream p-3"><b>New risks</b><br />{p.diff.risks_added.length ? p.diff.risks_added.join(', ') : 'None'}</div></div>
              <div className="mt-4 flex gap-3"><button onClick={() => approve(true)} className="rounded-full bg-lagoon px-6 py-2 text-paper hover:bg-lagoon-deep">Approve changes</button>
                <button onClick={() => approve(false)} className="rounded-full border border-sand px-6 py-2">Keep current plan</button></div></Panel>
          ) : (
            <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${ev.status === 'approved' ? 'bg-palm/15' : 'bg-sand/60'}`}>
              <span className="text-sm">{ev.status === 'approved' ? 'You approved this plan.' : 'This plan is a draft. Review it, then approve or ask the team to regenerate.'}</span>
              <div className="flex gap-3">{ev.status !== 'approved' && <button onClick={() => approve(true)} className="rounded-full bg-lagoon px-5 py-2 text-sm text-paper hover:bg-lagoon-deep">Approve plan</button>}
                <button disabled={busy} onClick={() => replan('Regenerate the plan with a fresh approach while keeping all requirements.')} className="rounded-full border border-espresso/30 px-5 py-2 text-sm disabled:opacity-50">Regenerate</button></div></div>)}

          <Panel title="Event overview" right={<button onClick={() => setEdit(edit ? null : { ...ev.requirements })} className="text-sm text-lagoon-deep underline">{edit ? 'Cancel' : 'Edit details'}</button>}>
            <h2 className="text-3xl font-semibold">{ev.name}</h2>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-espresso/70"><span>{ev.requirements.event_type}</span><span>{ev.requirements.location}</span><span>{ev.requirements.attendees} attendees</span><span>{ev.requirements.duration_days} days</span><span>{inr(ev.requirements.budget_inr)}</span></div>
            {edit && (<div className="mt-4 grid gap-3 sm:grid-cols-4">{[['attendees', 'Attendees'], ['budget_inr', 'Budget (₹)'], ['duration_days', 'Days'], ['location', 'Location']].map(([k, l]) => (
              <label key={k} className="text-xs">{l}<input value={edit[k]} onChange={e => setEdit({ ...edit, [k]: e.target.value })} className="mt-1 w-full rounded-lg border border-sand bg-cream px-2 py-1.5 text-sm" /></label>))}
              <button onClick={applyEdit} className="rounded-full bg-lagoon px-5 py-2 text-sm text-paper sm:col-span-4 sm:w-fit">Replan with these details</button></div>)}
            <p className="mt-4">{ev.plan.summary}</p><p className="mt-2 text-sm text-espresso/70">{ev.plan.overview}</p>
            {ev.plan.conflicts_found.length > 0 && <ul className="mt-3 list-disc pl-5 text-sm text-terra">{ev.plan.conflicts_found.map((c: string) => <li key={c}>{c}</li>)}</ul>}
          </Panel>

          <Panel title="Change a requirement"><div className="flex flex-wrap gap-3">
            <input value={change} onChange={e => setChange(e.target.value)} placeholder="e.g. Increase the audience from 300 to 500" className="min-w-[16rem] flex-1 rounded-xl border border-sand bg-cream px-4 py-2.5" aria-label="Requirement change" />
            <button disabled={busy || !change.trim()} onClick={() => { replan(change); setChange('') }} className="rounded-full bg-lagoon px-6 py-2.5 text-paper hover:bg-lagoon-deep disabled:opacity-50">Replan</button></div>
            <p className="mt-2 text-xs text-espresso/60">The agents rerun, and you review exactly what changed before anything is applied.</p></Panel>

          <Panel title="What-if analysis"><div className="flex flex-wrap gap-3">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="What if the budget decreases by 20%?" className="min-w-[16rem] flex-1 rounded-xl border border-sand bg-cream px-4 py-2.5" aria-label="What-if question" />
            <button disabled={busy || !q.trim()} onClick={ask} className="rounded-full border border-lagoon px-6 py-2.5 text-lagoon-deep disabled:opacity-50">Analyse</button></div>
            {wi && <div className="mt-4 space-y-2 text-sm"><p>{wi.assessment}</p><p><b>Budget:</b> {wi.budget_impact}</p><p><b>Schedule:</b> {wi.schedule_impact}</p><p><b>Risk:</b> {wi.risk_impact}</p>
              <ul className="list-disc pl-5">{wi.recommendations.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}</Panel>

          <Panel title="Execution roadmap"><TasksBody ev={ev} upsert={upsert} roadmap /></Panel>
          <Panel title="Budget breakdown"><BudgetBody key={ev.id + ev.log.length} ev={ev} upsert={upsert} /></Panel>
          <Panel title="Schedule"><ScheduleBody ev={ev} upsert={upsert} /></Panel>
          <Panel title="Resources"><ul className="grid gap-1 text-sm sm:grid-cols-2">{ev.plan.resources.map((r: string) => <li key={r} className="rounded-lg bg-cream px-3 py-1.5">{r}</li>)}</ul></Panel>
          <Panel title="Risk assessment"><RisksBody ev={ev} /></Panel>
          <Panel title="AI recommendations"><ul className="list-disc space-y-1 pl-5 text-sm">{ev.plan.recommendations.map((r: string) => <li key={r}>{r}</li>)}</ul></Panel>
        </motion.div>)}
      {!ev && !busy && !clarify && <p className="text-sm text-espresso/60">No events yet. Describe one above to get started.</p>}
    </div>
  )
}
