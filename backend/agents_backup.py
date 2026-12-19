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
from typing import Annotated, Any, TypedDict
import operator
from langgraph.graph import StateGraph, END
import requests
from openai import OpenAI
import config
from schemas import (
    Requirements,
    PlanOut,
    BudgetOut,
    ScheduleOut,
    RiskOut,
    Consolidated,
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
    """Call Ollama or optional OpenAI and validate structured JSON."""
    if config.LLM_PROVIDER == "ollama":
        url = f"{config.OLLAMA_BASE_URL}/api/chat"

        payload = {
            "model": config.OLLAMA_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        system
                        + "\nReturn only valid JSON matching the supplied schema. "
                        + "Be concise and avoid unnecessary explanations."
                    ),
                },
                {"role": "user", "content": user},
            ],
            "stream": False,
            "format": schema.model_json_schema(),
            "options": {
                "temperature": 0.1,
                "num_predict": 1200,
                "num_ctx": 4096,
            },
        }

        try:
            response = requests.post(url, json=payload, timeout=timeout)
            response.raise_for_status()
            content = response.json().get("message", {}).get("content", "")
            data = _extract_json(content)
            return schema.model_validate(data)

        except requests.RequestException as exc:
            raise RuntimeError(
                f"Could not reach Ollama at {config.OLLAMA_BASE_URL}. "
                f"Check that Ollama is running. Details: {exc}"
            ) from exc
        except (json.JSONDecodeError, ValueError, TypeError) as exc:
            raise RuntimeError(
                f"Ollama returned invalid {schema.__name__} output: {exc}"
            ) from exc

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

    """Call local Ollama (qwen2.5:3b) or optional OpenAI API and validate JSON against Pydantic schema."""
    if config.LLM_PROVIDER == "ollama":
        url = f"{config.OLLAMA_BASE_URL}/api/chat"
        payload = {
            "model": config.OLLAMA_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": system
                    + "\nReturn ONLY valid JSON matching the requested schema. Do not wrap in markdown.",
                },
                {"role": "user", "content": user},
            ],
            "stream": False,
            "format": schema.model_json_schema(),
            "options": {"temperature": 0.15, "num_ctx": 4096},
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
                    f"Could not reach Ollama at {config.OLLAMA_BASE_URL}. Make sure Ollama is running "
                    f"and model '{config.OLLAMA_MODEL}' is pulled. Details: {exc}"
                ) from exc
            except (json.JSONDecodeError, ValueError, TypeError) as exc:
                last_err = exc
                if attempt == 0:
                    payload["options"]["temperature"] = 0.05
                    continue
        raise RuntimeError(f"Ollama returned output that did not match {schema.__name__}: {last_err}")

    if config.LLM_PROVIDER == "openai":
        if not config.OPENAI_API_KEY:
            raise RuntimeError("OPENAI_API_KEY is not configured on the server.")
        client = OpenAI(api_key=config.OPENAI_API_KEY)
        r = client.beta.chat.completions.parse(
            model=config.OPENAI_MODEL,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            response_format=schema,
        )
        m = r.choices[0].message
        if m.refusal:
            raise RuntimeError(m.refusal)
        return m.parsed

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
    """Deterministic realistic budget split across the 15 categories."""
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
        "location are not explicitly stated, infer sensible defaults (e.g., 1 day, 150 attendees, ₹250000, "
        "Campus/City Venue) and leave `missing` and `questions` as EMPTY lists unless the prompt has no "
        "usable event topic at all. " + CUR
    )
    if s.get("prior"):
        user = (
            f"CURRENT REQUIREMENTS:\n{J(s['prior']['requirements'])}\n\nCHANGE REQUEST:\n{s['prompt']}\n"
            "Return the full updated requirements; missing and questions MUST be empty lists."
        )
    else:
        user = s["prompt"]

    req = llm(sys, user, Requirements).model_dump()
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
def planning(s: S):
    req = s["req"]
    sys = (
        "You are the Event Planning Agent. Produce: `overview`, `planning_strategy` (2-3 sentences), "
        "12-18 concrete `tasks` with priorities (High/Medium/Low), `deadline_days_before` (0-60), "
        "`depends_on` (list of prerequisite task titles), `milestone` (flag 4-6 key tasks), "
        "`department` (one of Logistics, Finance, Marketing, Technical, Hospitality, Security, Registration, Sponsorship), "
        "`estimated_cost` (INR), `resources` list, `recommendations` (3-5 items), and `success_metrics` (3-5 KPIs). "
        + CUR
    )
    compact_req = {
        k: req.get(k)
        for k in [
            "name", "event_type", "location", "date", "duration_days", "budget_inr", "attendees",
            "objectives", "theme", "activities", "resources", "departments",
            "accommodation_required", "food_required", "accessibility", "security_reqs", "medical_reqs",
        ]
        if req.get(k) not in (None, "", [], False)
    }
    user = f"REQUIREMENTS:\n{J(compact_req)}"
    old = {}
    if s.get("prior"):
        old = {t["title"]: t["status"] for t in s["prior"]["plan"].get("tasks", [])}
        user += f"\n\nExisting task titles (reuse exact titles when still valid): {J(list(old))}"

    p = llm(sys, user, PlanOut, timeout=130).model_dump()
    for i, t in enumerate(p["tasks"], 1):
        t["id"] = f"t{i}"
        t["status"] = normalize_status(old.get(t["title"], "Not Started"))
        t["owner"] = t.get("owner") or f"{t.get('department', 'Operations')} Lead"
        t["department"] = t.get("department") or "Logistics"
        t["estimated_cost"] = round(float(t.get("estimated_cost") or 0), 2)
    return {"plan": p}


