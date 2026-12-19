import os
import requests
from dotenv import load_dotenv

load_dotenv()
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "ollama").strip().lower()
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./eventpilot.db")
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:5175").split(",")


def ai_configured() -> bool:
    if LLM_PROVIDER == "ollama":
        return bool(OLLAMA_BASE_URL and OLLAMA_MODEL)
    if LLM_PROVIDER == "openai":
        return bool(OPENAI_API_KEY)
    return False


def active_model() -> str:
    return OLLAMA_MODEL if LLM_PROVIDER == "ollama" else OPENAI_MODEL


def check_ollama_status(timeout: float = 2.5) -> dict:
    """Probe the local Ollama server and verify whether the configured model is installed."""
    if LLM_PROVIDER != "ollama":
        return {"reachable": bool(OPENAI_API_KEY), "model_available": bool(OPENAI_API_KEY), "models": [], "error": ""}
    try:
        resp = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=timeout)
        resp.raise_for_status()
        models = [m.get("name", "") for m in resp.json().get("models", [])]
        model_available = any(m == OLLAMA_MODEL or m.startswith(f"{OLLAMA_MODEL}:") for m in models)
        return {
            "reachable": True,
            "model_available": model_available,
            "models": models,
            "error": "" if model_available else f"Model '{OLLAMA_MODEL}' not found in Ollama. Run: ollama pull {OLLAMA_MODEL}",
        }
    except requests.RequestException as exc:
        return {
            "reachable": False,
            "model_available": False,
            "models": [],
            "error": f"Cannot reach Ollama at {OLLAMA_BASE_URL}: {exc}",
        }
