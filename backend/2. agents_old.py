"""Multi-agent workflow & deterministic operations engine.

LangGraph Topology:
  understand (Orchestrator)
     -> planning (Event Planning Agent)
     -> [budgeting || scheduling] (parallel fan-out)
     -> risk_check (Risk Management Agent, barrier join)
     -> finalize (Orchestrator consolidation)

Every agent writes structured Pydantic output to shared state. Python handles all
financial sums, schedule overlap checks, status normalization, and what-if deltas.
"""
import copy
import json
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, END
import requests
from openai import OpenAI
import config
from schemas import (
    Requirements,
    PlanOut,
    ScheduleOut,
    RiskOut,
    Explain,
    WhatIf,
)


BUDGET_CATEGORIES_15 = [
    "Venue",
    "Catering",
    "Accommodation",
    "Transportation",
    "Speakers",
    "Technology",
    "Marketing",
    "Decoration",
    "Security",
    "Medical",
    "Staff",
    "Prizes",
    "Logistics",
    "Miscellaneous",
]


def _extract_json(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        lines = raw.splitlines()
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        raw = "\n".join(lines).strip()
    start = raw.find("{")
    end = raw.rfind("}")
    if start != -1 and end != -1 and end > start:
        raw = raw[start : end + 1]
    return json.loads(raw)


def llm(system: str, user: str, schema, timeout: int = 120):
    """Call local Ollama (qwen2.5:3b) or optional OpenAI API and validate structured JSON."""
    if config.LLM_PROVIDER == "ollama":
        url = f"{config.OLLAMA_BASE_URL}/api/chat"
        payload = {
            "model": config.OLLAMA_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": system
                    + "\nReturn ONLY valid compact JSON matching the supplied schema. Keep strings concise.",
                },
                {"role": "user", "content": user},
            ],
            "stream": False,
            "keep_alive": "10m",
            "format": schema.model_json_schema(),
            "options": {"temperature": 0.1, "num_ctx": 2048, "num_predict": 550},
        }
        last_err = None
        for attempt in range(2):
            try:
                response = requests.post(url, json=payload, timeout=timeout)
                response.raise_for_status()
                content = response.json().get("message", {}).get("content", "")
                data = _extract_json(content)
                return schema.model_validate(data)
            except requests.RequestException as exc:
                raise RuntimeError(
                    f"Could not reach Ollama at {config.OLLAMA_BASE_URL}. "
                    f"Make sure Ollama is running and model '{config.OLLAMA_MODEL}' is pulled. Details: {exc}"
                ) from exc
            except (json.JSONDecodeError, ValueError, TypeError) as exc:
                last_err = exc
                if attempt == 0:
                    payload["options"]["temperature"] = 0.05
                    continue
        raise RuntimeError(f"Ollama returned invalid {schema.__name__} output: {last_err}")

    if config.LLM_PROVIDER == "openai":
        if not config.OPENAI_API_KEY:
            raise RuntimeError("OPENAI_API_KEY is not configured.")
        client = OpenAI(api_key=config.OPENAI_API_KEY)
        result = client.beta.chat.completions.parse(
            model=config.OPENAI_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            response_format=schema,
        )
        message = result.choices[0].message
        if message.refusal:
            raise RuntimeError(message.refusal)
        return message.parsed

    raise RuntimeError("Unsupported LLM_PROVIDER. Use 'ollama' or 'openai'.")


class S(TypedDict, total=False):
    prompt: str
    structured: dict
    prior: dict
    req: dict
    plan: dict
    budget: dict
    schedule: dict
    risks: dict
    final: dict
    needs_clarification: bool
    warnings: Annotated[list[str], operator.add]


J = lambda o: json.dumps(o, ensure_ascii=False)
CUR = "All money is in Indian rupees (INR). Keep estimates realistic for India and the event scale."


def normalize_status(s: str) -> str:
    m = {
        "todo": "Not Started",
        "not started": "Not Started",
        "not_started": "Not Started",
        "in_progress": "In Progress",
        "in progress": "In Progress",
        "blocked": "Blocked",
        "done": "Completed",
        "completed": "Completed",
    }
    return m.get((s or "").strip().lower(), "Not Started")


def suggest_budget_allocations(
    total_budget: float,
    attendees: int = 200,
    duration_days: int = 1,
    category: str = "Technology",
    event_type: str = "Physical",
    accommodation_required: bool = False,
    food_required: bool = True,
    contingency_pct: float = 10.0,
) -> dict:
    """Deterministic realistic budget split across the 14 operational categories + contingency."""
    total_budget = max(float(total_budget or 0), 1000.0)
    contingency_pct = max(0.0, min(float(contingency_pct or 10.0), 30.0))
    contingency = round(total_budget * (contingency_pct / 100.0), 2)
    distributable = round(total_budget - contingency, 2)

    if event_type.lower() == "virtual":
        weights = {
            "Venue": 0.02,
            "Catering": 0.0,
            "Accommodation": 0.0,
            "Transportation": 0.02,
            "Speakers": 0.25,
            "Technology": 0.32,
            "Marketing": 0.15,
            "Decoration": 0.01,
            "Security": 0.03,
            "Medical": 0.0,
            "Staff": 0.06,
            "Prizes": 0.08,
            "Logistics": 0.03,
            "Miscellaneous": 0.03,
        }
    else:
        weights = {
            "Venue": 0.22,
            "Catering": 0.22 if food_required else 0.02,
            "Accommodation": 0.10 if accommodation_required else 0.02,
            "Transportation": 0.04,
            "Speakers": 0.10,
            "Technology": 0.09,
            "Marketing": 0.06,
            "Decoration": 0.04,
            "Security": 0.03,
            "Medical": 0.02,
            "Staff": 0.05,
            "Prizes": 0.07 if category in ("Technology", "Sports", "Cultural", "Education") else 0.02,
            "Logistics": 0.05,
            "Miscellaneous": 0.03,
        }

    w_sum = sum(weights.values()) or 1.0
    allocs = {}
    running = 0.0
    keys = list(weights.keys())
    for k in keys[:-1]:
        val = round(distributable * (weights[k] / w_sum), -2)
        allocs[k] = max(0.0, val)
        running += allocs[k]
    allocs[keys[-1]] = round(max(0.0, distributable - running), 2)

    return {
        "total_budget": total_budget,
        "contingency_pct": contingency_pct,
        "contingency": contingency,
        "allocations": allocs,
        "allocated_total": round(sum(allocs.values()), 2),
        "remaining": round(total_budget - sum(allocs.values()) - contingency, 2),
    }


