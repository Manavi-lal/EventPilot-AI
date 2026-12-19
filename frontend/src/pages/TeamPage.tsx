import { useState } from 'react'
import { Plus, Trash2, Users, Mail, Phone } from 'lucide-react'
import { send, j } from '../api'
import { AppCtx } from '../types'
import { Panel, PageHeader, Badge, EmptyState } from '../components/ui'

const DEPTS = ['Logistics', 'Finance', 'Marketing', 'Technical', 'Hospitality', 'Security', 'Registration', 'Sponsorship']

export default function TeamPage({ ev, upsert, setView, seedDemo }: AppCtx) {
  const [form, setForm] = useState({ name: '', role: '', department: 'Logistics', email: '', phone: '', status: 'Active' })

  if (!ev) {
    return (
      <div>
        <PageHeader title="Team Management" subtitle="Department leads, operational owners, and volunteer coordination." />
        <EmptyState setView={setView} seedDemo={seedDemo} />
      </div>
    )
  }

  const members = ev.team_members || []
  const tasks = ev.plan?.tasks || []

  const addMember = async (e: any) => {
    e.preventDefault()
    if (!form.name.trim() || !form.role.trim()) return
    const updated = await send(`/api/events/${ev.id}/team`, 'POST', form)
    upsert(updated)
    setForm({ name: '', role: '', department: 'Logistics', email: '', phone: '', status: 'Active' })
  }

  const removeMember = async (mid: number) => {
    const updated = await j(`/api/events/${ev.id}/team/${mid}`, { method: 'DELETE' })
    upsert(updated)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Management"
        subtitle={`${ev.name} · ${members.length} team member(s) across ${DEPTS.length} operational departments`}
      />

      {/* Department Responsibility Matrix */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DEPTS.map(dept => {
          const deptMembers = members.filter(m => m.department.toLowerCase() === dept.toLowerCase())
          const deptTasks = tasks.filter(t => (t.department || 'Logistics').toLowerCase() === dept.toLowerCase())
          return (
            <div key={dept} className="rounded-2xl border border-sand/60 bg-paper p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-espresso">{dept}</h4>
                <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-medium text-espresso/70">
                  {deptMembers.length} member{deptMembers.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div className="mt-2 text-xs text-espresso/60">{deptTasks.length} assigned task(s)</div>
              {deptMembers.length > 0 && (
                <div className="mt-2 text-xs font-medium text-lagoon-deep">Lead: {deptMembers[0].name}</div>
              )}
            </div>
          )
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Add Team Member" subtitle="Assign department coordinators and leads">
          <form onSubmit={addMember} className="space-y-3">
            <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Full name *" className="w-full rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input required value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} placeholder="Role (e.g. Technical Lead) *" className="w-full rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <select value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} className="w-full rounded-xl border border-sand bg-cream px-3 py-2 text-xs">
              {DEPTS.map(d => <option key={d}>{d}</option>)}
            </select>
            <input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="Email" className="w-full rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Phone" className="w-full rounded-xl border border-sand bg-cream px-3 py-2 text-xs" />
            <button type="submit" className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep">
              <Plus className="h-3.5 w-3.5" /> Add Member
            </button>
          </form>
        </Panel>

        <Panel title="Team Directory" subtitle="Persisted in SQLite" className="lg:col-span-2">
          {members.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {members.map(m => (
                <div key={m.id} className="flex flex-col justify-between rounded-xl border border-sand/60 bg-cream/50 p-3.5 text-xs">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-espresso">{m.name}</div>
                        <div className="text-espresso/65">{m.role}</div>
                      </div>
                      <Badge value={m.department} />
                    </div>
                    {(m.email || m.phone) && (
                      <div className="mt-2 space-y-0.5 text-[11px] text-espresso/60">
                        {m.email && <div className="flex items-center gap-1"><Mail className="h-3 w-3" /> {m.email}</div>}
                        {m.phone && <div className="flex items-center gap-1"><Phone className="h-3 w-3" /> {m.phone}</div>}
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-sand/40 pt-2">
                    <Badge value={m.status} />
                    <button onClick={() => removeMember(m.id)} className="text-espresso/45 hover:text-terra"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-espresso/60">
              <Users className="h-4 w-4" /> No team members added yet.
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}
