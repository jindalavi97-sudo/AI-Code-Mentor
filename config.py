"""Application configuration for AI CodeMentor."""

import os
from pathlib import Path
from dotenv import dotenv_values, load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"

load_dotenv(ENV_FILE)

_PLACEHOLDER_KEYS = {
    "",
    "your_gemini_api_key_here",
    "your_actual_key_here",
    "replace_me",
}


def is_valid_api_key_value(raw_key: str | None) -> bool:
    """Return True if raw_key is non-empty and not an example placeholder."""
    normalized = (raw_key or "").strip()
    return bool(normalized) and normalized.lower() not in _PLACEHOLDER_KEYS


def get_live_gemini_settings() -> tuple[str, str]:
    """Read current GEMINI_API_KEY and GEMINI_MODEL from .env or process environment.

    Checking .env dynamically allows users to add their key without restarting Flask.
    """
    env_values = dotenv_values(ENV_FILE) if ENV_FILE.is_file() else {}
    raw_key = str(env_values.get("GEMINI_API_KEY") or os.environ.get("GEMINI_API_KEY") or "").strip()
    raw_model = str(env_values.get("GEMINI_MODEL") or os.environ.get("GEMINI_MODEL") or "gemini-2.5-flash").strip()
    return raw_key, raw_model or "gemini-2.5-flash"


class Config:
    """Central configuration loaded from environment variables."""

    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    FLASK_ENV = os.environ.get("FLASK_ENV", "development").strip()
    FLASK_DEBUG = os.environ.get("FLASK_DEBUG", "0").strip() == "1"
    PORT = int(os.environ.get("PORT", "5000"))
    MAX_CODE_LENGTH = int(os.environ.get("MAX_CODE_LENGTH", "20000"))
    MAX_PROBLEM_LENGTH = int(os.environ.get("MAX_PROBLEM_LENGTH", "3000"))
    SUPPORTED_MODES = ("teacher", "direct")
