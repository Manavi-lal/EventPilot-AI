import copy
import json
from datetime import datetime
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import config
from database import (
    init_db,
    get_db,
    SessionLocal,
    Event,
    Expense,
    TeamMember,
    SimulationRecord,
)
import agents
import seed_data
from schemas import (
    PlanIn,
    ReplanIn,
    TaskStatusIn,
    TaskCreateIn,
    ApproveIn,
    SectionsIn,
    WhatIfIn,
    WhatIfSimIn,
    StructuredEventIn,
    ExpenseIn,
    TeamMemberIn,
    RiskCreateIn,
    RiskUpdateIn,
    BudgetSuggestIn,
)

init_db()
app = FastAPI(title="EventPilot AI")
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
AI_SETUP = (
    "AI provider is not configured. Check backend/.env and make sure Ollama is running with the configured model."
)


def ser_expense(x: Expense) -> dict:
    return {
        "id": x.id,
        "event_id": x.event_id,
        "category": x.category,
        "description": x.description,
        "amount": x.amount,
        "vendor": x.vendor,
        "paid_on": x.paid_on,
        "created_at": x.created_at.isoformat() if x.created_at else "",
    }


def ser_member(m: TeamMember) -> dict:
    return {
        "id": m.id,
        "event_id": m.event_id,
        "name": m.name,
        "role": m.role,
        "department": m.department,
        "email": m.email,
        "phone": m.phone,
        "status": m.status,
    }


def ser_sim(s: SimulationRecord) -> dict:
    return {
        "id": s.id,
        "event_id": s.event_id,
        "scenario_type": s.scenario_type,
        "title": s.title,
        "parameter": s.parameter,
        "status": s.status,
        "result": s.result,
        "created_at": s.created_at.isoformat() if s.created_at else "",
    }


def ser(e: Event, db=None) -> dict:
    expenses = []
    team_members = []
    simulations = []
    if db is not None:
        expenses = [
            ser_expense(x)
            for x in db.query(Expense).filter(Expense.event_id == e.id).order_by(Expense.id.desc()).all()
        ]
        team_members = [
            ser_member(m)
            for m in db.query(TeamMember).filter(TeamMember.event_id == e.id).order_by(TeamMember.id.asc()).all()
        ]
        simulations = [
            ser_sim(s)
            for s in db.query(SimulationRecord)
            .filter(SimulationRecord.event_id == e.id)
            .order_by(SimulationRecord.id.desc())
            .all()
        ]
    return {
        "id": e.id,
        "name": e.name,
        "created_at": e.created_at.isoformat() if e.created_at else "",
        "status": e.status,
        "requirements": e.requirements,
        "plan": e.plan,
        "pending": e.pending,
        "log": e.log or [],
        "expenses": expenses,
        "team_members": team_members,
        "simulations": simulations,
    }


def log(e: Event, action: str):
    e.log = (e.log or []) + [{"at": datetime.utcnow().isoformat(), "action": action}]


def sse(o):
    return f"data: {json.dumps(o, default=str)}\n\n"


def get(db, eid: int) -> Event:
    e = db.get(Event, eid)
    if not e:
        raise HTTPException(404, "Event not found")
    return e


