import { useMemo, useState } from 'react'
import {
  Check,
  Loader2,
  Circle,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Save,
  Plus,
  Trash2,
  Wand2,
  MessageSquareText,
  Layers,
} from 'lucide-react'
import { stream, send, inr } from '../api'
import { HACKATHON_WIZARD_PRESET } from '../demo'
import { AppCtx } from '../types'
import { Panel, PageHeader } from '../components/ui'

const CATEGORIES = ['Technology', 'Corporate', 'Education', 'Cultural', 'Sports', 'Entertainment', 'Conference', 'Workshop', 'Exhibition', 'Other']
const FORMATS = ['Physical', 'Virtual', 'Hybrid']
const SCALES = ['Small', 'Medium', 'Large', 'National', 'International']
const AUDIENCES = ['Students', 'Professionals', 'Corporate guests', 'General public', 'Mixed audience']
const ACTIVITY_KINDS = ['Keynotes', 'Workshops', 'Competitions', 'Networking sessions', 'Entertainment', 'Award ceremony', 'Inauguration', 'Closing ceremony']
const BUDGET_CATS = ['Venue', 'Catering', 'Accommodation', 'Transportation', 'Speakers', 'Technology', 'Marketing', 'Decoration', 'Security', 'Medical', 'Staff', 'Prizes', 'Logistics', 'Miscellaneous']
const RESOURCE_OPTIONS = ['Laptops', 'Projectors', 'Wi-Fi', 'Sound systems', 'Microphones', 'Lighting', 'Power backup', 'Stage', 'Seating', 'Registration desks', 'Security', 'Medical support', 'Volunteers', 'Photography']
const DEPARTMENT_OPTIONS = ['Logistics', 'Finance', 'Marketing', 'Technical', 'Hospitality', 'Security', 'Registration', 'Sponsorship']

const STEPS = [
  'Basic Details',
  'Date & Location',
  'Attendees',
  'Budget & Finance',
  'Activities',
  'Resources & Team',
  'Special Reqs',
  'Final Review',
]

const AGENT_STAGES: [string, string][] = [
  ['understand', 'Orchestrator: Validating specs'],
  ['planning', 'Event Planning Agent: Blueprint & tasks'],
  ['budgeting', 'Budget Agent: Financial model (parallel)'],
  ['scheduling', 'Scheduling Agent: Timeline (parallel)'],
  ['risk_check', 'Risk Agent: Threat matrix & mitigation'],
  ['finalize', 'Orchestrator: Consolidation & cross-check'],
]

const emptyForm = () => ({
  name: '',
  category: 'Technology',
  event_type: 'Physical',
  scale: 'Medium',
  description: '',
  objectives: '',
  theme: '',
  organisation: '',
  start_date: '',
  end_date: '',
  start_time: '09:00',
  end_time: '18:00',
  country: 'India',
  state: '',
  city: '',
  venue_name: '',
  venue_capacity: 300,
  venue_setting: 'Indoor',
  duration_days: 1,
  attendees: 150,
  min_attendees: 50,
  max_capacity: 300,
  vip_guests: 5,
  speakers: 6,
  volunteers: 20,
  organisers: 8,
  staff_members: 10,
  audience_type: 'Mixed audience',
  accommodation_required: false,
  accommodation_details: '',
  food_required: true,
  food_details: 'Lunch and two refreshment breaks',
  budget_inr: 300000,
  currency: 'INR',
  sponsorship_amount: 100000,
  ticket_revenue: 0,
  registration_revenue: 50000,
  other_revenue: 0,
  contingency_pct: 10,
  budget_allocations: {} as Record<string, number>,
  activities: [
    { name: 'Opening Keynote', kind: 'Keynotes', duration_minutes: 60, preferred_time: '09:30', participant_count: 150, resources: ['Stage', 'Projectors', 'Microphones'] },
  ],
  resources: ['Projectors', 'Wi-Fi', 'Sound systems', 'Microphones', 'Seating', 'Registration desks', 'Volunteers'],
  departments: ['Logistics', 'Finance', 'Marketing', 'Technical', 'Hospitality', 'Registration'],
  accessibility: '',
  security_reqs: '',
  medical_reqs: '',
  dietary_reqs: '',
  sustainability: '',
  venue_restrictions: '',
  legal_permissions: '',
  additional_instructions: '',
})

