export type TaskStatus = 'Not Started' | 'In Progress' | 'Blocked' | 'Completed'

export interface EventTask {
  id: string
  title: string
  description: string
  priority: 'High' | 'Medium' | 'Low'
  deadline_days_before: number
  depends_on: string[]
  milestone: boolean
  department?: string
  owner?: string
  estimated_cost?: number
  status: string
}

export interface BudgetCategory {
  name: string
  allocated: number
  estimated: number
  notes: string
}

export interface EventBudget {
  categories: BudgetCategory[]
  contingency: number
  revenue?: number
  allocated_total?: number
  estimated_total?: number
  remaining?: number
  warnings: string[]
  optimizations: string[]
}

export interface ScheduleSession {
  start: string
  end: string
  title: string
  kind: string
  speaker?: string | null
  location?: string
  coordinator?: string
  resources?: string[]
}

export interface ScheduleDay {
  day: number
  sessions: ScheduleSession[]
}

export interface EventSchedule {
  days: ScheduleDay[]
  conflicts: string[]
  notes: string
}

export interface EventRisk {
  title: string
  probability: 'Low' | 'Medium' | 'High'
  severity: 'Low' | 'Medium' | 'High' | 'Critical'
  impact: string
  mitigation: string
  contingency: string
  linked_task?: string | null
  status?: 'Open' | 'Mitigating' | 'Resolved'
}

export interface ExpenseRecord {
  id: number
  event_id: number
  category: string
  description: string
  amount: number
  vendor: string
  paid_on: string
}

export interface TeamMemberRecord {
  id: number
  event_id: number
  name: string
  role: string
  department: string
  email: string
  phone: string
  status: string
}

export interface SimulationRecord {
  id: number
  event_id: number
  scenario_type: string
  title: string
  parameter: string
  status: 'preview' | 'accepted' | 'rejected'
  result: any
  created_at: string
}

export interface EventRecord {
  id: number
  name: string
  created_at: string
  status: 'draft' | 'approved'
  demo?: boolean
  requirements: any
  plan: {
    overview: string
    planning_strategy?: string
    summary: string
    tasks: EventTask[]
    resources: string[]
    recommendations: string[]
    success_metrics?: string[]
    budget: EventBudget
    schedule: EventSchedule
    risks: { risks: EventRisk[]; missing_resources: string[] }
    team_responsibilities?: {
      department: string
      lead: string
      task_count: number
      high_priority: number
      responsibilities: string[]
    }[]
    conflicts_found: string[]
    agent_warnings?: string[]
    assumed_fields?: string[]
  }
  pending?: any
  log: { at: string; action: string }[]
  expenses?: ExpenseRecord[]
  team_members?: TeamMemberRecord[]
  simulations?: SimulationRecord[]
}

export interface AppCtx {
  events: EventRecord[]
  ev: EventRecord | null
  upsert: (e: EventRecord) => void
  reload: () => Promise<void>
  setAid: (id: number | null) => void
  setView: (v: string) => void
  health: any
  seedDemo: () => Promise<void>
}