def recalculate_budget(budget: dict, total_budget: float) -> dict:
    """Deterministic financial calculation: never let LLM sums drift."""
    cats = budget.get("categories", [])
    contingency = float(budget.get("contingency") or 0)
    allocated_cats = sum(float(c.get("allocated") or 0) for c in cats)
    estimated_total = sum(float(c.get("estimated") or 0) for c in cats)
    warnings = list(budget.get("warnings") or [])

    for c in cats:
        c["allocated"] = round(float(c.get("allocated") or 0), 2)
        c["estimated"] = round(float(c.get("estimated") or 0), 2)
        if c["estimated"] > c["allocated"] and c["allocated"] > 0:
            msg = f"{c['name']} estimated spend (₹{int(c['estimated']):,}) exceeds allocation (₹{int(c['allocated']):,})."
            if msg not in warnings:
                warnings.append(msg)

    if allocated_cats + contingency > total_budget + 1:
        msg = f"Total allocations plus contingency (₹{int(allocated_cats + contingency):,}) exceed total budget (₹{int(total_budget):,})."
        if msg not in warnings:
            warnings.append(msg)

    budget["allocated_total"] = round(allocated_cats, 2)
    budget["estimated_total"] = round(estimated_total, 2)
    budget["remaining"] = round(total_budget - estimated_total, 2)
    budget["contingency"] = round(contingency, 2)
    budget["warnings"] = warnings[:8]
    return budget


def _parse_hhmm(t: str) -> int | None:
    try:
        parts = (t or "").strip().split(":")
        h, m = int(parts[0]), int(parts[1])
        if 0 <= h <= 23 and 0 <= m <= 59:
            return h * 60 + m
    except Exception:
        return None
    return None


def detect_schedule_conflicts(schedule: dict) -> dict:
    """Deterministic Python overlap detector across each day's sessions."""
    conflicts: list[str] = []
    for d in schedule.get("days", []):
        day_num = d.get("day", 1)
        sessions = d.get("sessions", [])
        parsed = []
        for idx, s in enumerate(sessions):
            st = _parse_hhmm(s.get("start", ""))
            en = _parse_hhmm(s.get("end", ""))
            if st is None or en is None:
                conflicts.append(f"Day {day_num}: '{s.get('title')}' has invalid time format ({s.get('start')}-{s.get('end')}).")
            elif en <= st:
                conflicts.append(f"Day {day_num}: '{s.get('title')}' ends at or before it starts ({s.get('start')}-{s.get('end')}).")
            else:
                parsed.append((st, en, s.get("title", f"Session {idx+1}"), s.get("location", "Main Hall")))
        parsed.sort(key=lambda x: x[0])
        for i in range(len(parsed) - 1):
            a_st, a_en, a_title, a_loc = parsed[i]
            b_st, b_en, b_title, b_loc = parsed[i + 1]
            if b_st < a_en and a_loc == b_loc:
                conflicts.append(
                    f"Day {day_num}: '{a_title}' overlaps with '{b_title}' in {a_loc}."
                )
    existing = [c for c in (schedule.get("conflicts") or []) if "no conflict" not in c.lower()]
    merged = list(dict.fromkeys(conflicts + existing))
    schedule["conflicts"] = merged
    return schedule


def _structured_to_req(st: dict) -> dict:
    """Convert 7-step Wizard payload to normalized requirements dict with explicit assumptions."""
    assumed: list[str] = []
    name = (st.get("name") or "Untitled Event").strip()
    city = (st.get("city") or "").strip()
    state = (st.get("state") or "").strip()
    country = (st.get("country") or "India").strip()
    venue = (st.get("venue_name") or "").strip()
    loc_parts = [p for p in [venue, city, state, country] if p]
    location = ", ".join(loc_parts) if loc_parts else "Bhubaneswar, Odisha, India"
    if not city:
        assumed.append("City/location defaulted because venue city was left blank")

    duration = max(1, int(st.get("duration_days") or 1))
    attendees = max(10, int(st.get("attendees") or 150))
    budget_inr = max(1000.0, float(st.get("budget_inr") or 300000))

    req_list = list(st.get("resources") or [])
    if st.get("food_required") and "Food & Catering" not in req_list:
        req_list.append("Food & Catering")
    if st.get("accommodation_required") and "Accommodation" not in req_list:
        req_list.append("Accommodation")
    if st.get("accessibility"):
        req_list.append(f"Accessibility: {st['accessibility']}")
    if st.get("security_reqs"):
        req_list.append(f"Security: {st['security_reqs']}")
    if st.get("medical_reqs"):
        req_list.append(f"Medical: {st['medical_reqs']}")

    return {
        **st,
        "name": name,
        "event_type": f"{st.get('category', 'Technology')} ({st.get('event_type', 'Physical')}, {st.get('scale', 'Medium')})",
        "format": st.get("event_type", "Physical"),
        "location": location,
        "date": st.get("start_date") or None,
        "duration_days": duration,
        "budget_inr": budget_inr,
        "attendees": attendees,
        "requirements": req_list,
        "missing": [],
        "questions": [],
        "assumed_fields": assumed,
    }


