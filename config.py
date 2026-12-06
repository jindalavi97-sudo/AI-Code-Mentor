"""Application configuration for AI CodeMentor."""

import os
from dotenv import load_dotenv

load_dotenv()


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