# ---------------- 3a. Budget Agent (runs in parallel with scheduling) ----------------
def _fallback_budget(req: dict) -> dict:
    sug = suggest_budget_allocations(
        req.get("budget_inr", 300000),
        req.get("attendees", 150),
        req.get("duration_days", 1),
        req.get("category", "Technology"),
        req.get("format", "Physical"),
        bool(req.get("accommodation_required")),
        bool(req.get("food_required", True)),
        float(req.get("contingency_pct", 10.0)),
    )
    cats = [
        {"name": k, "allocated": v, "estimated": round(v * 0.96, 2), "notes": "Baseline deterministic estimate"}
        for k, v in sug["allocations"].items()
        if v > 0
    ]
    return recalculate_budget(
        {
            "categories": cats,
            "contingency": sug["contingency"],
            "warnings": [],
            "optimizations": ["Negotiate early-bird venue and catering packages to protect contingency."],
        },
        float(req.get("budget_inr", 300000)),
    )


def budgeting(s: S):
    req = s["req"]
    total = float(req.get("budget_inr", 300000))
    user_allocs = req.get("budget_allocations") or {}
    contingency_pct = float(req.get("contingency_pct", 10.0))

    sys = (
        "You are the Budget Agent. Split the total budget into realistic categories (Venue, Catering, "
        "Accommodation, Transportation, Speakers, Technology, Marketing, Security, Medical, Prizes, Logistics, Staff) "
        f"with `allocated` and `estimated` INR amounts. Reserve ~{contingency_pct}% as `contingency`. "
        "Allocated plus contingency should match the total budget. Provide `warnings` and `optimizations`. "
        + CUR
    )
    user = (
        f"EVENT: {req.get('name')} | {req.get('event_type')} | {req.get('location')} | "
        f"{req.get('attendees')} attendees | {req.get('duration_days')} days | Total budget: ₹{total}\n"
        f"USER ALLOCATIONS (respect if non-empty): {J(user_allocs)}\n"
        f"RESOURCES: {J(s['plan'].get('resources', [])[:12])}"
    )
    try:
        b = llm(sys, user, BudgetOut, timeout=110).model_dump()
        b = recalculate_budget(b, total)
        return {"budget": b}
    except Exception as exc:
        fb = _fallback_budget(req)
        return {
            "budget": fb,
            "warnings": [f"Budget Agent used deterministic fallback ({exc})"],
        }


