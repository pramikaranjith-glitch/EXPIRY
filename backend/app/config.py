import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def require(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Required environment variable {name} is not configured")
    return value


DATABASE_URL = os.getenv("DATABASE_URL", "")
HINDSIGHT_BASE_URL = os.getenv("HINDSIGHT_BASE_URL", "")
HINDSIGHT_API_KEY = os.getenv("HINDSIGHT_API_KEY", "")
HINDSIGHT_BANK_ID = os.getenv("HINDSIGHT_BANK_ID", "")
CORS_ORIGINS = [v.strip() for v in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",") if v.strip()]

# Band.ai multi-agent orchestration settings (server-side only; never expose to frontend)
BAND_REST_URL = os.getenv("BAND_REST_URL", "https://app.band.ai").rstrip("/")
BAND_API_KEY = os.getenv("BAND_API_KEY", "")
BAND_AUTH_MODE = os.getenv("BAND_AUTH_MODE", "user").strip().lower() or "user"
BAND_TOM_HANDLE = os.getenv("BAND_TOM_HANDLE", "@pramikaranjith/tom")
BAND_JERRY_HANDLE = os.getenv("BAND_JERRY_HANDLE", "@pramikaranjith/jerry")
BAND_ROOM_ID = os.getenv("BAND_ROOM_ID", "")
BAND_POLL_INTERVAL_SECONDS = float(os.getenv("BAND_POLL_INTERVAL_SECONDS", "2.0"))
BAND_TASK_TIMEOUT_SECONDS = float(os.getenv("BAND_TASK_TIMEOUT_SECONDS", "90.0"))
BAND_MAX_RETRIES = int(os.getenv("BAND_MAX_RETRIES", "3"))
