# EventPilot AI
Autonomous multi-agent event planning: one natural-language brief becomes a budget, schedule, task roadmap and risk report. Every change is reviewed by the human before it is applied.

## Run locally
**Backend** (Python 3.10+)
```
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # then set OPENAI_API_KEY
uvicorn main:app --reload --port 8000
```
**Frontend** (Node 18+)
```
cd frontend
npm install
npm run dev                 # http://localhost:5173 (proxies /api to :8000)
```
Without an API key the app still opens; planning shows a clear configuration message instead of fake output (Settings also shows the status).

## Agent architecture
`backend/agents.py` defines one LangGraph graph:
`understand (Orchestrator) → planning → budgeting → scheduling → risk_check → finalize (Orchestrator)`
- All agents read from and write to a shared state owned by the orchestrator; they never call each other.
- Each agent returns a Pydantic schema (`schemas.py`) via OpenAI structured outputs.
- If essentials (type, location, attendees, budget) are missing, the graph stops after `understand` and returns clarification questions.
- `finalize` cross-checks computed facts (budget sums, day count, conflicts) and writes the executive summary.
- The UI progress list is driven by Server-Sent Events emitted as LangGraph actually finishes each node.
- **Replanning**: the change request plus the current requirements/plan re-run the graph. The result is stored as `pending`, with a Python-computed diff and an LLM explanation, and applied only after the user approves.
- **What-if** runs a one-shot orchestrator analysis without modifying the plan.

## API
| Method | Path | Purpose |
|---|---|---|
| GET | /api/health | status, whether OpenAI is configured |
| GET | /api/events, /api/events/{id} | list / read saved events |
| DELETE | /api/events/{id} | delete |
| POST | /api/plan/stream | SSE: create a plan from `{prompt}`; emits `agent`, `clarify`, `saved`, `error` |
| POST | /api/events/{id}/replan/stream | SSE: `{change}` → `pending` proposal |
| POST | /api/events/{id}/approve | `{accept}` approve plan or replanned proposal |
| PATCH | /api/events/{id}/tasks/{task_id} | `{status}`: todo, in_progress, done |
| PUT | /api/events/{id}/plan | save edited `budget` / `schedule` |
| POST | /api/events/{id}/whatif | `{question}` |

Interactive docs: http://localhost:8000/docs. Data is stored in `backend/eventpilot.db` (SQLite).

## Demo script
Landing page → Start Planning → paste the first example prompt → watch the agents → review budget/schedule/tasks/risks → type "Increase the audience from 300 to 500" under *Change a requirement* → review the diff → approve.


## Run AI locally with Ollama (no API credits)

1. Install Ollama for Windows from https://ollama.com/download.
2. Open PowerShell and run `ollama pull qwen2.5:7b`. Keep Ollama running.
3. In `backend/.env`, set `LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434`, and `OLLAMA_MODEL=qwen2.5:7b`. No OpenAI API key is needed in this mode.
4. In the backend virtual environment, run `pip install -r requirements.txt`, then restart the API with `uvicorn main:app --reload --port 8000`.
5. Start the frontend as usual. Event planning, replanning, and what-if analysis will use the local model.

The first model download is several GB. Generation speed depends on your computer and available memory.