# ---------------- 1. Orchestrator: understanding ----------------
def understand(s: S):
    if s.get("structured") and not s.get("prior"):
        return {"req": _structured_to_req(s["structured"]), "needs_clarification": False}

    sys = (
        "You are the Orchestrator of an event-planning team. Extract structured requirements from the "
        "user's brief. NEVER block with unnecessary questions: if budget, attendee count, duration, or "
        "location are absent, infer defaults (1 day, 150 attendees, ₹250000, City Venue) and keep "
        "`missing` and `questions` as EMPTY lists. " + CUR
    )
    if s.get("prior"):
        user = (
            f"CURRENT REQUIREMENTS:\n{J(s['prior']['requirements'])}\n\nCHANGE REQUEST:\n{s['prompt']}\n"
            "Return the full updated requirements; missing and questions MUST be empty lists."
        )
    else:
        user = s["prompt"]

    req = llm(sys, user, Requirements, timeout=90).model_dump()
    assumed: list[str] = []
    if not req.get("duration_days") or req["duration_days"] < 1:
        req["duration_days"] = 1
        assumed.append("Duration defaulted to 1 day")
    if not req.get("attendees") or req["attendees"] < 1:
        req["attendees"] = 150
        assumed.append("Attendees assumed as 150")
    if not req.get("budget_inr") or req["budget_inr"] < 1000:
        req["budget_inr"] = 250000.0
        assumed.append("Budget assumed as ₹2,50,000")
    if not req.get("location"):
        req["location"] = "Bengaluru, India"
        assumed.append("Location assumed as Bengaluru, India")

    if s.get("prior"):
        merged = {**s["prior"]["requirements"], **req}
        merged["missing"] = []
        merged["questions"] = []
        req = merged
    else:
        req["missing"] = []
        req["questions"] = []
    req["assumed_fields"] = assumed
    req.setdefault("departments", ["Logistics", "Finance", "Marketing", "Technical", "Hospitality", "Security", "Registration"])
    return {"req": req, "needs_clarification": False}


# ---------------- 2. Event Planning Agent ----------------
def _fallback_plan(req: dict) -> dict:
    name = req.get("name", "Event")
    loc = req.get("location", "Selected Venue")
    att = req.get("attendees", 150)
    tasks = [
        {"id": "t1", "title": f"Confirm venue booking & permits in {loc}", "description": "Lock venue contract, floor layout, and safety clearances.", "priority": "High", "deadline_days_before": 45, "depends_on": [], "milestone": True, "department": "Logistics", "estimated_cost": round(float(req.get("budget_inr", 200000)) * 0.2, -2), "owner": "Logistics Lead", "status": "Not Started"},
        {"id": "t2", "title": "Confirm keynote speakers & session leads", "description": "Finalize speaker lineup, travel plans, and session abstracts.", "priority": "High", "deadline_days_before": 30, "depends_on": [], "milestone": True, "department": "Sponsorship", "estimated_cost": round(float(req.get("budget_inr", 200000)) * 0.1, -2), "owner": "Sponsorship Lead", "status": "Not Started"},
        {"id": "t3", "title": f"Launch registration & outreach for {att} attendees", "description": "Publish registration portal, badges, and attendee confirmations.", "priority": "High", "deadline_days_before": 25, "depends_on": [], "milestone": True, "department": "Registration", "estimated_cost": 10000.0, "owner": "Registration Lead", "status": "Not Started"},
        {"id": "t4", "title": "Finalize catering & hospitality vendor", "description": "Confirm meal headcounts, dietary counters, and hydration stations.", "priority": "High", "deadline_days_before": 14, "depends_on": [f"Launch registration & outreach for {att} attendees"], "milestone": False, "department": "Hospitality", "estimated_cost": round(float(req.get("budget_inr", 200000)) * 0.2, -2), "owner": "Hospitality Lead", "status": "Not Started"},
        {"id": "t5", "title": "Setup AV, Wi-Fi & power backup", "description": "Test projectors, microphones, enterprise Wi-Fi, and UPS.", "priority": "High", "deadline_days_before": 5, "depends_on": [f"Confirm venue booking & permits in {loc}"], "milestone": True, "department": "Technical", "estimated_cost": round(float(req.get("budget_inr", 200000)) * 0.1, -2), "owner": "Technical Lead", "status": "Not Started"},
        {"id": "t6", "title": "Brief volunteers, security & medical desk", "description": "Run check-in rehearsal, emergency protocol, and floor assignments.", "priority": "Medium", "deadline_days_before": 2, "depends_on": [], "milestone": False, "department": "Security", "estimated_cost": 15000.0, "owner": "Security Lead", "status": "Not Started"},
    ]
    return {
        "overview": f"{name} is a {req.get('duration_days', 1)}-day event in {loc} for {att} attendees.",
        "planning_strategy": "Lock venue and core vendors first, open registrations in parallel, and execute technical rehearsal 48 hours before kickoff.",
        "tasks": tasks,
        "resources": req.get("requirements") or ["Projectors", "Wi-Fi", "Sound systems", "Registration desks", "Volunteers"],
        "recommendations": [
            "Confirm venue and catering contracts at least 3 weeks prior to lock pricing.",
            "Run a full AV and Wi-Fi load test 24 hours before doors open.",
        ],
        "success_metrics": [
            f"{att}+ targeted registrations and smooth check-in",
            "Budget variance within ±5% of allocation",
            "Zero unresolved schedule or infrastructure disruptions",
        ],
    }


def planning(s: S):
    req = s["req"]
    sys = (
        "You are the Event Planning Agent. Produce a concise `overview`, 1-sentence `planning_strategy`, "
        "6-8 concrete `tasks` (short titles & 1-line descriptions, priority High/Medium/Low, deadline_days_before, "
        "depends_on, 3-4 milestones, department, estimated_cost), `resources`, 3 `recommendations`, and 3 `success_metrics`. "
        + CUR
    )
    compact_req = {
        k: req.get(k)
        for k in [
            "name", "event_type", "location", "duration_days", "budget_inr", "attendees",
            "objectives", "activities", "resources", "departments",
        ]
        if req.get(k) not in (None, "", [], False)
    }
    user = f"REQUIREMENTS:\n{J(compact_req)}"
    old = {}
    if s.get("prior"):
        old = {t["title"]: t["status"] for t in s["prior"]["plan"].get("tasks", [])}
        user += f"\nReuse task titles where valid: {J(list(old)[:8])}"

    try:
        p = llm(sys, user, PlanOut, timeout=140).model_dump()
        if not p.get("tasks"):
            raise ValueError("Empty task list")
        for i, t in enumerate(p["tasks"], 1):
            t["id"] = f"t{i}"
            t["status"] = normalize_status(old.get(t["title"], "Not Started"))
            t["owner"] = t.get("owner") or f"{t.get('department', 'Operations')} Lead"
            t["department"] = t.get("department") or "Logistics"
            t["estimated_cost"] = round(float(t.get("estimated_cost") or 0), 2)
        return {"plan": p}
    except Exception as exc:
        fb = _fallback_plan(req)
        return {
            "plan": fb,
            "warnings": [f"Planning Agent used baseline blueprint ({exc})"],
        }


