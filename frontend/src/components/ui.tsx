import { ReactNode } from 'react'
import { Sparkles, Database } from 'lucide-react'

export const Panel = ({
  title,
  subtitle,
  children,
  right,
  className = '',
}: {
  title?: string
  subtitle?: string
  children: ReactNode
  right?: ReactNode
  className?: string
}) => (
  <section
    className={`rounded-2xl border border-sand/60 bg-paper p-5 shadow-[0_1px_2px_rgba(36,30,26,.04),0_8px_24px_-16px_rgba(36,30,26,.16)] ${className}`}
  >
    {(title || right) && (
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {title && <h3 className="text-lg font-semibold tracking-tight text-espresso">{title}</h3>}
          {subtitle && <p className="mt-0.5 text-xs text-espresso/60">{subtitle}</p>}
        </div>
        {right}
      </div>
    )}
    {children}
  </section>
)

export const PageHeader = ({
  title,
  subtitle,
  right,
}: {
  title: string
  subtitle?: string
  right?: ReactNode
}) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-3xl font-semibold tracking-tight text-espresso sm:text-4xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-espresso/65">{subtitle}</p>}
    </div>
    {right && <div className="flex flex-wrap items-center gap-2.5">{right}</div>}
  </div>
)

export const StatCard = ({
  label,
  value,
  hint,
  tone = 'default',
  icon: Icon,
}: {
  label: string
  value: string | number
  hint?: string
  tone?: 'default' | 'teal' | 'green' | 'warn'
  icon?: any
}) => {
  const accent =
    tone === 'teal'
      ? 'text-lagoon-deep'
      : tone === 'green'
      ? 'text-palm'
      : tone === 'warn'
      ? 'text-terra'
      : 'text-espresso'
  return (
    <div className="rounded-2xl border border-sand/60 bg-paper p-4 shadow-[0_1px_2px_rgba(36,30,26,.03)] transition hover:border-sand">
      <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-espresso/55">
        <span>{label}</span>
        {Icon && <Icon className="h-4 w-4 text-espresso/40" />}
      </div>
      <div className={`mt-2 font-display text-2xl font-semibold sm:text-3xl ${accent}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-espresso/60">{hint}</div>}
    </div>
  )
}

export const Badge = ({ value }: { value: string }) => {
  const v = (value || '').toLowerCase()
  let cls = 'bg-cream text-espresso/80 border border-sand/70'
  if (['critical', 'high', 'blocked', 'rejected', 'over'].some(k => v.includes(k))) {
    cls = 'bg-terra/12 text-terra border border-terra/25'
  } else if (['medium', 'in progress', 'mitigating', 'draft', 'preview'].some(k => v.includes(k))) {
    cls = 'bg-amber-500/10 text-amber-800 border border-amber-500/25'
  } else if (['low', 'completed', 'done', 'approved', 'resolved', 'accepted', 'active', 'open'].some(k => v.includes(k))) {
    if (v === 'open') cls = 'bg-lagoon/10 text-lagoon-deep border border-lagoon/25'
    else cls = 'bg-palm/12 text-palm border border-palm/25'
  }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{value}</span>
}

export const ProgressBar = ({ pct, color = 'bg-lagoon' }: { pct: number; color?: string }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(pct || 0)))
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-cream">
      <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  )
}

export const EmptyState = ({
  setView,
  seedDemo,
  title = 'No active event selected',
  text = 'Create an event with our 7-step operational wizard or load the National AI Hackathon demonstration event.',
}: {
  setView: (v: string) => void
  seedDemo?: () => Promise<void>
  title?: string
  text?: string
}) => (
  <div className="mx-auto my-8 max-w-lg rounded-2xl border border-sand/60 bg-paper p-8 text-center shadow-sm">
    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-lagoon/10 text-lagoon-deep">
      <Sparkles className="h-6 w-6" />
    </div>
    <h2 className="text-2xl font-semibold text-espresso">{title}</h2>
    <p className="mt-2 text-sm text-espresso/65">{text}</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <button
        onClick={() => setView('create')}
        className="rounded-xl bg-lagoon px-5 py-2.5 text-sm font-medium text-paper transition hover:bg-lagoon-deep"
      >
        Create Event
      </button>
      {seedDemo && (
        <button
          onClick={seedDemo}
          className="inline-flex items-center gap-2 rounded-xl border border-sand bg-cream px-5 py-2.5 text-sm font-medium text-espresso transition hover:border-lagoon"
        >
          <Database className="h-4 w-4 text-lagoon-deep" />
          Load Demo Hackathon
        </button>
      )}
    </div>
  </div>
)
