"""Application configuration for AI CodeMentor."""

import os
import secrets
import tempfile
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
    raw_model = str(env_values.get("GEMINI_MODEL") or os.environ.get("GEMINI_MODEL") or "gemini-3.6-flash").strip()
    return raw_key, raw_model or "gemini-3.6-flash"


def get_live_gemini_fallback_keys() -> list[str]:
    """Return any configured valid fallback Gemini API keys from .env or environment."""
    env_values = dotenv_values(ENV_FILE) if ENV_FILE.is_file() else {}
    candidates = [
        str(env_values.get("GEMINI_FALLBACK_API_KEY") or os.environ.get("GEMINI_FALLBACK_API_KEY") or "").strip(),
    ]
    return [k for k in candidates if is_valid_api_key_value(k)]


def save_gemini_api_key_to_env(api_key: str, env_path: Path = ENV_FILE) -> None:
    """Safely write GEMINI_API_KEY into the local .env file without modifying other keys."""
    clean_key = api_key.strip()
    if "\n" in clean_key or "\r" in clean_key:
        raise ValueError("API key must be a single line.")
    if not is_valid_api_key_value(clean_key):
        raise ValueError("API key cannot be empty or a placeholder value.")

    if env_path.is_file():
        lines = env_path.read_text(encoding="utf-8").splitlines()
    else:
        example_path = env_path.parent / ".env.example"
        lines = example_path.read_text(encoding="utf-8").splitlines() if example_path.is_file() else []

    updated_lines: list[str] = []
    replaced = False
    for line in lines:
        if line.strip().startswith("GEMINI_API_KEY="):
            updated_lines.append(f"GEMINI_API_KEY={clean_key}")
            replaced = True
        else:
            updated_lines.append(line)

    if not replaced:
        updated_lines.insert(0, f"GEMINI_API_KEY={clean_key}")

    env_path.write_text("\n".join(updated_lines) + "\n", encoding="utf-8")


def is_serverless_runtime() -> bool:
    """Return True when running inside a serverless environment such as Vercel."""
    return bool(
        os.environ.get("VERCEL")
        or os.environ.get("VERCEL_ENV")
        or os.environ.get("AWS_LAMBDA_FUNCTION_NAME")
    )


def is_shared_server_history_enabled() -> bool:
    """Disable shared SQLite history on public serverless deployments for visitor privacy."""
    if is_serverless_runtime():
        return os.environ.get("ALLOW_SERVER_HISTORY", "0").strip() == "1"
    return True


def get_default_database_path() -> str:
    """Return project data/codementor.db locally and /tmp/codementor.db on serverless."""
    explicit = os.environ.get("DATABASE_PATH", "").strip()
    if explicit:
        return explicit
    if is_serverless_runtime():
        return str(Path(tempfile.gettempdir()) / "codementor.db")
    return str(BASE_DIR / "data" / "codementor.db")


class Config:
    """Central configuration loaded from environment variables."""

    SECRET_KEY = os.environ.get("FLASK_SECRET_KEY", "").strip() or secrets.token_hex(32)
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
    GEMINI_FALLBACK_API_KEY = os.environ.get("GEMINI_FALLBACK_API_KEY", "").strip()
    GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.6-flash").strip() or "gemini-3.6-flash"
    FLASK_ENV = os.environ.get("FLASK_ENV", "development").strip()
    FLASK_DEBUG = os.environ.get("FLASK_DEBUG", "0").strip() == "1"
    PORT = int(os.environ.get("PORT", "5000"))
    MAX_CODE_LENGTH = int(os.environ.get("MAX_CODE_LENGTH", "20000"))
    MAX_PROBLEM_LENGTH = int(os.environ.get("MAX_PROBLEM_LENGTH", "3000"))
    MAX_FOLLOWUP_QUESTION_LENGTH = int(os.environ.get("MAX_FOLLOWUP_QUESTION_LENGTH", "1000"))
    MAX_CONTENT_LENGTH = int(os.environ.get("MAX_CONTENT_LENGTH", str(96 * 1024)))
    MAX_ANALYSIS_BUDGET_SECONDS = float(os.environ.get("MAX_ANALYSIS_BUDGET_SECONDS", "48.0"))
    RATE_LIMIT_COOLDOWN_SECONDS = int(os.environ.get("RATE_LIMIT_COOLDOWN_SECONDS", "3"))
    RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "8"))
    RATE_LIMIT_DAILY = int(os.environ.get("RATE_LIMIT_DAILY", "80"))
    UPSTASH_REDIS_REST_URL = os.environ.get("UPSTASH_REDIS_REST_URL", "").strip()
    UPSTASH_REDIS_REST_TOKEN = os.environ.get("UPSTASH_REDIS_REST_TOKEN", "").strip()
    DATABASE_PATH = get_default_database_path()
    SUPPORTED_MODES = ("teacher", "direct")