# ---------------- 3a. Budget Agent (parallel with scheduling) ----------------
def _fallback_budget(req: dict) -> dict:
    total = float(req.get("budget_inr", 300000))
    cont_pct = float(req.get("contingency_pct", 10.0))
    user_allocs = {k: float(v) for k, v in (req.get("budget_allocations") or {}).items() if float(v or 0) > 0}

    if user_allocs:
        contingency = round(total * (cont_pct / 100.0), 2)
        cats = [
            {"name": k, "allocated": v, "estimated": round(v * 0.96, 2), "notes": "User-configured allocation"}
            for k, v in user_allocs.items()
        ]
    else:
        sug = suggest_budget_allocations(
            total,
            req.get("attendees", 150),
            req.get("duration_days", 1),
            req.get("category", "Technology"),
            req.get("format", "Physical"),
            bool(req.get("accommodation_required")),
            bool(req.get("food_required", True)),
            cont_pct,
        )
        contingency = sug["contingency"]
        cats = [
            {"name": k, "allocated": v, "estimated": round(v * 0.96, 2), "notes": "Deterministic scale-based estimate"}
            for k, v in sug["allocations"].items()
            if v > 0
        ]

    return recalculate_budget(
        {
            "categories": cats,
            "contingency": contingency,
            "warnings": [],
            "optimizations": [
                "Negotiate early-bird venue and catering packages to protect contingency.",
                "Adopt QR digital passes and certificates to eliminate print costs.",
            ],
        },
        total,
    )


def budgeting(s: S):
    """Deterministic budget engine for exact financial arithmetic."""
    return {"budget": _fallback_budget(s["req"])}


# ---------------- 3b. Scheduling Agent (parallel with budgeting) ----------------
def _fallback_schedule(req: dict) -> dict:
    days_n = max(1, int(req.get("duration_days") or 1))
    acts = req.get("activities") or []
    days = []
    for d in range(1, days_n + 1):
        sessions = [
            {"start": "08:30", "end": "09:30", "title": "Registration & Check-in", "kind": "Registration", "speaker": None, "location": "Main Lobby", "coordinator": "Registration Lead", "resources": ["Registration desks", "Wi-Fi"]},
            {"start": "09:30", "end": "10:30", "title": f"Day {d} Opening & Keynote", "kind": "Keynote", "speaker": "Lead Speaker", "location": "Main Auditorium", "coordinator": "Program Lead", "resources": ["Projectors", "Sound systems"]},
            {"start": "10:45", "end": "13:00", "title": acts[0]["name"] if acts else "Core Event Track", "kind": acts[0].get("kind", "Workshop") if acts else "Workshop", "speaker": None, "location": "Hall A", "coordinator": "Technical Lead", "resources": ["Laptops", "Wi-Fi"]},
            {"start": "13:00", "end": "14:00", "title": "Networking Lunch", "kind": "Meal", "speaker": None, "location": "Dining Area", "coordinator": "Hospitality Lead", "resources": ["Seating"]},
            {"start": "14:00", "end": "17:00", "title": "Afternoon Sessions & Mentorship", "kind": "Workshop", "speaker": None, "location": "Main Hall", "coordinator": "Operations Lead", "resources": ["Projectors", "Microphones"]},
        ]
        days.append({"day": d, "sessions": sessions})
    return detect_schedule_conflicts({"days": days, "conflicts": [], "notes": "Baseline deterministic schedule."})


def scheduling(s: S):
    req = s["req"]
    days_n = max(1, int(req.get("duration_days") or 1))
    sys = (
        f"You are the Scheduling Agent. Build a concise 24h HH:MM timeline for {days_n} day(s), "
        "4-6 sessions per day (registration, keynote, main activities, lunch, closing). "
        f"The `days` list MUST have exact length {days_n}."
    )
    user = (
        f"EVENT: {req.get('name')} | {req.get('start_time', '09:00')}-{req.get('end_time', '18:00')} | "
        f"Days: {days_n} | Venue: {req.get('venue_name') or req.get('location')}\n"
        f"ACTIVITIES: {J([a.get('name') for a in req.get('activities', [])])}"
    )
    try:
        sc = llm(sys, user, ScheduleOut, timeout=90).model_dump()
        if not sc.get("days"):
            raise ValueError("Empty schedule days")
        sc = detect_schedule_conflicts(sc)
        return {"schedule": sc}
    except Exception as exc:
        return {
            "schedule": _fallback_schedule(req),
            "warnings": [f"Scheduling Agent used baseline fallback ({exc})"],
        }


# ---------------- 4. Risk Management Agent ----------------
def _fallback_risks(req: dict, tasks: list) -> dict:
    first_task = tasks[0]["title"] if tasks else None
    return {
        "risks": [
            {
                "title": "Vendor or Catering Delay",
                "probability": "Medium",
                "severity": "High",
                "impact": "Delays meal service and disrupts afternoon session timing.",
                "mitigation": "Lock SLA penalties and confirm delivery 48 hours prior.",
                "contingency": "Activate backup local caterer on standby.",
                "linked_task": first_task,
                "status": "Open",
            },
            {
                "title": "Internet & Power Disruption",
                "probability": "Medium",
                "severity": "Critical",
                "impact": "Halts demos, registration check-ins, and live presentations.",
                "mitigation": "Provision dual ISP failover and pre-tested UPS/DG backup.",
                "contingency": "Switch to offline check-in sheets and mobile hotspot routers.",
                "linked_task": first_task,
                "status": "Open",
            },
            {
                "title": "Key Speaker Cancellation",
                "probability": "Low",
                "severity": "High",
                "impact": "Leaves marquee keynote slot unfilled.",
                "mitigation": "Confirm travel 7 days ahead and prepare a co-speaker.",
                "contingency": "Promote panel moderator or run live remote keynote.",
                "linked_task": first_task,
                "status": "Open",
            },
        ],
        "missing_resources": [],
    }