export default function CreateWizardPage({ upsert, setView }: AppCtx) {
  const [mode, setMode] = useState<'wizard' | 'prompt'>('wizard')
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<any>(emptyForm)
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [stages, setStages] = useState<Record<string, string>>({})
  const [err, setErr] = useState('')
  const [newAct, setNewAct] = useState({
    name: '',
    kind: 'Workshops',
    duration_minutes: 90,
    preferred_time: '11:00',
    participant_count: 100,
    resources: [] as string[],
  })

  const setField = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }))

  // Auto-calculate event duration in days and hours from dates/times
  const computedDuration = useMemo(() => {
    let days = Number(form.duration_days) || 1
    if (form.start_date && form.end_date) {
      const s = new Date(form.start_date)
      const e = new Date(form.end_date)
      const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1
      if (!Number.isNaN(diff) && diff >= 1) days = diff
    }
    let hoursPerDay = 9
    if (form.start_time && form.end_time) {
      const [sh, sm] = form.start_time.split(':').map(Number)
      const [eh, em] = form.end_time.split(':').map(Number)
      const mins = eh * 60 + em - (sh * 60 + sm)
      if (mins > 0) hoursPerDay = Math.round((mins / 60) * 10) / 10
    }
    return { days, hoursPerDay, totalHours: Math.round(days * hoursPerDay * 10) / 10 }
  }, [form.start_date, form.end_date, form.start_time, form.end_time, form.duration_days])

  const budgetCalc = useMemo(() => {
    const total = Number(form.budget_inr) || 0
    const contingency = Math.round(total * ((Number(form.contingency_pct) || 0) / 100))
    const allocatedCats: number = Object.values(form.budget_allocations || {}).reduce<number>((s, v) => s + (Number(v) || 0), 0)
    const allocatedWithCont = Number(allocatedCats) + Number(contingency)
    const remaining = total - allocatedWithCont
    const totalRevenue =
      (Number(form.sponsorship_amount) || 0) +
      (Number(form.ticket_revenue) || 0) +
      (Number(form.registration_revenue) || 0) +
      (Number(form.other_revenue) || 0)
    return { total, contingency, allocatedCats, allocatedWithCont, remaining, totalRevenue }
  }, [form.budget_inr, form.contingency_pct, form.budget_allocations, form.sponsorship_amount, form.ticket_revenue, form.registration_revenue, form.other_revenue])

  const suggestAllocations = async () => {
    try {
      const res = await send('/api/budget/suggest', 'POST', {
        total_budget: Number(form.budget_inr) || 300000,
        attendees: Number(form.attendees) || 150,
        duration_days: computedDuration.days,
        category: form.category,
        event_type: form.event_type,
        accommodation_required: form.accommodation_required,
        food_required: form.food_required,
        contingency_pct: Number(form.contingency_pct) || 10,
      })
      setField('budget_allocations', res.allocations)
    } catch (e: any) {
      setErr(e.message)
    }
  }

  const toggleArr = (key: 'resources' | 'departments', val: string) => {
    const arr: string[] = form[key] || []
    setField(key, arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val])
  }

  const addActivity = () => {
    if (!newAct.name.trim()) return
    setField('activities', [...(form.activities || []), { ...newAct }])
    setNewAct({ name: '', kind: 'Workshops', duration_minutes: 90, preferred_time: '14:00', participant_count: 100, resources: [] })
  }

  const saveDraft = async () => {
    setBusy(true)
    setErr('')
    try {
      const payload = { ...form, duration_days: computedDuration.days, name: form.name || 'Untitled Event Draft' }
      const saved = await send('/api/events/draft', 'POST', payload)
      upsert(saved)
      setView('blueprint')
    } catch (e: any) {
      setErr(e.message)
    }
    setBusy(false)
  }

  const generateStructured = async () => {
    if (!form.name.trim()) {
      setErr('Please enter an Event Name in Step 1 before generating.')
      setStep(0)
      return
    }
    setBusy(true)
    setErr('')
    setStages({})
    try {
      const payload = { ...form, duration_days: computedDuration.days }
      await stream('/api/plan/structured/stream', payload, e => {
        if (e.type === 'agent') setStages(s => ({ ...s, [e.node]: e.status }))
        else if (e.type === 'saved') {
          upsert(e.event)
          setView('blueprint')
        } else if (e.type === 'error') {
          setErr(e.message)
        }
      })
    } catch (e: any) {
      setErr(e.message)
    }
    setBusy(false)
  }

  const generateFromPrompt = async () => {
    if (!prompt.trim()) return
    setBusy(true)
    setErr('')
    setStages({})
    try {
      await stream('/api/plan/stream', { prompt }, e => {
        if (e.type === 'agent') setStages(s => ({ ...s, [e.node]: e.status }))
        else if (e.type === 'saved') {
          upsert(e.event)
          setView('blueprint')
        } else if (e.type === 'error') {
          setErr(e.message)
        }
      })
    } catch (e: any) {
      setErr(e.message)
    }
    setBusy(false)
  }

  const inputCls = 'mt-1 w-full rounded-xl border border-sand bg-cream/70 px-3 py-2 text-sm text-espresso outline-none focus:border-lagoon focus:bg-paper'
  const labelCls = 'block text-xs font-medium text-espresso/75'

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Create Event"
        subtitle="Structured 7-step operational specification or quick natural-language brief."
        right={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setForm(HACKATHON_WIZARD_PRESET)
                setMode('wizard')
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-paper px-3.5 py-2 text-xs font-medium text-espresso hover:border-lagoon"
            >
              <Wand2 className="h-3.5 w-3.5 text-lagoon-deep" /> Auto-fill National AI Hackathon
            </button>
            <div className="flex rounded-xl border border-sand bg-paper p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode('wizard')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${mode === 'wizard' ? 'bg-lagoon text-paper' : 'text-espresso/70'}`}
              >
                <Layers className="h-3.5 w-3.5" /> 7-Step Wizard
              </button>
              <button
                type="button"
                onClick={() => setMode('prompt')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${mode === 'prompt' ? 'bg-lagoon text-paper' : 'text-espresso/70'}`}
              >
                <MessageSquareText className="h-3.5 w-3.5" /> Quick Brief
              </button>
            </div>
          </div>
        }
      />

      {err && (
        <div role="alert" className="rounded-xl border border-terra/40 bg-terra/10 p-4 text-sm text-terra">
          {err}
        </div>
      )}

      {(busy || Object.keys(stages).length > 0) && (
        <Panel title="Multi-Agent Blueprint Generation" subtitle="Live LangGraph progress (Ollama Qwen 2.5 3B)">
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {AGENT_STAGES.map(([k, l]) => {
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

      {mode === 'prompt' ? (
        <Panel title="Quick Natural-Language Event Brief" subtitle="Enter a short or detailed brief; missing non-critical fields are sensibly assumed and clearly labeled">
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            rows={4}
            placeholder="e.g. Plan a 2-day National AI and Technology Hackathon in Bhubaneswar for 300 attendees with a budget of ₹5,00,000."
            className="w-full rounded-xl border border-sand bg-cream/70 p-4 text-sm outline-none focus:border-lagoon focus:bg-paper"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              'Plan a college technology fest.',
              'Organise a 2-day National AI and Technology Hackathon in Bhubaneswar for 300 participants with ₹5,00,000 budget.',
              'Organise a 3-day corporate leadership summit in Goa for 80 executives with ₹8 lakh budget.',
            ].map(ex => (
              <button
                key={ex}
                type="button"
                onClick={() => setPrompt(ex)}
                className="rounded-full border border-sand bg-cream/70 px-3 py-1 text-xs text-espresso/80 hover:border-lagoon"
              >
                {ex}
              </button>
            ))}
          </div>
          <button
            disabled={busy || !prompt.trim()}
            onClick={generateFromPrompt}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-lagoon px-5 py-2.5 text-sm font-medium text-paper hover:bg-lagoon-deep disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" /> Generate Event Blueprint
          </button>
        </Panel>
      ) : (
        <>
          {/* Progress Indicator */}
          <div className="rounded-2xl border border-sand/60 bg-paper p-4">
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {STEPS.map((label, idx) => {
                const active = idx === step
                const done = idx < step
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setStep(idx)}
                    className={`flex flex-col items-center rounded-xl p-2 text-center transition ${
                      active ? 'bg-lagoon text-paper' : done ? 'bg-palm/10 text-palm' : 'bg-cream/60 text-espresso/60 hover:bg-cream'
                    }`}
                  >
                    <span className="text-[11px] font-bold">Step {idx + 1}</span>
                    <span className="mt-0.5 line-clamp-1 text-[11px]">{label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <Panel title={`Step ${step + 1}: ${STEPS[step]}`}>
            {/* STEP 1 */}
            {step === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={`${labelCls} sm:col-span-2`}>
                  Event Name *
                  <input value={form.name} onChange={e => setField('name', e.target.value)} placeholder="e.g. National AI and Technology Hackathon" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Event Category
                  <select value={form.category} onChange={e => setField('category', e.target.value)} className={inputCls}>
                    {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className={labelCls}>
                  Event Format
                  <select value={form.event_type} onChange={e => setField('event_type', e.target.value)} className={inputCls}>
                    {FORMATS.map(c => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className={labelCls}>
                  Event Scale
                  <select value={form.scale} onChange={e => setField('scale', e.target.value)} className={inputCls}>
                    {SCALES.map(c => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className={labelCls}>
                  Organising Organisation
                  <input value={form.organisation} onChange={e => setField('organisation', e.target.value)} placeholder="e.g. Odisha Tech Council" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Event Theme
                  <input value={form.theme} onChange={e => setField('theme', e.target.value)} placeholder="e.g. Intelligent Systems for Impact" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Event Objectives
                  <input value={form.objectives} onChange={e => setField('objectives', e.target.value)} placeholder="Key goals and outcomes" className={inputCls} />
                </label>
                <label className={`${labelCls} sm:col-span-2`}>
                  Event Description
                  <textarea rows={3} value={form.description} onChange={e => setField('description', e.target.value)} placeholder="Describe the event concept, audience value, and core tracks..." className={inputCls} />
                </label>
              </div>
            )}

            {/* STEP 2 */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className={labelCls}>
                    Start Date
                    <input type="date" value={form.start_date} onChange={e => setField('start_date', e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    End Date
                    <input type="date" value={form.end_date} onChange={e => setField('end_date', e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Start Time
                    <input type="time" value={form.start_time} onChange={e => setField('start_time', e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    End Time
                    <input type="time" value={form.end_time} onChange={e => setField('end_time', e.target.value)} className={inputCls} />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-lagoon-soft/60 px-4 py-3 text-xs text-lagoon-deep">
                  <span>
                    <b>Auto-Calculated Duration:</b> {computedDuration.days} day(s) · {computedDuration.hoursPerDay} hrs/day ({computedDuration.totalHours} total operational hours)
                  </span>
                  {(!form.start_date || !form.end_date) && (
                    <label className="flex items-center gap-2">
                      Override Days:
                      <input
                        type="number"
                        min={1}
                        max={14}
                        value={form.duration_days}
                        onChange={e => setField('duration_days', +e.target.value || 1)}
                        className="w-16 rounded-lg border border-lagoon/30 bg-paper px-2 py-1 text-xs"
                      />
                    </label>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className={labelCls}>
                    Country
                    <input value={form.country} onChange={e => setField('country', e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    State
                    <input value={form.state} onChange={e => setField('state', e.target.value)} placeholder="e.g. Odisha" className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    City
                    <input value={form.city} onChange={e => setField('city', e.target.value)} placeholder="e.g. Bhubaneswar" className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Venue Name
                    <input value={form.venue_name} onChange={e => setField('venue_name', e.target.value)} placeholder="e.g. Convention Centre" className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Venue Capacity
                    <input type="number" min={10} value={form.venue_capacity} onChange={e => setField('venue_capacity', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Venue Setting
                    <select value={form.venue_setting} onChange={e => setField('venue_setting', e.target.value)} className={inputCls}>
                      {['Indoor', 'Outdoor', 'Hybrid'].map(v => <option key={v}>{v}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            )}

            {/* STEP 3 */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className={labelCls}>
                    Expected Attendees
                    <input type="number" min={1} value={form.attendees} onChange={e => setField('attendees', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Minimum Attendees
                    <input type="number" min={1} value={form.min_attendees} onChange={e => setField('min_attendees', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Maximum Capacity
                    <input type="number" min={1} value={form.max_capacity} onChange={e => setField('max_capacity', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Audience Type
                    <select value={form.audience_type} onChange={e => setField('audience_type', e.target.value)} className={inputCls}>
                      {AUDIENCES.map(a => <option key={a}>{a}</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>
                    VIP Guests
                    <input type="number" min={0} value={form.vip_guests} onChange={e => setField('vip_guests', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Speakers
                    <input type="number" min={0} value={form.speakers} onChange={e => setField('speakers', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Volunteers
                    <input type="number" min={0} value={form.volunteers} onChange={e => setField('volunteers', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Organisers & Staff
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <input type="number" min={0} value={form.organisers} onChange={e => setField('organisers', +e.target.value)} placeholder="Org" className="rounded-xl border border-sand bg-cream/70 px-2.5 py-2 text-sm" />
                      <input type="number" min={0} value={form.staff_members} onChange={e => setField('staff_members', +e.target.value)} placeholder="Staff" className="rounded-xl border border-sand bg-cream/70 px-2.5 py-2 text-sm" />
                    </div>
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-sand/60 bg-cream/50 p-4">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={form.accommodation_required}
                        onChange={e => setField('accommodation_required', e.target.checked)}
                      />
                      Accommodation Required
                    </label>
                    {form.accommodation_required && (
                      <textarea
                        rows={2}
                        value={form.accommodation_details}
                        onChange={e => setField('accommodation_details', e.target.value)}
                        placeholder="Room count, hostel/hotel split, nights needed..."
                        className={inputCls}
                      />
                    )}
                  </div>
                  <div className="rounded-xl border border-sand/60 bg-cream/50 p-4">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        checked={form.food_required}
                        onChange={e => setField('food_required', e.target.checked)}
                      />
                      Food & Catering Required
                    </label>
                    {form.food_required && (
                      <textarea
                        rows={2}
                        value={form.food_details}
                        onChange={e => setField('food_details', e.target.value)}
                        placeholder="Meals per day, tea breaks, midnight snacks..."
                        className={inputCls}
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4 */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  <label className={labelCls}>
                    Total Available Budget
                    <input type="number" min={1000} step={5000} value={form.budget_inr} onChange={e => setField('budget_inr', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Currency
                    <select value={form.currency} onChange={e => setField('currency', e.target.value)} className={inputCls}>
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </label>
                  <label className={labelCls}>
                    Contingency %
                    <input type="number" min={0} max={30} value={form.contingency_pct} onChange={e => setField('contingency_pct', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Sponsorship Amount
                    <input type="number" min={0} value={form.sponsorship_amount} onChange={e => setField('sponsorship_amount', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Expected Ticket Revenue
                    <input type="number" min={0} value={form.ticket_revenue} onChange={e => setField('ticket_revenue', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Registration Revenue
                    <input type="number" min={0} value={form.registration_revenue} onChange={e => setField('registration_revenue', +e.target.value)} className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Other Revenue
                    <input type="number" min={0} value={form.other_revenue} onChange={e => setField('other_revenue', +e.target.value)} className={inputCls} />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand/60 bg-cream/70 p-4 text-xs">
                  <div className="flex flex-wrap gap-6">
                    <div><span className="text-espresso/60">Total Budget:</span> <b>{inr(budgetCalc.total)}</b></div>
                    <div><span className="text-espresso/60">Allocated + Contingency:</span> <b>{inr(budgetCalc.allocatedWithCont)}</b></div>
                    <div>
                      <span className="text-espresso/60">Remaining:</span>{' '}
                      <b className={budgetCalc.remaining < 0 ? 'text-terra' : 'text-palm'}>{inr(budgetCalc.remaining)}</b>
                    </div>
                    <div><span className="text-espresso/60">Projected Revenue:</span> <b>{inr(budgetCalc.totalRevenue)}</b></div>
                  </div>
                  <button
                    type="button"
                    onClick={suggestAllocations}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-lagoon px-3.5 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Suggest Realistic Allocation
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {BUDGET_CATS.map(cat => (
                    <label key={cat} className={labelCls}>
                      {cat}
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={form.budget_allocations?.[cat] ?? ''}
                        placeholder="Auto"
                        onChange={e =>
                          setField('budget_allocations', {
                            ...(form.budget_allocations || {}),
                            [cat]: Number(e.target.value) || 0,
                          })
                        }
                        className={inputCls}
                      />
                    </label>
                  ))}
                  <div className="rounded-xl border border-sand/60 bg-cream/60 p-2.5 text-xs">
                    <span className="text-espresso/60">Contingency ({form.contingency_pct}%)</span>
                    <div className="mt-1 font-semibold text-lagoon-deep">{inr(budgetCalc.contingency)}</div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5 */}
            {step === 4 && (
              <div className="space-y-5">
                <div className="grid gap-3 rounded-xl border border-sand/60 bg-cream/50 p-4 sm:grid-cols-5">
                  <label className={`${labelCls} sm:col-span-2`}>
                    Activity Name
                    <input value={newAct.name} onChange={e => setNewAct({ ...newAct, name: e.target.value })} placeholder="e.g. AI/ML Competition" className={inputCls} />
                  </label>
                  <label className={labelCls}>
                    Type
                    <select value={newAct.kind} onChange={e => setNewAct({ ...newAct, kind: e.target.value })} className={inputCls}>
                      {ACTIVITY_KINDS.map(k => <option key={k}>{k}</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>
                    Preferred Time
                    <input type="time" value={newAct.preferred_time} onChange={e => setNewAct({ ...newAct, preferred_time: e.target.value })} className={inputCls} />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className={labelCls}>
                      Mins
                      <input type="number" min={15} value={newAct.duration_minutes} onChange={e => setNewAct({ ...newAct, duration_minutes: +e.target.value })} className={inputCls} />
                    </label>
                    <label className={labelCls}>
                      People
                      <input type="number" min={5} value={newAct.participant_count} onChange={e => setNewAct({ ...newAct, participant_count: +e.target.value })} className={inputCls} />
                    </label>
                  </div>
                  <div className="sm:col-span-5 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {['Stage', 'Projectors', 'Wi-Fi', 'Laptops', 'Sound systems', 'Microphones'].map(r => (
                        <button
                          key={r}
                          type="button"
                          onClick={() =>
                            setNewAct(a => ({
                              ...a,
                              resources: a.resources.includes(r) ? a.resources.filter(x => x !== r) : [...a.resources, r],
                            }))
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs ${
                            newAct.resources.includes(r) ? 'bg-lagoon text-paper' : 'border border-sand bg-paper text-espresso/70'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={addActivity} className="inline-flex items-center gap-1 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper">
                      <Plus className="h-3.5 w-3.5" /> Add Activity
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {(form.activities || []).map((a: any, idx: number) => (
                    <div key={idx} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand/60 bg-paper px-4 py-3 text-xs">
                      <div>
                        <span className="font-semibold text-espresso">{a.name}</span>{' '}
                        <span className="rounded bg-cream px-2 py-0.5 text-espresso/70">{a.kind}</span>
                        <div className="mt-0.5 text-espresso/60">
                          Time: {a.preferred_time} · Duration: {a.duration_minutes} mins · Participants: {a.participant_count}
                          {a.resources?.length ? ` · Resources: ${a.resources.join(', ')}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setField('activities', form.activities.filter((_: any, i: number) => i !== idx))}
                        className="text-espresso/50 hover:text-terra"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 6 */}
            {step === 5 && (
              <div className="space-y-6">
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-espresso">Required Operational Resources</h4>
                  <div className="flex flex-wrap gap-2">
                    {RESOURCE_OPTIONS.map(r => {
                      const on = (form.resources || []).includes(r)
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => toggleArr('resources', r)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                            on ? 'bg-lagoon text-paper' : 'border border-sand bg-cream/60 text-espresso/75 hover:border-lagoon'
                          }`}
                        >
                          {r}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div>
                  <h4 className="mb-2 text-sm font-semibold text-espresso">Team Departments</h4>
                  <div className="flex flex-wrap gap-2">
                    {DEPARTMENT_OPTIONS.map(d => {
                      const on = (form.departments || []).includes(d)
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleArr('departments', d)}
                          className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                            on ? 'bg-palm text-paper' : 'border border-sand bg-cream/60 text-espresso/75 hover:border-palm'
                          }`}
                        >
                          {d}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 7 */}
            {step === 6 && (
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ['accessibility', 'Accessibility Requirements', 'Ramps, seating, sign-language interpretation...'],
                  ['security_reqs', 'Security Arrangements', 'Entry badges, overnight guards, bag check...'],
                  ['medical_reqs', 'Medical Arrangements', 'First-aid booth, paramedic, standby ambulance...'],
                  ['dietary_reqs', 'Dietary Restrictions', 'Vegetarian, Jain, vegan, nut-free counters...'],
                  ['sustainability', 'Sustainability Preferences', 'Zero single-use plastics, QR digital passes...'],
                  ['venue_restrictions', 'Venue Restrictions', 'Sound curfew, no open flames, load-in hours...'],
                  ['legal_permissions', 'Legal Permissions & NOCs', 'Police intimation, campus NOC, IP waivers...'],
                ].map(([k, lbl, ph]) => (
                  <label key={k} className={labelCls}>
                    {lbl}
                    <input value={form[k]} onChange={e => setField(k, e.target.value)} placeholder={ph} className={inputCls} />
                  </label>
                ))}
                <label className={`${labelCls} sm:col-span-2`}>
                  Additional Instructions for AI Agents
                  <textarea rows={2} value={form.additional_instructions} onChange={e => setField('additional_instructions', e.target.value)} placeholder="Any specific priorities, partner expectations, or custom constraints..." className={inputCls} />
                </label>
              </div>
            )}

            {/* STEP 8: FINAL REVIEW */}
            {step === 7 && (
              <div className="space-y-5 text-sm">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-sand/60 bg-cream/50 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-espresso/55">Identity & Format</h4>
                    <p className="mt-1 font-semibold text-espresso">{form.name || '(Unnamed Event)'}</p>
                    <p className="text-xs text-espresso/70">{form.category} · {form.event_type} · {form.scale}</p>
                    <p className="mt-1 text-xs text-espresso/70">{form.organisation || 'Independent Organiser'}</p>
                  </div>
                  <div className="rounded-xl border border-sand/60 bg-cream/50 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-espresso/55">Schedule & Venue</h4>
                    <p className="mt-1 font-semibold text-espresso">{form.venue_name || form.city || 'Venue TBD'}</p>
                    <p className="text-xs text-espresso/70">{[form.city, form.state, form.country].filter(Boolean).join(', ')}</p>
                    <p className="mt-1 text-xs text-espresso/70">{computedDuration.days} day(s) ({form.start_time}–{form.end_time})</p>
                  </div>
                  <div className="rounded-xl border border-sand/60 bg-cream/50 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-espresso/55">People & Logistics</h4>
                    <p className="mt-1 font-semibold text-espresso">{form.attendees} Expected Attendees</p>
                    <p className="text-xs text-espresso/70">{form.speakers} speakers · {form.volunteers} volunteers · {form.vip_guests} VIPs</p>
                    <p className="mt-1 text-xs text-espresso/70">Food: {form.food_required ? 'Yes' : 'No'} · Accommodation: {form.accommodation_required ? 'Yes' : 'No'}</p>
                  </div>
                  <div className="rounded-xl border border-sand/60 bg-cream/50 p-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-espresso/55">Financial Summary</h4>
                    <p className="mt-1 font-semibold text-lagoon-deep">Budget: {inr(budgetCalc.total)}</p>
                    <p className="text-xs text-espresso/70">Contingency ({form.contingency_pct}%): {inr(budgetCalc.contingency)}</p>
                    <p className="mt-1 text-xs text-espresso/70">Projected Revenue: {inr(budgetCalc.totalRevenue)}</p>
                  </div>
                </div>
                <div className="rounded-xl border border-sand/60 bg-cream/50 p-4 text-xs">
                  <b>Activities ({form.activities?.length || 0}):</b> {(form.activities || []).map((a: any) => a.name).join(', ') || 'None'}
                  <br />
                  <b>Resources ({form.resources?.length || 0}):</b> {(form.resources || []).join(', ') || 'None'}
                  <br />
                  <b>Departments ({form.departments?.length || 0}):</b> {(form.departments || []).join(', ') || 'None'}
                </div>
              </div>
            )}

            {/* Wizard Footer Navigation */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-sand/60 pt-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={step === 0}
                  onClick={() => setStep(s => Math.max(0, s - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-sand bg-paper px-4 py-2 text-xs font-medium disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Back
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={saveDraft}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-cream px-4 py-2 text-xs font-medium text-espresso hover:border-lagoon disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" /> Save Draft
                </button>
              </div>
              {step < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setStep(s => Math.min(STEPS.length - 1, s + 1))}
                  className="inline-flex items-center gap-1 rounded-xl bg-lagoon px-5 py-2 text-xs font-medium text-paper hover:bg-lagoon-deep"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={generateStructured}
                  className="inline-flex items-center gap-2 rounded-xl bg-lagoon px-6 py-2.5 text-sm font-medium text-paper shadow-sm hover:bg-lagoon-deep disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" /> Generate Event Blueprint
                </button>
              )}
            </div>
          </Panel>
        </>
      )}
    </div>
  )
}
