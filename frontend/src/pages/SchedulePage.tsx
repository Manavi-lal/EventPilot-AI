import { useState } from 'react'
import { AlertTriangle, CheckCircle2, MapPin, User, Plus, Edit3, Trash2, X } from 'lucide-react'
import { send } from '../api'
import { AppCtx, ScheduleSession } from '../types'
import { Panel, PageHeader, Badge, EmptyState } from '../components/ui'

export default function SchedulePage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [editTarget, setEditTarget] = useState<{ dayIdx: number; sesIdx: number; data: ScheduleSession } | null>(null)
  const [addingDay, setAddingDay] = useState<number | null>(null)
  const [newSes, setNewSes] = useState<ScheduleSession>({
    start: '10:00',
    end: '11:00',
    title: '',
    kind: 'Session',
    speaker: '',
    location: 'Main Hall',
    coordinator: 'Program Lead',
    resources: [],
  })

  if (!ev) {
    return (
      <div>
        <PageHeader title="Schedule & Timeline" subtitle="Day-by-day run of show with automatic overlap detection." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const sched = ev.plan.schedule

  const saveSchedule = async (nextSched: any) => {
    const updated = await send(`/api/events/${ev.id}/plan`, 'PUT', { schedule: nextSched })
    upsert(updated)
  }

  const saveEdit = async (e: any) => {
    e.preventDefault()
    if (!editTarget) return
    const next = JSON.parse(JSON.stringify(sched))
    next.days[editTarget.dayIdx].sessions[editTarget.sesIdx] = editTarget.data
    await saveSchedule(next)
    setEditTarget(null)
  }

  const addSession = async (e: any) => {
    e.preventDefault()
    if (addingDay === null || !newSes.title.trim()) return
    const next = JSON.parse(JSON.stringify(sched))
    next.days[addingDay].sessions.push(newSes)
    await saveSchedule(next)
    setAddingDay(null)
    setNewSes({ start: '10:00', end: '11:00', title: '', kind: 'Session', speaker: '', location: 'Main Hall', coordinator: 'Program Lead', resources: [] })
  }

  const removeSession = async (dayIdx: number, sesIdx: number) => {
    const next = JSON.parse(JSON.stringify(sched))
    next.days[dayIdx].sessions.splice(sesIdx, 1)
    await saveSchedule(next)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schedule & Timeline"
        subtitle={`${ev.name} · ${sched.days.length} event day(s) · Automatic Python overlap verification`}
      />

      {sched.conflicts?.length > 0 ? (
        <div className="rounded-2xl border border-terra/40 bg-terra/10 p-4 text-xs text-terra">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" /> Overlapping or Invalid Schedule Sessions Detected
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {sched.conflicts.map((c, i) => <li key={i}>{c}</li>)}
          </ul>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-2xl border border-palm/30 bg-palm/10 px-4 py-3 text-xs font-medium text-palm">
          <CheckCircle2 className="h-4 w-4" /> Zero overlapping sessions detected across all venues and days.
        </div>
      )}

      {editTarget && (
        <Panel title="Edit Session" right={<button onClick={() => setEditTarget(null)}><X className="h-4 w-4" /></button>} className="border-lagoon">
          <form onSubmit={saveEdit} className="grid gap-3 sm:grid-cols-3">
            <input required value={editTarget.data.title} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, title: e.target.value } })} placeholder="Session title" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs sm:col-span-2" />
            <input value={editTarget.data.kind} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, kind: e.target.value } })} placeholder="Type" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input type="time" value={editTarget.data.start} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, start: e.target.value } })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input type="time" value={editTarget.data.end} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, end: e.target.value } })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={editTarget.data.location || ''} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, location: e.target.value } })} placeholder="Location" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={editTarget.data.coordinator || ''} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, coordinator: e.target.value } })} placeholder="Coordinator" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={editTarget.data.speaker || ''} onChange={e => setEditTarget({ ...editTarget, data: { ...editTarget.data, speaker: e.target.value } })} placeholder="Speaker (optional)" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-xl border border-sand px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper">Save</button>
            </div>
          </form>
        </Panel>
      )}

      {addingDay !== null && (
        <Panel title={`Add Session to Day ${sched.days[addingDay]?.day}`} right={<button onClick={() => setAddingDay(null)}><X className="h-4 w-4" /></button>}>
          <form onSubmit={addSession} className="grid gap-3 sm:grid-cols-3">
            <input required value={newSes.title} onChange={e => setNewSes({ ...newSes, title: e.target.value })} placeholder="Session title *" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs sm:col-span-2" />
            <input value={newSes.kind} onChange={e => setNewSes({ ...newSes, kind: e.target.value })} placeholder="Kind (Workshop, Keynote...)" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input type="time" value={newSes.start} onChange={e => setNewSes({ ...newSes, start: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input type="time" value={newSes.end} onChange={e => setNewSes({ ...newSes, end: e.target.value })} className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={newSes.location} onChange={e => setNewSes({ ...newSes, location: e.target.value })} placeholder="Location" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={newSes.coordinator} onChange={e => setNewSes({ ...newSes, coordinator: e.target.value })} placeholder="Coordinator" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={newSes.speaker || ''} onChange={e => setNewSes({ ...newSes, speaker: e.target.value })} placeholder="Speaker (optional)" className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <button type="submit" className="rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper">Add Session</button>
          </form>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {sched.days.map((d, di) => (
          <Panel
            key={d.day}
            title={`Day ${d.day}`}
            subtitle={`${d.sessions.length} scheduled sessions`}
            right={
              <button
                onClick={() => setAddingDay(di)}
                className="inline-flex items-center gap-1 rounded-lg border border-sand bg-cream px-2.5 py-1 text-xs font-medium hover:border-lagoon"
              >
                <Plus className="h-3.5 w-3.5" /> Add Session
              </button>
            }
          >
            <ol className="space-y-3 border-l-2 border-lagoon/35 pl-4">
              {d.sessions.map((s, si) => (
                <li key={si} className="rounded-xl border border-sand/50 bg-cream/50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-lagoon-deep">
                        {s.start} – {s.end}
                      </span>
                      <span className="ml-2"><Badge value={s.kind} /></span>
                      <div className="mt-1 text-sm font-semibold text-espresso">{s.title}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <button onClick={() => setEditTarget({ dayIdx: di, sesIdx: si, data: { ...s } })} className="text-espresso/45 hover:text-lagoon-deep"><Edit3 className="h-3.5 w-3.5" /></button>
                      <button onClick={() => removeSession(di, si)} className="text-espresso/45 hover:text-terra"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-espresso/65">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {s.location || 'Main Hall'}</span>
                    <span className="inline-flex items-center gap-1"><User className="h-3 w-3" /> {s.coordinator || 'Operations Lead'}</span>
                    {s.speaker && <span>Speaker: {s.speaker}</span>}
                  </div>
                  {s.resources && s.resources.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {s.resources.map((r, ri) => (
                        <span key={ri} className="rounded bg-paper px-1.5 py-0.5 text-[10px] text-espresso/70">{r}</span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </Panel>
        ))}
      </div>

      {sched.notes && (
        <Panel title="Operational Schedule Notes">
          <p className="text-xs text-espresso/75">{sched.notes}</p>
        </Panel>
      )}
    </div>
  )
}