def risk_check(s: S):
    req = s["req"]
    tasks = s["plan"]["tasks"]
    sys = (
        "You are the Risk Management Agent. Identify 4 concise realistic operational, financial, or technical risks "
        "with `probability` (Low/Medium/High), `severity` (Low/Medium/High/Critical), short `impact`, `mitigation`, "
        "`contingency`, and optional `linked_task`."
    )
    user = (
        f"EVENT: {req.get('name')} | {req.get('attendees')} attendees | Budget ₹{req.get('budget_inr')}\n"
        f"TASK TITLES: {J([t['title'] for t in tasks[:6]])}"
    )
    try:
        rk = llm(sys, user, RiskOut, timeout=90).model_dump()
        for r in rk.get("risks", []):
            r["status"] = r.get("status") or "Open"
        return {"risks": rk}
    except Exception as exc:
        return {
            "risks": _fallback_risks(req, tasks),
            "warnings": [f"Risk Agent used baseline fallback ({exc})"],
        }


# ---------------- 5. Orchestrator: consolidation ----------------
def finalize(s: S):
    """Deterministic consolidation cross-checking all agent outputs."""
    budget = s["budget"]
    total = float(s["req"].get("budget_inr", 0))
    estimated = float(budget.get("estimated_total", 0))
    contingency = float(budget.get("contingency", 0))
    risks = s["risks"].get("risks", [])
    conflicts = s["schedule"].get("conflicts", [])
    summary = (
        f"{s['req'].get('name', 'The event')} is planned as a "
        f"{s['req'].get('duration_days', 1)}-day event in {s['req'].get('location', 'the selected venue')} "
        f"for {s['req'].get('attendees', 0)} attendees. Total budget is ₹{int(total):,}, "
        f"with estimated expenditure of ₹{int(estimated):,} and ₹{int(contingency):,} reserved as contingency "
        f"across {len(s['plan'].get('tasks', []))} tasks, {len(s['schedule'].get('days', []))} day(s), and {len(risks)} risks."
    )
    recommendations = [
        "Confirm venue, catering, and technical vendors before publishing the final schedule.",
        "Review actual expenses weekly against category allocations to protect contingency.",
    ]
    if conflicts:
        recommendations.insert(0, "Resolve detected schedule overlaps before finalizing session rooms.")
    return {
        "final": {
            "summary": summary,
            "conflicts_found": conflicts,
            "recommendations": recommendations[:4],
        }
    }


# Build LangGraph with parallel execution of budgeting & scheduling
g = StateGraph(S)
NODES = {
    "understand": understand,
    "planning": planning,
    "budgeting": budgeting,
    "scheduling": scheduling,
    "risk_check": risk_check,
    "finalize": finalize,
}
for k, f in NODES.items():
    g.add_node(k, f)

g.set_entry_point("understand")
g.add_conditional_edges("understand", lambda s: END if s.get("needs_clarification") else "planning")
g.add_edge("planning", "budgeting")
g.add_edge("planning", "scheduling")
g.add_edge(["budgeting", "scheduling"], "risk_check")
g.add_edge("risk_check", "finalize")
g.add_edge("finalize", END)
GRAPH = g.compile()


def run_stream(state: S):
    """Yield real execution events as LangGraph runs parallel and sequential nodes."""
    yield {"type": "agent", "node": "understand", "status": "running"}
    acc = dict(state)
    acc["warnings"] = []
    for upd in GRAPH.stream(state, stream_mode="updates"):
        for node, out in upd.items():
            if "warnings" in out:
                acc["warnings"] = acc.get("warnings", []) + (out.get("warnings") or [])
                out_clean = {k: v for k, v in out.items() if k != "warnings"}
                acc.update(out_clean)
            else:
                acc.update(out)
            yield {"type": "agent", "node": node, "status": "done"}
            if node == "understand" and not acc.get("needs_clarification"):
                yield {"type": "agent", "node": "planning", "status": "running"}
            elif node == "planning":
                yield {"type": "agent", "node": "budgeting", "status": "running"}
                yield {"type": "agent", "node": "scheduling", "status": "running"}
            elif node in ("budgeting", "scheduling") and "budget" in acc and "schedule" in acc:
                yield {"type": "agent", "node": "risk_check", "status": "running"}
            elif node == "risk_check":
                yield {"type": "agent", "node": "finalize", "status": "running"}
    yield {"type": "result", "state": acc}


def derive_team_responsibilities(req: dict, tasks: list) -> list[dict]:
    depts = req.get("departments") or sorted({t.get("department", "Logistics") for t in tasks})
    out = []
    for d in depts:
        dept_tasks = [t for t in tasks if (t.get("department") or "Logistics").lower() == d.lower()]
        out.append(
            {
                "department": d,
                "lead": f"{d} Lead",
                "task_count": len(dept_tasks),
                "high_priority": sum(1 for t in dept_tasks if t.get("priority") == "High"),
                "responsibilities": [t["title"] for t in dept_tasks[:4]],
            }
        )
    return out


def assemble(acc: dict) -> dict:
    p, f = acc["plan"], acc["final"]
    req = acc["req"]
    budget = recalculate_budget(copy.deepcopy(acc["budget"]), float(req.get("budget_inr", 0)))
    schedule = detect_schedule_conflicts(copy.deepcopy(acc["schedule"]))
    revenue = (
        float(req.get("sponsorship_amount") or 0)
        + float(req.get("ticket_revenue") or 0)
        + float(req.get("registration_revenue") or 0)
        + float(req.get("other_revenue") or 0)
    )
    budget["revenue"] = round(revenue, 2)
    return {
        "overview": p["overview"],
        "planning_strategy": p.get("planning_strategy") or "Phased milestone execution with parallel workstreams across logistics, technical setup, and attendee operations.",
        "tasks": p["tasks"],
        "resources": p["resources"],
        "recommendations": list(dict.fromkeys((p.get("recommendations") or []) + (f.get("recommendations") or []))),
        "success_metrics": p.get("success_metrics") or [
            "90%+ attendee check-in and session satisfaction",
            "Budget variance within ±5% of allocation",
            "Zero unresolved critical operational incidents",
        ],
        "budget": budget,
        "schedule": schedule,
        "risks": acc["risks"],
        "team_responsibilities": derive_team_responsibilities(req, p["tasks"]),
        "summary": f["summary"],
        "conflicts_found": f["conflicts_found"],
        "agent_warnings": acc.get("warnings", []),
        "assumed_fields": req.get("assumed_fields", []),
    }