# ---------------- 3b. Scheduling Agent (runs in parallel with budgeting) ----------------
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
        f"You are the Scheduling Agent. Build a 24h HH:MM session-by-session timeline for all {days_n} event day(s), "
        "covering registration, keynotes, workshops/competitions, meals, breaks, and closing. "
        "Include `location`, `coordinator`, and `resources` on each session. List any clashes in `conflicts`. "
        f"The `days` list MUST have exact length {days_n}."
    )
    user = (
        f"EVENT: {req.get('name')} | {req.get('start_time', '09:00')}-{req.get('end_time', '18:00')} | "
        f"Days: {days_n} | Venue: {req.get('venue_name') or req.get('location')}\n"
        f"REQUESTED ACTIVITIES: {J(req.get('activities', []))}\n"
        f"MILESTONES: {J([t['title'] for t in s['plan']['tasks'] if t.get('milestone')])}"
    )
    try:
        sc = llm(sys, user, ScheduleOut, timeout=110).model_dump()
        if not sc.get("days"):
            raise ValueError("Empty schedule days")
        sc = detect_schedule_conflicts(sc)
        return {"schedule": sc}
    except Exception as exc:
        fb = _fallback_schedule(req)
        return {
            "schedule": fb,
            "warnings": [f"Scheduling Agent used deterministic fallback ({exc})"],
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
        "You are the Risk Management Agent. Identify 5-8 realistic operational, financial, technical, safety, "
        "and schedule risks. For each, specify `probability` (Low/Medium/High), `severity` (Low/Medium/High/Critical), "
        "`impact`, `mitigation`, `contingency`, and `linked_task` (matching an existing task title if applicable). "
        "Also list any `missing_resources`."
    )
    user = (
        f"REQUIREMENTS: {req.get('name')} | {req.get('attendees')} attendees | {req.get('location')} | "
        f"Budget ₹{req.get('budget_inr')}\n"
        f"BUDGET WARNINGS: {J(s['budget'].get('warnings', []))}\n"
        f"SCHEDULE CONFLICTS: {J(s['schedule'].get('conflicts', []))}\n"
        f"TASK TITLES: {J([t['title'] for t in tasks[:12]])}\n"
        f"RESOURCES: {J(s['plan'].get('resources', []))}"
    )
    try:
        rk = llm(sys, user, RiskOut, timeout=110).model_dump()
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
    b = s["budget"]
    total = float(s["req"].get("budget_inr", 0))
    facts = {
        "total_budget": total,
        "allocated_plus_contingency": round(sum(c["allocated"] for c in b["categories"]) + b["contingency"], 2),
        "estimated_total": round(sum(c["estimated"] for c in b["categories"]), 2),
        "schedule_days": len(s["schedule"]["days"]),
        "duration_days": s["req"]["duration_days"],
        "schedule_conflicts": s["schedule"]["conflicts"],
        "risk_count": len(s["risks"]["risks"]),
    }
    sys = (
        "You are the Orchestrator. Cross-check all agent outputs against these computed facts. Report genuine "
        "inconsistencies in `conflicts_found` (empty list if none), write a crisp 3-sentence executive `summary`, "
        "and provide 3-4 cross-cutting `recommendations`."
    )
    try:
        out = llm(
            sys,
            f"FACTS:\n{J(facts)}\nEVENT: {s['req']['name']}\nOVERVIEW: {s['plan']['overview']}",
            Consolidated,
            timeout=90,
        ).model_dump()
        return {"final": out}
    except Exception as exc:
        summary = (
            f"{s['req']['name']} is planned as a {s['req']['duration_days']}-day event in {s['req']['location']} "
            f"for {s['req']['attendees']} attendees with a total budget of ₹{int(total):,}. "
            f"Estimated expenditure is ₹{int(facts['estimated_total']):,} across {len(b['categories'])} categories "
            f"with ₹{int(b['contingency']):,} reserved in contingency and {len(s['plan']['tasks'])} execution tasks."
        )
        return {
            "final": {
                "summary": summary,
                "conflicts_found": facts["schedule_conflicts"],
                "recommendations": [
                    "Confirm venue & critical vendors 30 days ahead to lock pricing.",
                    "Track actual expenses weekly against category allocations.",
                ],
            },
            "warnings": [f"Consolidation Agent used deterministic summary ({exc})"],
        }


# Build LangGraph with true parallel execution of budgeting & scheduling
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
    return llm(sys, f"CHANGE: {change}\nOLD: {J(old_req)}\nNEW: {J(new_req)}\nDIFF: {J(d)}", Explain).model_dump()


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
    return llm(sys, f"PLAN:\n{J(ctx)}\n\nQUESTION: {question}", WhatIf).model_dump()


def simulate_whatif(ev_req: dict, plan: dict, scenario_type: str, parameter: float | None = None, question: str = "") -> dict:
    """
    Deterministic + AI-enriched What-If Simulator.
    Returns Original Plan | Modified Plan | Difference without mutating original data.
    """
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
        # AI-assisted scenario (speaker_cancel, venue_unavailable, custom)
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
