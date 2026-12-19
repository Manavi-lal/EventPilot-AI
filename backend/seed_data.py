"""Seed data for the National AI and Technology Hackathon demonstration event."""
from agents import recalculate_budget, detect_schedule_conflicts, derive_team_responsibilities


def build_hackathon_seed():
    requirements = {
        "name": "National AI and Technology Hackathon",
        "category": "Technology",
        "event_type": "Technology (Physical, National)",
        "format": "Physical",
        "scale": "National",
        "description": (
            "A premier 2-day national-level hackathon in Bhubaneswar uniting 300 student and professional "
            "builders across AI/ML, Web Development, and Cybersecurity tracks, featuring keynotes, hands-on "
            "workshops, 1-on-1 mentorship, jury evaluation, and an award ceremony."
        ),
        "objectives": "Foster applied AI innovation, connect 300 builders with industry mentors, and showcase production prototypes.",
        "theme": "Intelligent Systems for Real-World Impact",
        "organisation": "Odisha Tech Innovation Council",
        "start_date": "2026-03-14",
        "end_date": "2026-03-15",
        "start_time": "08:30",
        "end_time": "20:00",
        "country": "India",
        "state": "Odisha",
        "city": "Bhubaneswar",
        "venue_name": "Kalinga Innovation & Convention Centre",
        "venue_capacity": 400,
        "venue_setting": "Indoor",
        "location": "Kalinga Innovation & Convention Centre, Bhubaneswar, Odisha, India",
        "date": "2026-03-14",
        "duration_days": 2,
        "attendees": 300,
        "min_attendees": 220,
        "max_capacity": 350,
        "vip_guests": 8,
        "speakers": 6,
        "volunteers": 30,
        "organisers": 12,
        "staff_members": 15,
        "audience_type": "Students & Professionals",
        "accommodation_required": True,
        "accommodation_details": "Outstation participant hostel blocks + 6 speaker hotel rooms for 2 nights.",
        "food_required": True,
        "food_details": "Breakfast, lunch, midnight hackathon snacks, and dinner across 2 days.",
        "budget_inr": 500000.0,
        "currency": "INR",
        "sponsorship_amount": 300000.0,
        "ticket_revenue": 0.0,
        "registration_revenue": 150000.0,
        "other_revenue": 50000.0,
        "contingency_pct": 10.0,
        "activities": [
            {"name": "AI & ML Innovation Track", "kind": "Competition", "duration_minutes": 1440, "preferred_time": "11:00", "participant_count": 140, "resources": ["Wi-Fi", "Power backup", "Laptops"]},
            {"name": "Full-Stack Web Development Track", "kind": "Competition", "duration_minutes": 1440, "preferred_time": "11:00", "participant_count": 100, "resources": ["Wi-Fi", "Power backup", "Laptops"]},
            {"name": "Cybersecurity CTF Track", "kind": "Competition", "duration_minutes": 1440, "preferred_time": "11:00", "participant_count": 60, "resources": ["Wi-Fi", "Laptops"]},
            {"name": "Opening Keynote: Local AI & Agents", "kind": "Keynote", "duration_minutes": 60, "preferred_time": "09:30", "participant_count": 300, "resources": ["Stage", "Projectors", "Sound systems", "Microphones"]},
            {"name": "Applied LLM & Security Workshops", "kind": "Workshop", "duration_minutes": 90, "preferred_time": "14:00", "participant_count": 180, "resources": ["Projectors", "Wi-Fi", "Microphones"]},
            {"name": "Mentor Office Hours & Jury Evaluation", "kind": "Networking", "duration_minutes": 180, "preferred_time": "16:00", "participant_count": 300, "resources": ["Seating", "Laptops"]},
            {"name": "Grand Finale & Award Ceremony", "kind": "Award ceremony", "duration_minutes": 90, "preferred_time": "17:00", "participant_count": 300, "resources": ["Stage", "Lighting", "Sound systems", "Photography"]},
        ],
        "resources": [
            "Laptops", "Projectors", "Wi-Fi", "Sound systems", "Microphones", "Lighting",
            "Power backup", "Stage", "Seating", "Registration desks", "Security",
            "Medical support", "Volunteers", "Photography", "Certificates", "Prizes"
        ],
        "departments": [
            "Logistics", "Finance", "Marketing", "Technical",
            "Hospitality", "Security", "Registration", "Sponsorship"
        ],
        "accessibility": "Wheelchair ramps, reserved front seating, and sign-language support for keynotes.",
        "security_reqs": "24/7 campus entry badge verification and overnight hall security.",
        "medical_reqs": "On-site paramedic desk and standby ambulance for overnight hackathon hours.",
        "dietary_reqs": "Vegetarian, Jain, and allergen-labeled meal counters.",
        "sustainability": "Reusable water stations, digital QR passes, and zero single-use plastics.",
        "venue_restrictions": "No open flames; quiet hours in speaker lounge.",
        "legal_permissions": "Institution NOC, local police intimation for overnight event, and participant IP waivers.",
        "additional_instructions": "Ensure high-density enterprise Wi-Fi (500+ concurrent devices) and backup power generators.",
        "requirements": [
            "Venue", "Food & Catering", "Accommodation", "High-speed Internet",
            "Laptops", "Projectors", "Security", "Medical support", "Volunteers", "Certificates", "Prizes"
        ],
        "missing": [],
        "questions": [],
        "assumed_fields": [],
    }

    tasks = [
        {"id": "t1", "title": "Confirm Kalinga Convention Centre booking & overnight NOC", "description": "Lock main auditorium, 3 track halls, and 24-hour power access.", "priority": "High", "deadline_days_before": 45, "depends_on": [], "milestone": True, "department": "Logistics", "estimated_cost": 95000, "owner": "Ananya Mohanty", "status": "Completed"},
        {"id": "t2", "title": "Deploy redundant gigabit Wi-Fi & power backup", "description": "Test 500-device access points and 62kVA diesel UPS failover.", "priority": "High", "deadline_days_before": 10, "depends_on": ["Confirm Kalinga Convention Centre booking & overnight NOC"], "milestone": True, "department": "Technical", "estimated_cost": 40000, "owner": "Rohan Patnaik", "status": "In Progress"},
        {"id": "t3", "title": "Confirm 6 keynote speakers & 12 technical mentors", "description": "Finalize speaker topics, travel itineraries, and judging rubrics.", "priority": "High", "deadline_days_before": 30, "depends_on": [], "milestone": True, "department": "Sponsorship", "estimated_cost": 45000, "owner": "Priya Nair", "status": "Completed"},
        {"id": "t4", "title": "Launch national registration portal & team screening", "description": "Screen 300 finalists across AI/ML, Web, and Cybersecurity tracks.", "priority": "High", "deadline_days_before": 25, "depends_on": [], "milestone": True, "department": "Registration", "estimated_cost": 12000, "owner": "Vikram Das", "status": "Completed"},
        {"id": "t5", "title": "Finalize 2-day catering & midnight fuel contract", "description": "Contract breakfast, lunch, dinner, and overnight coffee/snacks for 300+ attendees.", "priority": "High", "deadline_days_before": 14, "depends_on": ["Launch national registration portal & team screening"], "milestone": False, "department": "Hospitality", "estimated_cost": 105000, "owner": "Sneha Roy", "status": "In Progress"},
        {"id": "t6", "title": "Reserve hostel & hotel accommodation blocks", "description": "Block 120 outstation beds and 6 speaker hotel suites.", "priority": "Medium", "deadline_days_before": 18, "depends_on": ["Confirm 6 keynote speakers & 12 technical mentors"], "milestone": False, "department": "Hospitality", "estimated_cost": 52000, "owner": "Sneha Roy", "status": "Completed"},
        {"id": "t7", "title": "Procure prize pool trophies, certificates & swag kits", "description": "Order winner cheques, 300 digital/print certificates, and participant badges.", "priority": "Medium", "deadline_days_before": 12, "depends_on": [], "milestone": False, "department": "Finance", "estimated_cost": 75000, "owner": "Arjun Mehta", "status": "In Progress"},
        {"id": "t8", "title": "Arrange 24/7 security & overnight paramedic station", "description": "Schedule 8 security guards across shifts and standby ambulance.", "priority": "High", "deadline_days_before": 7, "depends_on": ["Confirm Kalinga Convention Centre booking & overnight NOC"], "milestone": False, "department": "Security", "estimated_cost": 25000, "owner": "Karthik Rao", "status": "Not Started"},
        {"id": "t9", "title": "Configure AV stage, projectors & dual-mic setup", "description": "Rig main stage LED screen, 3 track projectors, and photography coverage.", "priority": "Medium", "deadline_days_before": 3, "depends_on": ["Deploy redundant gigabit Wi-Fi & power backup"], "milestone": False, "department": "Technical", "estimated_cost": 22000, "owner": "Rohan Patnaik", "status": "Not Started"},
        {"id": "t10", "title": "Train 30 volunteers & run check-in dry rehearsal", "description": "Assign floor captains, registration desks, and mentor escort rosters.", "priority": "Medium", "deadline_days_before": 2, "depends_on": ["Launch national registration portal & team screening"], "milestone": True, "department": "Registration", "estimated_cost": 8000, "owner": "Vikram Das", "status": "Not Started"},
        {"id": "t11", "title": "Prepare jury scoring portal & demo stage schedule", "description": "Finalize evaluation criteria for AI/ML, Web, and Cybersecurity finals.", "priority": "High", "deadline_days_before": 5, "depends_on": ["Confirm 6 keynote speakers & 12 technical mentors"], "milestone": False, "department": "Technical", "estimated_cost": 5000, "owner": "Rohan Patnaik", "status": "Blocked"},
        {"id": "t12", "title": "Execute campus & social media outreach campaign", "description": "Publish speaker spotlights, sponsor banners, and live stream links.", "priority": "Low", "deadline_days_before": 20, "depends_on": [], "milestone": False, "department": "Marketing", "estimated_cost": 16000, "owner": "Meera Iyer", "status": "Completed"},
    ]

    budget = recalculate_budget({
        "categories": [
            {"name": "Venue", "allocated": 95000, "estimated": 92000, "notes": "2-day convention centre + 3 breakout halls + overnight access"},
            {"name": "Catering", "allocated": 105000, "estimated": 108000, "notes": "Meals + midnight hackathon fuel for 300 participants + staff"},
            {"name": "Accommodation", "allocated": 52000, "estimated": 50000, "notes": "Outstation teams + 6 speaker rooms"},
            {"name": "Speakers", "allocated": 40000, "estimated": 38000, "notes": "Travel reimbursement and speaker hospitality"},
            {"name": "Technology", "allocated": 45000, "estimated": 44000, "notes": "Enterprise Wi-Fi, projectors, AV, backup power"},
            {"name": "Prizes", "allocated": 70000, "estimated": 70000, "notes": "Track awards across AI/ML, Web, and Cybersecurity"},
            {"name": "Security", "allocated": 18000, "estimated": 18000, "notes": "24/7 guard rotation & badge verification"},
            {"name": "Medical", "allocated": 10000, "estimated": 9500, "notes": "Paramedic booth & standby ambulance"},
            {"name": "Marketing", "allocated": 15000, "estimated": 14000, "notes": "Digital campaigns, stage backdrop, certificates"},
            {"name": "Logistics", "allocated": 10000, "estimated": 9500, "notes": "Volunteer kits, signage, registration supplies"},
        ],
        "contingency": 40000,
        "revenue": 500000.0,
        "warnings": [],
        "optimizations": [
            "Bundle AV projectors and sound equipment under a single local vendor to save ~12%.",
            "Use QR digital certificates and participant guides to eliminate printing overhead.",
        ],
    }, 500000.0)

    schedule = detect_schedule_conflicts({
        "days": [
            {
                "day": 1,
                "sessions": [
                    {"start": "08:30", "end": "09:30", "title": "Registration, Badge Kit Pickup & Breakfast", "kind": "Registration", "speaker": None, "location": "Atrium Lobby", "coordinator": "Vikram Das", "resources": ["Registration desks", "Wi-Fi"]},
                    {"start": "09:30", "end": "10:15", "title": "Inauguration & Welcome Address", "kind": "Inauguration", "speaker": "Program Chair", "location": "Main Auditorium", "coordinator": "Ananya Mohanty", "resources": ["Stage", "Sound systems", "Microphones"]},
                    {"start": "10:15", "end": "11:00", "title": "Opening Keynote: Autonomous AI & Edge Systems", "kind": "Keynote", "speaker": "Dr. S. Kulkarni", "location": "Main Auditorium", "coordinator": "Priya Nair", "resources": ["Projectors", "Sound systems"]},
                    {"start": "11:00", "end": "13:00", "title": "Hackathon Kickoff: AI/ML, Web & Cybersecurity Tracks", "kind": "Competition", "speaker": None, "location": "Track Halls A/B/C", "coordinator": "Rohan Patnaik", "resources": ["Wi-Fi", "Power backup", "Laptops"]},
                    {"start": "13:00", "end": "14:00", "title": "Networking Lunch", "kind": "Meal", "speaker": None, "location": "Dining Pavilion", "coordinator": "Sneha Roy", "resources": ["Seating"]},
                    {"start": "14:00", "end": "15:30", "title": "Technical Workshops: Agentic AI & Secure APIs", "kind": "Workshop", "speaker": "Industry Mentors", "location": "Seminar Hall B", "coordinator": "Rohan Patnaik", "resources": ["Projectors", "Microphones"]},
                    {"start": "16:00", "end": "19:00", "title": "Mentor Round 1 & Architecture Reviews", "kind": "Networking", "speaker": None, "location": "Track Halls A/B/C", "coordinator": "Priya Nair", "resources": ["Wi-Fi", "Seating"]},
                    {"start": "20:00", "end": "21:00", "title": "Dinner & Overnight Sprint Briefing", "kind": "Meal", "speaker": None, "location": "Dining Pavilion", "coordinator": "Sneha Roy", "resources": ["Security", "Medical support"]},
                ],
            },
            {
                "day": 2,
                "sessions": [
                    {"start": "08:00", "end": "09:00", "title": "Morning Breakfast & Prototype Check-In", "kind": "Meal", "speaker": None, "location": "Dining Pavilion", "coordinator": "Sneha Roy", "resources": ["Seating"]},
                    {"start": "09:00", "end": "11:00", "title": "Final Sprint & Code Freeze Preparation", "kind": "Competition", "speaker": None, "location": "Track Halls A/B/C", "coordinator": "Rohan Patnaik", "resources": ["Wi-Fi", "Power backup"]},
                    {"start": "11:00", "end": "13:00", "title": "Track Jury Evaluations & Shortlisting", "kind": "Competition", "speaker": "Jury Panel", "location": "Track Halls A/B/C", "coordinator": "Ananya Mohanty", "resources": ["Projectors", "Laptops"]},
                    {"start": "13:00", "end": "14:00", "title": "Lunch & Sponsor Showcase Booths", "kind": "Networking", "speaker": None, "location": "Dining Pavilion", "coordinator": "Meera Iyer", "resources": ["Seating"]},
                    {"start": "14:00", "end": "16:30", "title": "Top 10 Finalist Live Demos", "kind": "Keynote", "speaker": "Finalist Teams", "location": "Main Auditorium", "coordinator": "Rohan Patnaik", "resources": ["Stage", "Projectors", "Sound systems"]},
                    {"start": "16:30", "end": "18:00", "title": "Closing Keynote, Award Ceremony & Valedictory", "kind": "Award ceremony", "speaker": "Chief Guest", "location": "Main Auditorium", "coordinator": "Ananya Mohanty", "resources": ["Stage", "Lighting", "Photography", "Prizes"]},
                ],
            },
        ],
        "conflicts": [],
        "notes": "Overnight coding floor remains open between Day 1 21:00 and Day 2 08:00 with security and paramedic coverage.",
    })

    risks = {
        "risks": [
            {
                "title": "High-Density Wi-Fi Saturation During Code Freeze",
                "probability": "High",
                "severity": "Critical",
                "impact": "300+ laptops pushing repositories simultaneously can stall submissions.",
                "mitigation": "Deploy dual ISP lines, 5GHz enterprise access points, and local Git mirror.",
                "contingency": "Stagger track submission windows by 15 minutes and allow USB local archive backup.",
                "linked_task": "Deploy redundant gigabit Wi-Fi & power backup",
                "status": "Mitigating",
            },
            {
                "title": "Catering Cost Overrun or Delayed Delivery",
                "probability": "Medium",
                "severity": "High",
                "impact": "Estimated catering spend (₹1,08,000) already exceeds ₹1,05,000 allocation.",
                "mitigation": "Lock fixed per-plate SLA and cap walk-in buffer at 5%.",
                "contingency": "Cover ₹3,000 variance from contingency reserve.",
                "linked_task": "Finalize 2-day catering & midnight fuel contract",
                "status": "Open",
            },
            {
                "title": "Power Outage During Overnight Hackathon Hours",
                "probability": "Low",
                "severity": "Critical",
                "impact": "Interrupts demos, server builds, and hall lighting.",
                "mitigation": "Pre-test 62kVA generator auto-transfer switch 24 hours prior.",
                "contingency": "Switch critical network rack to dedicated 2-hour UPS battery bank.",
                "linked_task": "Deploy redundant gigabit Wi-Fi & power backup",
                "status": "Open",
            },
            {
                "title": "Jury Scoring Portal Delay",
                "probability": "Medium",
                "severity": "Medium",
                "impact": "Manual scoring slows finalist announcement by 45+ minutes.",
                "mitigation": "Finalize rubric weights and run dry-run test 5 days ahead.",
                "contingency": "Use pre-configured spreadsheet tally sheets as offline backup.",
                "linked_task": "Prepare jury scoring portal & demo stage schedule",
                "status": "Open",
            },
            {
                "title": "Overnight Participant Fatigue or Medical Emergency",
                "probability": "Low",
                "severity": "High",
                "impact": "Requires immediate first-aid or hospital transfer.",
                "mitigation": "Maintain quiet rest zones, hydration stations, and paramedic booth.",
                "contingency": "Dispatch standby ambulance to KIMS Bhubaneswar (10 mins away).",
                "linked_task": "Arrange 24/7 security & overnight paramedic station",
                "status": "Open",
            },
        ],
        "missing_resources": [],
    }

    plan = {
        "overview": (
            "The National AI and Technology Hackathon brings 300 builders together in Bhubaneswar for 48 hours "
            "of competitive engineering across AI/ML, Web Development, and Cybersecurity, supported by keynotes, "
            "mentorship, and ₹5,00,000 in structured operational funding."
        ),
        "planning_strategy": (
            "Lock venue, network redundancy, and catering contracts early; run national participant screening in "
            "parallel with sponsor/speaker onboarding; execute a full technical rehearsal 48 hours before kickoff."
        ),
        "tasks": tasks,
        "resources": requirements["resources"],
        "recommendations": [
            "Negotiate catering buffer pricing early since current estimated spend slightly exceeds allocation.",
            "Enforce a staggered submission window for AI/ML, Web, and Cybersecurity tracks to protect bandwidth.",
            "Keep ₹40,000 contingency untouched until Day 1 check-in completes.",
        ],
        "success_metrics": [
            "300+ verified participants across 3 competition tracks",
            "100% on-time project submissions with zero Wi-Fi downtime",
            "Final expenditure within ₹5,00,000 budget ceiling",
            "92%+ post-event participant and sponsor satisfaction score",
        ],
        "budget": budget,
        "schedule": schedule,
        "risks": risks,
        "team_responsibilities": derive_team_responsibilities(requirements, tasks),
        "summary": (
            "National AI and Technology Hackathon is a 2-day national event in Bhubaneswar for 300 participants "
            "with a ₹5,00,000 budget. Estimated expenditure stands at ₹4,53,000 plus ₹40,000 contingency, leaving "
            "₹47,000 headroom against total budget across 12 tracked execution tasks and 14 scheduled sessions."
        ),
        "conflicts_found": [],
        "agent_warnings": [],
        "assumed_fields": [],
    }

    expenses = [
        {"category": "Venue", "description": "Convention Centre 50% booking advance", "amount": 47500.0, "vendor": "Kalinga Convention Centre", "paid_on": "2026-02-05"},
        {"category": "Catering", "description": "Catering deposit for 300 participants", "amount": 35000.0, "vendor": "Utkal Hospitality Services", "paid_on": "2026-02-12"},
        {"category": "Technology", "description": "Enterprise Wi-Fi & leased line advance", "amount": 20000.0, "vendor": "OdishaNet Fiber", "paid_on": "2026-02-18"},
        {"category": "Marketing", "description": "Social campaigns & digital banners", "amount": 11500.0, "vendor": "PixelCraft Media", "paid_on": "2026-02-20"},
    ]

    team = [
        {"name": "Ananya Mohanty", "role": "Event Director", "department": "Logistics", "email": "ananya@eventpilot.in", "phone": "+91 98610 11223", "status": "Active"},
        {"name": "Rohan Patnaik", "role": "Technical & Infra Lead", "department": "Technical", "email": "rohan@eventpilot.in", "phone": "+91 98610 22334", "status": "Active"},
        {"name": "Priya Nair", "role": "Speakers & Sponsorship Lead", "department": "Sponsorship", "email": "priya@eventpilot.in", "phone": "+91 98610 33445", "status": "Active"},
        {"name": "Vikram Das", "role": "Registration & Volunteers Lead", "department": "Registration", "email": "vikram@eventpilot.in", "phone": "+91 98610 44556", "status": "Active"},
        {"name": "Sneha Roy", "role": "Hospitality & Catering Lead", "department": "Hospitality", "email": "sneha@eventpilot.in", "phone": "+91 98610 55667", "status": "Active"},
        {"name": "Arjun Mehta", "role": "Finance Controller", "department": "Finance", "email": "arjun@eventpilot.in", "phone": "+91 98610 66778", "status": "Active"},
        {"name": "Karthik Rao", "role": "Safety & Security Officer", "department": "Security", "email": "karthik@eventpilot.in", "phone": "+91 98610 77889", "status": "Active"},
        {"name": "Meera Iyer", "role": "Marketing & Comms Lead", "department": "Marketing", "email": "meera@eventpilot.in", "phone": "+91 98610 88990", "status": "Active"},
    ]

    return requirements, plan, expenses, team
