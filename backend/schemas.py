from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


# ---- Structured outputs of each AI agent ----
class Requirements(BaseModel):
    name: str
    event_type: str
    location: str
    date: Optional[str] = None
    duration_days: int
    budget_inr: float
    attendees: int
    requirements: list[str]
    missing: list[str]
    questions: list[str]


class PlanTask(BaseModel):
    title: str
    description: str
    priority: Literal["High", "Medium", "Low"]
    deadline_days_before: int
    depends_on: list[str]
    milestone: bool
    department: str = "Logistics"
    estimated_cost: float = 0.0


class PlanOut(BaseModel):
    overview: str
    planning_strategy: str = ""
    tasks: list[PlanTask]
    resources: list[str]
    recommendations: list[str]
    success_metrics: list[str] = Field(default_factory=list)


class BudgetCategory(BaseModel):
    name: str
    allocated: float
    estimated: float
    notes: str


class BudgetOut(BaseModel):
    categories: list[BudgetCategory]
    contingency: float
    warnings: list[str]
    optimizations: list[str]


class Session(BaseModel):
    start: str
    end: str
    title: str
    kind: str
    speaker: Optional[str] = None
    location: str = "Main Hall"
    coordinator: str = "Operations Lead"
    resources: list[str] = Field(default_factory=list)


class ScheduleDay(BaseModel):
    day: int
    sessions: list[Session]


class ScheduleOut(BaseModel):
    days: list[ScheduleDay]
    conflicts: list[str]
    notes: str


class Risk(BaseModel):
    title: str
    probability: Literal["Low", "Medium", "High"]
    severity: Literal["Low", "Medium", "High", "Critical"]
    impact: str
    mitigation: str
    contingency: str
    linked_task: Optional[str] = None
    status: Literal["Open", "Mitigating", "Resolved"] = "Open"


class RiskOut(BaseModel):
    risks: list[Risk]
    missing_resources: list[str]


class Consolidated(BaseModel):
    summary: str
    conflicts_found: list[str]
    recommendations: list[str]


class Explain(BaseModel):
    summary: str
    impacts: list[str]


class WhatIf(BaseModel):
    assessment: str
    budget_impact: str
    schedule_impact: str
    risk_impact: str
    recommendations: list[str]


# ---- Wizard & Operational API request bodies ----
class WizardActivity(BaseModel):
    name: str
    kind: str = "Keynote"
    duration_minutes: int = 60
    preferred_time: str = "10:00"
    participant_count: int = 100
    resources: list[str] = Field(default_factory=list)


class StructuredEventIn(BaseModel):
    # Step 1: Basic details
    name: str
    category: str = "Technology"
    event_type: str = "Physical"  # Physical | Virtual | Hybrid
    scale: str = "Medium"  # Small | Medium | Large | National | International
    description: str = ""
    objectives: str = ""
    theme: str = ""
    organisation: str = ""
    # Step 2: Date & location
    start_date: str = ""
    end_date: str = ""
    start_time: str = "09:00"
    end_time: str = "18:00"
    country: str = "India"
    state: str = ""
    city: str = ""
    venue_name: str = ""
    venue_capacity: int = 300
    venue_setting: str = "Indoor"  # Indoor | Outdoor | Hybrid
    duration_days: int = 1
    # Step 3: Attendee info
    attendees: int = 150
    min_attendees: int = 50
    max_capacity: int = 300
    vip_guests: int = 5
    speakers: int = 6
    volunteers: int = 20
    organisers: int = 8
    staff_members: int = 10
    audience_type: str = "Mixed audience"
    accommodation_required: bool = False
    accommodation_details: str = ""
    food_required: bool = True
    food_details: str = ""
    # Step 4: Budget & finance
    budget_inr: float = 300000
    currency: str = "INR"
    sponsorship_amount: float = 0
    ticket_revenue: float = 0
    registration_revenue: float = 0
    other_revenue: float = 0
    contingency_pct: float = 10.0
    budget_allocations: dict[str, float] = Field(default_factory=dict)
    # Step 5: Activities & schedule
    activities: list[WizardActivity] = Field(default_factory=list)
    # Step 6: Resources & team
    resources: list[str] = Field(default_factory=list)
    departments: list[str] = Field(default_factory=list)
    # Step 7: Special requirements
    accessibility: str = ""
    security_reqs: str = ""
    medical_reqs: str = ""
    dietary_reqs: str = ""
    sustainability: str = ""
    venue_restrictions: str = ""
    legal_permissions: str = ""
    additional_instructions: str = ""
    # Optional quick-save draft flag
    save_as_draft_only: bool = False


class PlanIn(BaseModel):
    prompt: str


class ReplanIn(BaseModel):
    change: str


class TaskStatusIn(BaseModel):
    status: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    owner: Optional[str] = None
    department: Optional[str] = None
    priority: Optional[Literal["High", "Medium", "Low"]] = None
    deadline_days_before: Optional[int] = None
    depends_on: Optional[list[str]] = None
    estimated_cost: Optional[float] = None
    milestone: Optional[bool] = None


class TaskCreateIn(BaseModel):
    title: str
    description: str = ""
    owner: str = "Unassigned"
    department: str = "Logistics"
    priority: Literal["High", "Medium", "Low"] = "Medium"
    deadline_days_before: int = 14
    status: str = "Not Started"
    depends_on: list[str] = Field(default_factory=list)
    estimated_cost: float = 0.0
    milestone: bool = False


class ApproveIn(BaseModel):
    accept: bool


class SectionsIn(BaseModel):
    budget: Optional[dict[str, Any]] = None
    schedule: Optional[dict[str, Any]] = None
    risks: Optional[dict[str, Any]] = None
    team_responsibilities: Optional[list[dict[str, Any]]] = None


class WhatIfIn(BaseModel):
    question: str


class WhatIfSimIn(BaseModel):
    scenario_type: Literal[
        "add_attendees",
        "budget_reduction",
        "catering_increase",
        "extend_day",
        "volunteer_shortage",
        "speaker_cancel",
        "venue_unavailable",
        "custom",
    ]
    parameter: Optional[float] = None
    question: str = ""


class ExpenseIn(BaseModel):
    category: str
    description: str
    amount: float
    vendor: str = ""
    paid_on: str = ""


class TeamMemberIn(BaseModel):
    name: str
    role: str
    department: str
    email: str = ""
    phone: str = ""
    status: str = "Active"


class RiskCreateIn(BaseModel):
    title: str
    probability: Literal["Low", "Medium", "High"] = "Medium"
    severity: Literal["Low", "Medium", "High", "Critical"] = "Medium"
    impact: str
    mitigation: str
    contingency: str
    linked_task: Optional[str] = None
    status: Literal["Open", "Mitigating", "Resolved"] = "Open"


class RiskUpdateIn(BaseModel):
    status: Optional[Literal["Open", "Mitigating", "Resolved"]] = None
    mitigation: Optional[str] = None
    contingency: Optional[str] = None


class BudgetSuggestIn(BaseModel):
    total_budget: float = 300000
    attendees: int = 200
    duration_days: int = 1
    category: str = "Technology"
    event_type: str = "Physical"
    accommodation_required: bool = False
    food_required: bool = True
    contingency_pct: float = 10.0
    use_ai: bool = False