def diff_plans(old: dict, new: dict) -> dict:
    ot, nt = {t["title"] for t in old["tasks"]}, {t["title"] for t in new["tasks"]}
    est = lambda p: sum(c["estimated"] for c in p["budget"]["categories"])
    rk = lambda p: {r["title"] for r in p["risks"]["risks"]}
    cnt = lambda p: sum(len(d["sessions"]) for d in p["schedule"]["days"])
    return {
        "tasks_added": sorted(nt - ot),
        "tasks_removed": sorted(ot - nt),
        "estimated_total": [est(old), est(new)],
        "risks_added": sorted(rk(new) - rk(old)),
        "sessions": [cnt(old), cnt(new)],
        "days": [len(old["schedule"]["days"]), len(new["schedule"]["days"])],
    }


def explain(old_req, new_req, d, change) -> dict:
    sys = "Explain to the organiser, in plain language, the impact of a requirement change on the event plan."
    return llm(sys, f"CHANGE: {change}\nOLD: {J(old_req)}\nNEW: {J(new_req)}\nDIFF: {J(d)}", Explain, timeout=90).model_dump()


def what_if(ev_req, plan, question) -> dict:
    sys = (
        "You are the Orchestrator running a what-if analysis on an existing event plan. Assess the scenario "
        "and recommend concrete adjustments. " + CUR
    )
    ctx = {
        "requirements": ev_req,
        "budget": plan["budget"],
        "risks": [r["title"] for r in plan["risks"]["risks"]],
        "task_count": len(plan["tasks"]),
        "days": len(plan["schedule"]["days"]),
    }
    return llm(sys, f"PLAN:\n{J(ctx)}\n\nQUESTION: {question}", WhatIf, timeout=90).model_dump()


