"""Pytest fixtures isolating SQLite database paths and env secrets from workspace data."""

import pytest

from config import Config


@pytest.fixture(autouse=True)
def isolated_test_environment(tmp_path, monkeypatch):
    """Ensure tests use a temp SQLite DB and never read local .env API keys."""
    test_db = tmp_path / "test_codementor.db"
    monkeypatch.setattr(Config, "DATABASE_PATH", str(test_db))
    monkeypatch.setattr(Config, "GEMINI_API_KEY", "")
    monkeypatch.setattr(Config, "GEMINI_FALLBACK_API_KEY", "")
    monkeypatch.setattr(Config, "RATE_LIMIT_COOLDOWN_SECONDS", 0)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_FALLBACK_API_KEY", raising=False)
    return test_db
