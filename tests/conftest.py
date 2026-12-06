"""Pytest fixtures isolating SQLite database paths from user workspace data."""

import pytest

from config import Config


@pytest.fixture(autouse=True)
def isolated_test_database(tmp_path, monkeypatch):
    """Ensure tests write to a temporary SQLite file instead of data/codementor.db."""
    test_db = tmp_path / "test_codementor.db"
    monkeypatch.setattr(Config, "DATABASE_PATH", str(test_db))
    return test_db