def simulate_whatif(ev_req: dict, plan: dict, scenario_type: str, parameter: float | None = None, question: str = "") -> dict:
    """Deterministic + AI-assisted What-If Simulator returning Original | Modified | Difference."""
    orig_req = copy.deepcopy(ev_req)
    orig_plan = copy.deepcopy(plan)
    mod_req = copy.deepcopy(ev_req)
    mod_plan = copy.deepcopy(plan)

    orig_budget = recalculate_budget(copy.deepcopy(orig_plan["budget"]), float(orig_req.get("budget_inr", 0)))
    orig_est = orig_budget["estimated_total"]
    orig_total_budget = float(orig_req.get("budget_inr", 0))
    orig_attendees = int(orig_req.get("attendees", 100))
    orig_tasks = orig_plan.get("tasks", [])
    orig_days = orig_plan.get("schedule", {}).get("days", [])
    orig_risks = orig_plan.get("risks", {}).get("risks", [])

    tasks_added: list[dict] = []
    risks_added: list[dict] = []
    schedule_changes: list[str] = []
    recommendations: list[str] = []
    title = ""
    mode = "deterministic"

    if scenario_type == "add_attendees":
        extra = int(parameter if parameter is not None else 100)
        new_att = orig_attendees + extra
        ratio = new_att / max(orig_attendees, 1)
        title = f"What if {extra} additional attendees register? ({orig_attendees} → {new_att})"
        mod_req["attendees"] = new_att

        scale_cats = {"catering", "food", "accommodation", "registration", "logistics", "security", "medical", "staff", "technology"}
        for c in mod_plan["budget"]["categories"]:
            cname = c["name"].lower()
            if any(k in cname for k in scale_cats):
                factor = 1.0 + (ratio - 1.0) * 0.85
                c["estimated"] = round(c["estimated"] * factor, -2)
                c["notes"] = f"{c.get('notes', '')} [Scaled for {new_att} attendees]".strip()

        mod_plan["budget"] = recalculate_budget(mod_plan["budget"], orig_total_budget)

        next_id = len(mod_plan["tasks"]) + 1
        extra_tasks = [
            {
                "id": f"t{next_id}",
                "title": f"Expand seating & check-in capacity for +{extra} attendees",
                "description": f"Add extra chairs, badges, and registration desks for {new_att} total participants.",
                "priority": "High",
                "deadline_days_before": 7,
                "depends_on": [],
                "milestone": True,
                "department": "Registration",
                "estimated_cost": round(extra * 150, 2),
                "owner": "Registration Lead",
                "status": "Not Started",
            },
            {
                "id": f"t{next_id + 1}",
                "title": f"Upgrade catering & Wi-Fi bandwidth for {new_att} guests",
                "description": "Increase meal plates, water stations, and concurrent Wi-Fi access points.",
                "priority": "High",
                "deadline_days_before": 5,
                "depends_on": [],
                "milestone": False,
                "department": "Hospitality",
                "estimated_cost": round(extra * 350, 2),
                "owner": "Hospitality Lead",
                "status": "Not Started",
            },
        ]
        mod_plan["tasks"].extend(extra_tasks)
        tasks_added.extend(extra_tasks)

        venue_cap = int(orig_req.get("venue_capacity") or orig_req.get("max_capacity") or orig_attendees)
        if new_att > venue_cap:
            schedule_changes.append(f"Venue capacity ({venue_cap}) exceeded by {new_att - venue_cap} attendees — split workshops into parallel tracks or overflow hall.")
        schedule_changes.append("Extend Registration & Check-in window by 30 minutes and stagger lunch into 2 batches.")
        if mod_plan["schedule"]["days"]:
            s0 = mod_plan["schedule"]["days"][0]["sessions"]
            if s0:
                s0[0]["title"] = f"{s0[0]['title']} (Dual-lane check-in for {new_att})"

        new_risks = [
            {
                "title": "Venue Capacity & Crowd Bottleneck",
                "probability": "High" if new_att > venue_cap else "Medium",
                "severity": "High",
                "impact": f"Total {new_att} attendees may strain seating, dining, and entry queues.",
                "mitigation": "Deploy dual registration lanes, staggered lunch batches, and overflow seating.",
                "contingency": "Live-stream keynote to breakout hall.",
                "linked_task": extra_tasks[0]["title"],
                "status": "Open",
            }
        ]
        mod_plan["risks"]["risks"].extend(new_risks)
        risks_added.extend(new_risks)

        budget_delta = round(mod_plan["budget"]["estimated_total"] - orig_est, 2)
        recommendations = [
            f"Increase registration/sponsorship revenue or allocate ₹{int(max(0, mod_plan['budget']['estimated_total'] - orig_total_budget)):,} additional funds to cover the ₹{int(budget_delta):,} cost increase.",
            "Split catering into two staggered 45-minute batches to avoid queue congestion.",
            f"Add {max(4, extra // 20)} extra volunteers for check-in and floor management.",
        ]

    elif scenario_type == "budget_reduction":
        pct = float(parameter if parameter is not None else 20.0)
        pct = max(5.0, min(pct, 60.0))
        factor = 1.0 - (pct / 100.0)
        new_total = round(orig_total_budget * factor, -2)
        title = f"What if the budget decreases by {int(pct)}%? (₹{int(orig_total_budget):,} → ₹{int(new_total):,})"
        mod_req["budget_inr"] = new_total

        essential = {"venue", "security", "medical", "registration"}
        for c in mod_plan["budget"]["categories"]:
            cname = c["name"].lower()
            cat_factor = factor * 1.08 if any(k in cname for k in essential) else factor * 0.88
            cat_factor = min(0.95, max(0.45, cat_factor))
            c["allocated"] = round(c["allocated"] * cat_factor, -2)
            c["estimated"] = round(c["estimated"] * cat_factor, -2)
            c["notes"] = f"{c.get('notes', '')} [Trimmed for -{int(pct)}% budget scenario]".strip()
        mod_plan["budget"]["contingency"] = round(mod_plan["budget"].get("contingency", 0) * factor, -2)
        mod_plan["budget"] = recalculate_budget(mod_plan["budget"], new_total)

        next_id = len(mod_plan["tasks"]) + 1
        extra_tasks = [
            {
                "id": f"t{next_id}",
                "title": f"Renegotiate vendor & catering quotes to save {int(pct)}%",
                "description": "Switch to institutional/academic venue pricing, boxed meals, and digital collateral.",
                "priority": "High",
                "deadline_days_before": 21,
                "depends_on": [],
                "milestone": True,
                "department": "Finance",
                "estimated_cost": 0.0,
                "owner": "Finance Lead",
                "status": "Not Started",
            },
            {
                "id": f"t{next_id + 1}",
                "title": "Eliminate non-essential decor & printed kits",
                "description": "Replace printed brochures/banners with QR digital guides and sponsor-branded backdrops.",
                "priority": "Medium",
                "deadline_days_before": 14,
                "depends_on": [],
                "milestone": False,
                "department": "Marketing",
                "estimated_cost": 0.0,
                "owner": "Marketing Lead",
                "status": "Not Started",
            },
        ]
        mod_plan["tasks"].extend(extra_tasks)
        tasks_added.extend(extra_tasks)

        schedule_changes.append("Consolidate parallel tracks into shared hall to cut AV/tech rental costs.")
        new_risks = [
            {
                "title": "Reduced Scope & Attendee Experience Quality",
                "probability": "Medium",
                "severity": "High",
                "impact": f"A {int(pct)}% budget cut compresses catering, decor, and speaker honorarium buffers.",
                "mitigation": "Prioritize core program quality, seek in-kind community sponsors, and go paperless.",
                "contingency": "Use contingency reserve only for essential safety/AV needs.",
                "linked_task": extra_tasks[0]["title"],
                "status": "Open",
            }
        ]
        mod_plan["risks"]["risks"].extend(new_risks)
        risks_added.extend(new_risks)

        recommendations = [
            "Shift decoration, merchandise, and printing to digital alternatives (saves 8–12% immediately).",
            "Invite local industry alumni or remote keynote speakers to reduce travel & accommodation spend.",
            "Approach 2–3 ecosystem sponsors to bridge half of the ₹" + f"{int(orig_total_budget - new_total):,} shortfall.",
        ]

    elif scenario_type == "catering_increase":
        pct = float(parameter if parameter is not None else 15.0)
        title = f"What if catering prices increase by {int(pct)}%?"
        factor = 1.0 + (pct / 100.0)
        for c in mod_plan["budget"]["categories"]:
            if any(k in c["name"].lower() for k in ("catering", "food", "hospitality")):
                c["estimated"] = round(c["estimated"] * factor, -2)
                c["notes"] = f"{c.get('notes', '')} [+{int(pct)}% catering inflation]".strip()
        mod_plan["budget"] = recalculate_budget(mod_plan["budget"], orig_total_budget)
        schedule_changes.append("No session time changes; optimise meal service windows to reduce food waste.")
        recommendations = [
            "Rebalance menu (buffet -> curated combo boxes) to absorb the price surge.",
            "Draw surplus from Miscellaneous or Contingency rather than cutting technical resources.",
        ]

    elif scenario_type == "extend_day":
        extra_days = int(parameter if parameter is not None else 1)
        new_days_n = len(orig_days) + extra_days
        title = f"What if the event extends by {extra_days} day? ({len(orig_days)} → {new_days_n} days)"
        mod_req["duration_days"] = new_days_n
        day_ratio = new_days_n / max(len(orig_days), 1)
        for c in mod_plan["budget"]["categories"]:
            if any(k in c["name"].lower() for k in ("venue", "catering", "food", "accommodation", "security", "staff", "technology")):
                c["estimated"] = round(c["estimated"] * (1 + (day_ratio - 1) * 0.65), -2)
        mod_plan["budget"] = recalculate_budget(mod_plan["budget"], orig_total_budget)
        for i in range(extra_days):
            dnum = len(orig_days) + i + 1
            mod_plan["schedule"]["days"].append({
                "day": dnum,
                "sessions": [
                    {"start": "09:30", "end": "12:30", "title": f"Day {dnum} Extended Workshops & Finals", "kind": "Workshop", "speaker": None, "location": "Main Hall", "coordinator": "Program Lead", "resources": ["Projectors", "Wi-Fi"]},
                    {"start": "12:30", "end": "13:30", "title": "Lunch & Networking", "kind": "Meal", "speaker": None, "location": "Dining Hall", "coordinator": "Hospitality Lead", "resources": ["Seating"]},
                    {"start": "14:00", "end": "16:30", "title": "Jury Evaluation & Closing Ceremony", "kind": "Award ceremony", "speaker": "Chief Guest", "location": "Main Auditorium", "coordinator": "Operations Lead", "resources": ["Stage", "Sound systems"]},
                ],
            })
        schedule_changes.append(f"Added Day {new_days_n} with extended workshops, jury evaluation, and closing ceremony.")
        recommendations = [
            "Confirm venue availability and overnight security for the additional day immediately.",
            "Update accommodation check-out dates for outstation speakers and participants.",
        ]

    elif scenario_type == "volunteer_shortage":
        pct = float(parameter if parameter is not None else 20.0)
        title = f"What if {int(pct)}% of volunteers become unavailable?"
        vol_before = int(orig_req.get("volunteers") or 20)
        vol_after = max(2, int(round(vol_before * (1 - pct / 100.0))))
        mod_req["volunteers"] = vol_after
        next_id = len(mod_plan["tasks"]) + 1
        t = {
            "id": f"t{next_id}",
            "title": f"Reassign shift roster for {vol_after} active volunteers (down from {vol_before})",
            "description": "Use self-service QR check-in kiosks and consolidate helpdesks to cover the shortfall.",
            "priority": "High",
            "deadline_days_before": 3,
            "depends_on": [],
            "milestone": False,
            "department": "Registration",
            "estimated_cost": 0.0,
            "owner": "Registration Lead",
            "status": "Not Started",
        }
        mod_plan["tasks"].append(t)
        tasks_added.append(t)
        schedule_changes.append("Enable QR self-check-in and merge parallel helpdesks into one central desk.")
        new_r = {
            "title": "On-ground Volunteer Coverage Gap",
            "probability": "High",
            "severity": "Medium",
            "impact": f"Volunteer count drops from {vol_before} to {vol_after}, slowing check-in and wayfinding.",
            "mitigation": "Automate QR check-in and recruit 5 standby student leads.",
            "contingency": "Cross-deploy marketing/sponsorship staff during peak arrival hours.",
            "linked_task": t["title"],
            "status": "Open",
        }
        mod_plan["risks"]["risks"].append(new_r)
        risks_added.append(new_r)
        recommendations = [
            "Replace manual desk check-in with QR code self-check-in.",
            "Create two rotating 4-hour shifts so remaining volunteers do not burn out.",
        ]

    else:
        mode = "ai_assisted"
        q_text = question.strip() or (
            "What if the main keynote speaker cancels 48 hours before the event?"
            if scenario_type == "speaker_cancel"
            else "What if the primary venue becomes unavailable?"
            if scenario_type == "venue_unavailable"
            else "Custom scenario impact analysis"
        )
        title = q_text
        ai_res = what_if(orig_req, orig_plan, q_text)
        schedule_changes.append(ai_res["schedule_impact"])
        recommendations = ai_res["recommendations"]
        new_r = {
            "title": f"Scenario Risk: {q_text[:55]}",
            "probability": "Medium",
            "severity": "High",
            "impact": ai_res["risk_impact"],
            "mitigation": ai_res["recommendations"][0] if ai_res["recommendations"] else ai_res["assessment"],
            "contingency": ai_res["budget_impact"],
            "linked_task": None,
            "status": "Open",
        }
        mod_plan["risks"]["risks"].append(new_r)
        risks_added.append(new_r)

    mod_est = mod_plan["budget"]["estimated_total"]
    mod_total_budget = float(mod_req.get("budget_inr", orig_total_budget))

    cat_map_orig = {c["name"]: c for c in orig_budget["categories"]}
    category_diffs = []
    for c in mod_plan["budget"]["categories"]:
        oc = cat_map_orig.get(c["name"], {"allocated": 0, "estimated": 0})
        category_diffs.append({
            "category": c["name"],
            "original_estimated": oc["estimated"],
            "modified_estimated": c["estimated"],
            "delta": round(c["estimated"] - oc["estimated"], 2),
        })

    return {
        "title": title,
        "scenario_type": scenario_type,
        "mode": mode,
        "original": {
            "attendees": orig_attendees,
            "duration_days": len(orig_days),
            "total_budget": orig_total_budget,
            "estimated_spend": orig_est,
            "remaining_budget": round(orig_total_budget - orig_est, 2),
            "task_count": len(orig_tasks),
            "risk_count": len(orig_risks),
            "sessions_count": sum(len(d.get("sessions", [])) for d in orig_days),
        },
        "modified": {
            "attendees": int(mod_req.get("attendees", orig_attendees)),
            "duration_days": len(mod_plan["schedule"]["days"]),
            "total_budget": mod_total_budget,
            "estimated_spend": mod_est,
            "remaining_budget": round(mod_total_budget - mod_est, 2),
            "task_count": len(mod_plan["tasks"]),
            "risk_count": len(mod_plan["risks"]["risks"]),
            "sessions_count": sum(len(d.get("sessions", [])) for d in mod_plan["schedule"]["days"]),
        },
        "difference": {
            "attendees_delta": int(mod_req.get("attendees", orig_attendees)) - orig_attendees,
            "duration_delta": len(mod_plan["schedule"]["days"]) - len(orig_days),
            "total_budget_delta": round(mod_total_budget - orig_total_budget, 2),
            "estimated_spend_delta": round(mod_est - orig_est, 2),
            "tasks_added_count": len(tasks_added),
            "risks_added_count": len(risks_added),
            "category_diffs": category_diffs,
            "tasks_added": tasks_added,
            "risks_added": risks_added,
            "schedule_impacts": schedule_changes,
        },
        "recommendations": recommendations,
        "modified_requirements": mod_req,
        "modified_plan": mod_plan,
    }
