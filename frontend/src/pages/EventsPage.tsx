import { Trash2, Plus, Database, MapPin, Users, Calendar, ArrowRight } from 'lucide-react'
import { j, inr, normalizeStatus } from '../api'
import { AppCtx } from '../types'
import { PageHeader, Badge, ProgressBar, EmptyState } from '../components/ui'

export default function EventsPage({ events, setAid, setView, reload, seedDemo }: AppCtx) {
  if (!events.length) {
    return (
      <div>
        <PageHeader title="My Events" subtitle="Manage saved drafts, approved event blueprints, and active operations." />
        <EmptyState
          setView={setView}
          seedDemo={seedDemo}
          title="No events saved yet"
          text="Launch the 7-step Event Creation Wizard or load the National AI and Technology Hackathon sample event."
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Events"
        subtitle={`${events.length} persisted event${events.length > 1 ? 's' : ''} in SQLite`}
        right={
          <>
            <button
              onClick={seedDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-sand bg-paper px-4 py-2 text-sm font-medium text-espresso transition hover:border-lagoon"
            >
              <Database className="h-4 w-4 text-lagoon-deep" />
              Seed Demo Hackathon
            </button>
            <button
              onClick={() => setView('create')}
              className="inline-flex items-center gap-2 rounded-xl bg-lagoon px-4 py-2 text-sm font-medium text-paper transition hover:bg-lagoon-deep"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </button>
          </>
        }
      />

      <div className="grid gap-5 md:grid-cols-2">
        {events.map(e => {
          const tasks = e.plan?.tasks || []
          const done = tasks.filter(t => normalizeStatus(t.status) === 'Completed').length
          const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0
          const actualSpent = (e.expenses || []).reduce((s, x) => s + Number(x.amount || 0), 0)

          return (
            <div
              key={e.id}
              className="flex flex-col justify-between rounded-2xl border border-sand/60 bg-paper p-5 shadow-sm transition hover:border-lagoon/50"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-semibold text-espresso">{e.name}</h3>
                    <p className="mt-0.5 text-xs text-espresso/60">{e.requirements?.event_type || 'Event'}</p>
                  </div>
                  <Badge value={e.status} />
                </div>

                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-espresso/75">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-lagoon-deep" />
                    {e.requirements?.location || 'TBD'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-lagoon-deep" />
                    {e.requirements?.attendees || 0} attendees
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-lagoon-deep" />
                    {e.requirements?.duration_days || 1} day(s)
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-cream/70 p-3 text-xs">
                  <div>
                    <span className="text-espresso/55">Total Budget</span>
                    <div className="mt-0.5 font-semibold text-espresso">{inr(e.requirements?.budget_inr)}</div>
                  </div>
                  <div>
                    <span className="text-espresso/55">Actual Recorded</span>
                    <div className="mt-0.5 font-semibold text-lagoon-deep">{inr(actualSpent)}</div>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-espresso/65">
                    <span>Execution progress</span>
                    <span>
                      {done}/{tasks.length} tasks ({pct}%)
                    </span>
                  </div>
                  <ProgressBar pct={pct} />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-sand/50 pt-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setAid(e.id)
                      setView('blueprint')
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-lagoon px-4 py-2 text-xs font-medium text-paper transition hover:bg-lagoon-deep"
                  >
                    Open Blueprint <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setAid(e.id)
                      setView('simulator')
                    }}
                    className="rounded-xl border border-sand bg-cream px-3 py-2 text-xs font-medium text-espresso transition hover:border-lagoon"
                  >
                    Simulate What-If
                  </button>
                </div>
                <button
                  aria-label="Delete event"
                  onClick={async () => {
                    if (confirm(`Delete "${e.name}"?`)) {
                      await j(`/api/events/${e.id}`, { method: 'DELETE' })
                      setAid(null)
                      await reload()
                    }
                  }}
                  className="rounded-xl border border-sand/70 p-2 text-espresso/55 transition hover:border-terra/40 hover:text-terra"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
