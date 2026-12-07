"""SQLite database persistence for AI CodeMentor analysis history."""

import json
import sqlite3
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "codementor.db"


def resolve_writable_db_path(db_path: Path | str = DEFAULT_DB_PATH) -> Path:
    """Ensure the SQLite path is writable, falling back to /tmp if read-only."""
    candidate = Path(db_path)
    try:
        candidate.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(str(candidate), timeout=10.0) as conn:
            conn.execute("SELECT 1")
        return candidate
    except (OSError, sqlite3.OperationalError):
        fallback = Path(tempfile.gettempdir()) / "codementor.db"
        fallback.parent.mkdir(parents=True, exist_ok=True)
        return fallback


def _connect(db_path: Path | str) -> sqlite3.Connection:
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path | str = DEFAULT_DB_PATH) -> None:
    """Create the analyses table if it does not already exist."""
    with _connect(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analyses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                language TEXT NOT NULL,
                selected_language TEXT NOT NULL,
                mode TEXT NOT NULL,
                problem_statement TEXT NOT NULL,
                code TEXT NOT NULL,
                summary TEXT NOT NULL,
                analysis_json TEXT NOT NULL
            )
            """
        )
        conn.commit()


def save_analysis(
    db_path: Path | str,
    *,
    code: str,
    selected_language: str,
    problem_statement: str,
    analysis: dict[str, Any],
) -> int:
    """Persist a validated analysis record in SQLite and return its row ID."""
    init_db(db_path)
    detected_language = str(
        analysis.get("code_understanding", {}).get("detected_language") or selected_language
    )
    summary = str(analysis.get("code_understanding", {}).get("summary") or "")
    mode = str(analysis.get("mode") or "teacher")
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    with _connect(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO analyses (
                created_at,
                language,
                selected_language,
                mode,
                problem_statement,
                code,
                summary,
                analysis_json
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                created_at,
                detected_language,
                selected_language,
                mode,
                problem_statement,
                code,
                summary,
                json.dumps(analysis),
            ),
        )
        conn.commit()
        return int(cursor.lastrowid)


def list_analyses(db_path: Path | str = DEFAULT_DB_PATH, limit: int = 12) -> list[dict[str, Any]]:
    """Return recent saved analyses ordered newest-first."""
    init_db(db_path)
    with _connect(db_path) as conn:
        rows = conn.execute(
            """
            SELECT id, created_at, language, selected_language, mode,
                   problem_statement, code, summary, analysis_json
            FROM analyses
            ORDER BY id DESC
            LIMIT ?
            """,
            (max(1, min(limit, 50)),),
        ).fetchall()

    results: list[dict[str, Any]] = []
    for row in rows:
        try:
            analysis_obj = json.loads(row["analysis_json"])
        except json.JSONDecodeError:
            continue
        results.append(
            {
                "id": row["id"],
                "created_at": row["created_at"],
                "language": row["language"],
                "selected_language": row["selected_language"],
                "mode": row["mode"],
                "problem_statement": row["problem_statement"],
                "code": row["code"],
                "summary": row["summary"],
                "analysis": analysis_obj,
            }
        )
    return results


def delete_analysis(db_path: Path | str, analysis_id: int) -> bool:
    """Delete a single saved analysis by ID. Returns True if a row was removed."""
    init_db(db_path)
    with _connect(db_path) as conn:
        cursor = conn.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,))
        conn.commit()
        return cursor.rowcount > 0


def clear_analyses(db_path: Path | str = DEFAULT_DB_PATH) -> int:
    """Remove all saved analyses from SQLite and return the number deleted."""
    init_db(db_path)
    with _connect(db_path) as conn:
        cursor = conn.execute("DELETE FROM analyses")
        conn.commit()
        return int(cursor.rowcount)