def stream_response(gen):
    return StreamingResponse(gen, media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@app.get("/api/health")
def health():
    status = config.check_ollama_status()
    return {
        "ok": True,
        "ai_configured": config.ai_configured(),
        "provider": config.LLM_PROVIDER,
        "model": config.active_model(),
        "ollama_url": config.OLLAMA_BASE_URL,
        "ollama_reachable": status["reachable"],
        "model_available": status["model_available"],
        "models": status["models"],
        "error": status["error"],
    }


@app.get("/api/events")
def list_events(db=Depends(get_db)):
    return [ser(e, db) for e in db.query(Event).order_by(Event.id.desc()).all()]


@app.get("/api/events/{eid}")
def read_event(eid: int, db=Depends(get_db)):
    return ser(get(db, eid), db)


@app.delete("/api/events/{eid}")
def delete_event(eid: int, db=Depends(get_db)):
    e = get(db, eid)
    db.query(Expense).filter(Expense.event_id == eid).delete()
    db.query(TeamMember).filter(TeamMember.event_id == eid).delete()
    db.query(SimulationRecord).filter(SimulationRecord.event_id == eid).delete()
    db.delete(e)
    db.commit()
    return {"ok": True}


@app.post("/api/demo/seed")
def seed_demo_event(db=Depends(get_db)):
    existing = db.query(Event).filter(Event.name == "National AI and Technology Hackathon").first()
    if existing:
        return ser(existing, db)
    req, plan, expenses, team = seed_data.build_hackathon_seed()
    e = Event(
        name=req["name"],
        status="approved",
        requirements=req,
        plan=plan,
        log=[
            {"at": datetime.utcnow().isoformat(), "action": "Loaded demonstration blueprint: National AI and Technology Hackathon"},
            {"at": datetime.utcnow().isoformat(), "action": "Seeded budget ledger, 2-day schedule, team roster, and risk register"},
        ],
    )
    db.add(e)
    db.flush()
    for ex in expenses:
        db.add(Expense(event_id=e.id, **ex))
    for tm in team:
        db.add(TeamMember(event_id=e.id, **tm))
    db.commit()
    db.refresh(e)
    return ser(e, db)


@app.post("/api/budget/suggest")
def suggest_budget(body: BudgetSuggestIn):
    return agents.suggest_budget_allocations(
        total_budget=body.total_budget,
        attendees=body.attendees,
        duration_days=body.duration_days,
        category=body.category,
        event_type=body.event_type,
        accommodation_required=body.accommodation_required,
        food_required=body.food_required,
        contingency_pct=body.contingency_pct,
    )


@app.post("/api/events/draft")
def save_wizard_draft(body: StructuredEventIn, db=Depends(get_db)):
    req = agents._structured_to_req(body.model_dump())
    budget = agents._fallback_budget(req)
    schedule = agents._fallback_schedule(req)
    risks = agents._fallback_risks(req, [])
    plan = {
        "overview": body.description or f"Draft blueprint for {req['name']} in {req['location']}.",
        "planning_strategy": "Draft saved from structured wizard. Run AI generation to produce tailored tasks and insights.",
        "tasks": [],
        "resources": req["requirements"],
        "recommendations": ["Generate AI Blueprint to populate detailed tasks, dependencies, and risk intelligence."],
        "success_metrics": [],
        "budget": budget,
        "schedule": schedule,
        "risks": risks,
        "team_responsibilities": agents.derive_team_responsibilities(req, []),
        "summary": f"Saved draft for {req['name']} ({req['attendees']} attendees, ₹{int(req['budget_inr']):,}).",
        "conflicts_found": [],
        "agent_warnings": [],
        "assumed_fields": req.get("assumed_fields", []),
    }
    e = Event(name=req["name"], status="draft", requirements=req, plan=plan, log=[])
    log(e, "Saved structured event draft from wizard")
    db.add(e)
    db.commit()
    db.refresh(e)
    return ser(e, db)


def _auto_create_team_leads(db, eid: int, req: dict):
    depts = req.get("departments") or ["Logistics", "Finance", "Marketing", "Technical", "Hospitality", "Security", "Registration"]
    for d in depts[:8]:
        db.add(TeamMember(event_id=eid, name=f"{d} Lead", role="Department Lead", department=d, status="Active"))


@app.post("/api/plan/stream")
def plan_stream(body: PlanIn):
    def gen():
        try:
            if not config.ai_configured():
                yield sse({"type": "error", "code": "ai_not_configured", "message": AI_SETUP})
                return
            for ev in agents.run_stream({"prompt": body.prompt}):
                if ev["type"] != "result":
                    yield sse(ev)
                    continue
                acc = ev["state"]
                if acc.get("needs_clarification"):
                    yield sse({"type": "clarify", "requirements": acc["req"]})
                    return
                with SessionLocal() as db:
                    plan = agents.assemble(acc)
                    e = Event(
                        name=acc["req"]["name"],
                        requirements=acc["req"],
                        plan=plan,
                        status="draft",
                        log=[],
                    )
                    log(e, "Orchestrator generated blueprint with parallel LangGraph agents")
                    db.add(e)
                    db.flush()
                    _auto_create_team_leads(db, e.id, acc["req"])
                    db.commit()
                    db.refresh(e)
                    yield sse({"type": "saved", "event": ser(e, db)})
        except Exception as ex:
            yield sse({"type": "error", "message": str(ex)})

    return stream_response(gen())


@app.post("/api/plan/structured/stream")
def plan_structured_stream(body: StructuredEventIn):
    def gen():
        try:
            if not config.ai_configured():
                yield sse({"type": "error", "code": "ai_not_configured", "message": AI_SETUP})
                return
            for ev in agents.run_stream({"structured": body.model_dump()}):
                if ev["type"] != "result":
                    yield sse(ev)
                    continue
                acc = ev["state"]
                with SessionLocal() as db:
                    plan = agents.assemble(acc)
                    e = Event(
                        name=acc["req"]["name"],
                        requirements=acc["req"],
                        plan=plan,
                        status="draft",
                        log=[],
                    )
                    log(e, "Generated structured event blueprint via parallel multi-agent workflow")
                    db.add(e)
                    db.flush()
                    _auto_create_team_leads(db, e.id, acc["req"])
                    db.commit()
                    db.refresh(e)
                    yield sse({"type": "saved", "event": ser(e, db)})
        except Exception as ex:
            yield sse({"type": "error", "message": str(ex)})

    return stream_response(gen())


@app.post("/api/events/{eid}/replan/stream")
def replan_stream(eid: int, body: ReplanIn):
    def gen():
        try:
            if not config.ai_configured():
                yield sse({"type": "error", "code": "ai_not_configured", "message": AI_SETUP})
                return
            with SessionLocal() as db:
                e = get(db, eid)
                prior = {"requirements": e.requirements, "plan": e.plan}
                for ev in agents.run_stream({"prompt": body.change, "prior": prior}):
                    if ev["type"] != "result":
                        yield sse(ev)
                        continue
                    acc = ev["state"]
                    new_plan = agents.assemble(acc)
                    d = agents.diff_plans(e.plan, new_plan)
                    try:
                        ex = agents.explain(e.requirements, acc["req"], d, body.change)
                    except Exception:
                        ex = {"summary": f"Plan updated for: {body.change}", "impacts": []}
                    e.pending = {
                        "change": body.change,
                        "requirements": acc["req"],
                        "plan": new_plan,
                        "diff": d,
                        "explanation": ex,
                    }
                    log(e, f"Replanned for change: {body.change}")
                    db.commit()
                    yield sse({"type": "pending", "event": ser(e, db)})
        except Exception as ex:
            yield sse({"type": "error", "message": str(ex)})

    return stream_response(gen())


@app.post("/api/events/{eid}/approve")
def approve(eid: int, body: ApproveIn, db=Depends(get_db)):
    e = get(db, eid)
    if e.pending:
        if body.accept:
            e.requirements = e.pending["requirements"]
            e.plan = e.pending["plan"]
            e.name = e.pending["requirements"]["name"]
            log(e, "Approved replanned version")
        else:
            log(e, "Rejected replanned version")
        e.pending = None
    else:
        e.status = "approved" if body.accept else "draft"
        log(e, "Approved event blueprint" if body.accept else "Moved blueprint back to draft")
    db.commit()
    return ser(e, db)


# ---------------- Tasks CRUD ----------------
@app.post("/api/events/{eid}/tasks")
def create_task(eid: int, body: TaskCreateIn, db=Depends(get_db)):
    e = get(db, eid)
    plan = copy.deepcopy(e.plan)
    tasks = plan.get("tasks", [])
    next_num = max([int(t["id"][1:]) for t in tasks if str(t.get("id", "")).startswith("t") and t["id"][1:].isdigit()] + [0]) + 1
    new_task = {
        "id": f"t{next_num}",
        "title": body.title,
        "description": body.description,
        "owner": body.owner,
        "department": body.department,
        "priority": body.priority,
        "deadline_days_before": body.deadline_days_before,
        "status": agents.normalize_status(body.status),
        "depends_on": body.depends_on,
        "estimated_cost": body.estimated_cost,
        "milestone": body.milestone,
    }
    tasks.append(new_task)
    plan["tasks"] = tasks
    plan["team_responsibilities"] = agents.derive_team_responsibilities(e.requirements, tasks)
    e.plan = plan
    log(e, f"Created task '{body.title}'")
    db.commit()
    return ser(e, db)


@app.patch("/api/events/{eid}/tasks/{tid}")
def update_task(eid: int, tid: str, body: TaskStatusIn, db=Depends(get_db)):
    e = get(db, eid)
    plan = copy.deepcopy(e.plan)
    found = False
    for t in plan.get("tasks", []):
        if t["id"] == tid:
            found = True
            if body.status is not None:
                t["status"] = agents.normalize_status(body.status)
            if body.title is not None:
                t["title"] = body.title
            if body.description is not None:
                t["description"] = body.description
            if body.owner is not None:
                t["owner"] = body.owner
            if body.department is not None:
                t["department"] = body.department
            if body.priority is not None:
                t["priority"] = body.priority
            if body.deadline_days_before is not None:
                t["deadline_days_before"] = body.deadline_days_before
            if body.depends_on is not None:
                t["depends_on"] = body.depends_on
            if body.estimated_cost is not None:
                t["estimated_cost"] = body.estimated_cost
            if body.milestone is not None:
                t["milestone"] = body.milestone
            log(e, f"Updated task '{t['title']}' ({t['status']})")
    if not found:
        raise HTTPException(404, "Task not found")
    plan["team_responsibilities"] = agents.derive_team_responsibilities(e.requirements, plan["tasks"])
    e.plan = plan
    db.commit()
    return ser(e, db)


@app.delete("/api/events/{eid}/tasks/{tid}")
def delete_task(eid: int, tid: str, db=Depends(get_db)):
    e = get(db, eid)
    plan = copy.deepcopy(e.plan)
    before = len(plan.get("tasks", []))
    plan["tasks"] = [t for t in plan.get("tasks", []) if t["id"] != tid]
    if len(plan["tasks"]) == before:
        raise HTTPException(404, "Task not found")
    plan["team_responsibilities"] = agents.derive_team_responsibilities(e.requirements, plan["tasks"])
    e.plan = plan
    log(e, f"Deleted task {tid}")
    db.commit()
    return ser(e, db)


@app.put("/api/events/{eid}/plan")
def edit_plan(eid: int, body: SectionsIn, db=Depends(get_db)):
    e = get(db, eid)
    plan = copy.deepcopy(e.plan)
    if body.budget is not None:
        plan["budget"] = agents.recalculate_budget(body.budget, float(e.requirements.get("budget_inr", 0)))
        log(e, "Updated event budget allocations")
    if body.schedule is not None:
        plan["schedule"] = agents.detect_schedule_conflicts(body.schedule)
        log(e, "Updated event schedule & checked overlaps")
    if body.risks is not None:
        plan["risks"] = body.risks
        log(e, "Updated risk register")
    if body.team_responsibilities is not None:
        plan["team_responsibilities"] = body.team_responsibilities
        log(e, "Updated team responsibilities")
    e.plan = plan
    db.commit()
    return ser(e, db)


# ---------------- Expenses CRUD ----------------
@app.get("/api/events/{eid}/expenses")
def list_expenses(eid: int, db=Depends(get_db)):
    get(db, eid)
    return [
        ser_expense(x)
        for x in db.query(Expense).filter(Expense.event_id == eid).order_by(Expense.id.desc()).all()
    ]


@app.post("/api/events/{eid}/expenses")
def add_expense(eid: int, body: ExpenseIn, db=Depends(get_db)):
    e = get(db, eid)
    x = Expense(
        event_id=eid,
        category=body.category,
        description=body.description,
        amount=body.amount,
        vendor=body.vendor,
        paid_on=body.paid_on or datetime.utcnow().strftime("%Y-%m-%d"),
    )
    db.add(x)
    log(e, f"Recorded expense: {body.category} ₹{int(body.amount):,} ({body.description})")
    db.commit()
    return ser(e, db)


@app.delete("/api/events/{eid}/expenses/{exp_id}")
def delete_expense(eid: int, exp_id: int, db=Depends(get_db)):
    e = get(db, eid)
    x = db.get(Expense, exp_id)
    if not x or x.event_id != eid:
        raise HTTPException(404, "Expense not found")
    db.delete(x)
    log(e, f"Deleted expense '{x.description}'")
    db.commit()
    return ser(e, db)


# ---------------- Team Members CRUD ----------------
@app.get("/api/events/{eid}/team")
def list_team(eid: int, db=Depends(get_db)):
    get(db, eid)
    return [
        ser_member(m)
        for m in db.query(TeamMember).filter(TeamMember.event_id == eid).order_by(TeamMember.id.asc()).all()
    ]


@app.post("/api/events/{eid}/team")
def add_team_member(eid: int, body: TeamMemberIn, db=Depends(get_db)):
    e = get(db, eid)
    m = TeamMember(event_id=eid, **body.model_dump())
    db.add(m)
    log(e, f"Added team member {body.name} ({body.department})")
    db.commit()
    return ser(e, db)


@app.patch("/api/events/{eid}/team/{mid}")
def update_team_member(eid: int, mid: int, body: TeamMemberIn, db=Depends(get_db)):
    e = get(db, eid)
    m = db.get(TeamMember, mid)
    if not m or m.event_id != eid:
        raise HTTPException(404, "Team member not found")
    for k, v in body.model_dump().items():
        setattr(m, k, v)
    log(e, f"Updated team member {m.name}")
    db.commit()
    return ser(e, db)


@app.delete("/api/events/{eid}/team/{mid}")
def delete_team_member(eid: int, mid: int, db=Depends(get_db)):
    e = get(db, eid)
    m = db.get(TeamMember, mid)
    if not m or m.event_id != eid:
        raise HTTPException(404, "Team member not found")
    db.delete(m)
    log(e, f"Removed team member {m.name}")
    db.commit()
    return ser(e, db)


# ---------------- Risks CRUD ----------------
@app.post("/api/events/{eid}/risks")
def add_risk(eid: int, body: RiskCreateIn, db=Depends(get_db)):
    e = get(db, eid)
    plan = copy.deepcopy(e.plan)
    risks = plan.get("risks", {"risks": [], "missing_resources": []})
    risks["risks"].append(body.model_dump())
    plan["risks"] = risks
    e.plan = plan
    log(e, f"Added risk '{body.title}' ({body.severity})")
    db.commit()
    return ser(e, db)


@app.patch("/api/events/{eid}/risks/{idx}")
def update_risk(eid: int, idx: int, body: RiskUpdateIn, db=Depends(get_db)):
    e = get(db, eid)
    plan = copy.deepcopy(e.plan)
    rlist = plan.get("risks", {}).get("risks", [])
    if idx < 0 or idx >= len(rlist):
        raise HTTPException(404, "Risk not found")
    if body.status is not None:
        rlist[idx]["status"] = body.status
    if body.mitigation is not None:
        rlist[idx]["mitigation"] = body.mitigation
    if body.contingency is not None:
        rlist[idx]["contingency"] = body.contingency
    e.plan = plan
    log(e, f"Updated risk '{rlist[idx]['title']}' status to {rlist[idx]['status']}")
    db.commit()
    return ser(e, db)


# ---------------- What-If Simulator ----------------
@app.post("/api/events/{eid}/whatif")
def whatif(eid: int, body: WhatIfIn, db=Depends(get_db)):
    e = get(db, eid)
    if not config.ai_configured():
        raise HTTPException(503, AI_SETUP)
    try:
        return agents.what_if(e.requirements, e.plan, body.question)
    except Exception as ex:
        raise HTTPException(500, str(ex))


@app.post("/api/events/{eid}/simulate")
def simulate_scenario(eid: int, body: WhatIfSimIn, db=Depends(get_db)):
    e = get(db, eid)
    try:
        res = agents.simulate_whatif(
            e.requirements,
            e.plan,
            body.scenario_type,
            body.parameter,
            body.question,
        )
    except Exception as ex:
        raise HTTPException(500, str(ex))

    rec = SimulationRecord(
        event_id=eid,
        scenario_type=body.scenario_type,
        title=res["title"],
        parameter=str(body.parameter or body.question or ""),
        status="preview",
        result=res,
    )
    db.add(rec)
    log(e, f"Simulated scenario: {res['title']}")
    db.commit()
    db.refresh(rec)
    return {"simulation": ser_sim(rec), "event": ser(e, db)}


@app.get("/api/events/{eid}/simulations")
def list_simulations(eid: int, db=Depends(get_db)):
    get(db, eid)
    return [
        ser_sim(s)
        for s in db.query(SimulationRecord)
        .filter(SimulationRecord.event_id == eid)
        .order_by(SimulationRecord.id.desc())
        .all()
    ]


@app.post("/api/events/{eid}/simulations/{sid}/decision")
def decide_simulation(eid: int, sid: int, body: ApproveIn, db=Depends(get_db)):
    e = get(db, eid)
    rec = db.get(SimulationRecord, sid)
    if not rec or rec.event_id != eid:
        raise HTTPException(404, "Simulation not found")
    if body.accept:
        e.requirements = rec.result["modified_requirements"]
        e.plan = rec.result["modified_plan"]
        rec.status = "accepted"
        log(e, f"Applied simulation changes: {rec.title}")
    else:
        rec.status = "rejected"
        log(e, f"Rejected simulation changes: {rec.title}")
    db.commit()
    return {"simulation": ser_sim(rec), "event": ser(e, db)}
