"""Flask route, UI contract, validation, and error-handling tests for AI CodeMentor."""

import json
from types import SimpleNamespace

from google.genai import errors as genai_errors

from app import create_app


def make_valid_analysis_dict(
    mode: str = "teacher",
    detected_language: str = "Python",
    overall_status: str = "looks_good",
    issues: list | None = None,
    optimization_available: bool = False,
    improved_code: str = "print('ok')",
    worst_case_time: str = "O(n)",
    auxiliary_space: str = "O(1)",
    explanation: str = "Single pass over n items.",
) -> dict:
    """Build a valid schema-compliant analysis dictionary for mocked Gemini responses."""
    return {
        "mode": mode,
        "code_understanding": {
            "detected_language": detected_language,
            "apparent_purpose": "Demonstrates the submitted logic based strictly on the source code.",
            "intended_purpose_comparison": "Matches the stated problem statement or no problem statement was supplied.",
            "summary": "Processes the given inputs and produces the expected result.",
            "key_components": [
                {"name": "solve", "kind": "function", "purpose": "Main processing function."}
            ],
            "step_by_step_execution": [
                "1. Initialize variables.",
                "2. Process input elements.",
                "3. Return final value."
            ],
            "expected_output": "Depends on the input arguments passed to the function.",
            "assumptions_and_uncertainties": [
                "Assumes valid input types unless explicitly checked."
            ],
        },
        "thinking_process": {
            "understand_problem": "Read the problem requirements carefully before coding.",
            "inputs": ["Collection or numeric input"],
            "expected_outputs": ["Computed result matching specification"],
            "subtasks": ["Validate edge cases", "Iterate or recurse cleanly", "Return result"],
            "relevant_concepts": ["Loops", "Conditionals", "Asymptotic complexity"],
            "chosen_approach": "Use a straightforward algorithm matching the constraints.",
            "logical_solution": "Track state incrementally and handle empty or boundary inputs.",
            "edge_cases": ["Empty input", "Single-element input", "Negative or zero values"],
        },
        "code_review": {
            "overall_status": overall_status,
            "summary": (
                "The submitted code appears correct with no significant issues found."
                if overall_status == "looks_good"
                else "Issues were identified in the submitted code."
            ),
            "issues": issues or [],
        },
        "complexity_analysis": {
            "best_case_time": "O(1)",
            "average_case_time": worst_case_time,
            "worst_case_time": worst_case_time,
            "auxiliary_space": auxiliary_space,
            "input_space": "O(n)",
            "explanation": explanation,
            "bottlenecks": ["None for small inputs"] if overall_status == "looks_good" else ["See review issues"],
            "theoretical_vs_measured_note": (
                "These are theoretical Big O estimates, not measured runtime benchmarks."
            ),
            "assumptions": ["Input size is represented by n."],
        },
        "optimization": {
            "optimization_available": optimization_available,
            "reason_if_none": "" if optimization_available else "The original implementation is already clean and appropriate.",
            "original_complexity_summary": worst_case_time,
            "improved_complexity_summary": "O(n)" if optimization_available else worst_case_time,
            "improved_code": improved_code,
            "changes_made": (
                [{"change": "Refined approach", "why_it_matters": "Improves clarity or efficiency."}]
                if optimization_available
                else []
            ),
            "tradeoffs": "Minimal additional memory or negligible overhead.",
            "readability_notes": "Keep variable names descriptive and logic flat.",
        },
        "learning_assistant": {
            "key_takeaway_summary": "Understanding inputs, edge cases, and complexity prevents subtle bugs.",
            "important_concepts": ["Control flow", "Time and space complexity"],
            "common_mistakes_to_avoid": ["Skipping boundary checks"],
            "further_study_topics": ["Data structures", "Algorithmic trade-offs"],
            "practice_questions": [
                {
                    "question": "What happens when the input collection is empty?",
                    "hint": "Trace the first loop or base condition.",
                    "guided_answer": "An empty input should be handled gracefully without crashing."
                },
                {
                    "question": "How does memory usage scale as input grows?",
                    "hint": "Check auxiliary allocations and call stack depth.",
                    "guided_answer": "Count extra structures or recursive stack frames created during execution."
                }
            ],
        },
    }


def make_fake_client_factory(payload_text: str):
    """Create a fake Gemini client factory returning a fixed response payload."""

    class FakeModels:
        def __init__(self, calls):
            self._calls = calls

        def generate_content(self, **kwargs):
            self._calls.append(kwargs)
            return SimpleNamespace(text=payload_text)

    calls = []

    def factory(_api_key: str):
        return SimpleNamespace(models=FakeModels(calls))

    factory.calls = calls
    return factory


def test_pages_and_required_ui_elements():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    client = app.test_client()

    home = client.get("/")
    assert home.status_code == 200
    html = home.get_data(as_text=True)
    assert "favicon.svg" in html
    assert "Privacy Policy" in html
    assert "Terms and Conditions" in html
    assert "How to Use AI CodeMentor" in html
    assert "Made with AI" not in html
    assert "\u2014" not in html  # No em dashes

    privacy = client.get("/privacy")
    assert privacy.status_code == 200
    assert "Privacy Policy" in privacy.get_data(as_text=True)

    terms = client.get("/terms")
    assert terms.status_code == 200
    assert "Terms and Conditions" in terms.get_data(as_text=True)

    favicon = client.get("/static/favicon.svg")
    assert favicon.status_code == 200


def test_health_endpoint_does_not_leak_api_key():
    secret = "AIzaSy_SECRET_TEST_KEY_DO_NOT_LEAK"
    app = create_app({"TESTING": True, "GEMINI_API_KEY": secret})
    client = app.test_client()

    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.get_json()
    assert body["api_key_configured"] is True
    assert secret not in res.get_data(as_text=True)


def test_empty_code_input_rejected():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": "dummy-key"})
    client = app.test_client()

    res = client.post("/api/analyze", json={"code": "   ", "language": "python", "mode": "teacher"})
    assert res.status_code == 400
    data = res.get_json()
    assert data["error_code"] == "EMPTY_CODE"


def test_unsupported_language_rejected():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": "dummy-key"})
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={"code": "puts 'hello'", "language": "brainfuck_unknown", "mode": "teacher"},
    )
    assert res.status_code == 400
    data = res.get_json()
    assert data["error_code"] == "UNSUPPORTED_LANGUAGE"


def test_excessively_long_code_rejected():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": "dummy-key", "MAX_CODE_LENGTH": 50})
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={"code": "x = 1\n" * 30, "language": "python", "mode": "teacher"},
    )
    assert res.status_code == 400
    assert res.get_json()["error_code"] == "CODE_TOO_LONG"


def test_missing_api_key_returns_helpful_error_without_mock_analysis():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={"code": "def add(a, b):\n    return a + b", "language": "python", "mode": "teacher"},
    )
    assert res.status_code == 503
    data = res.get_json()
    assert data["error_code"] == "MISSING_API_KEY"
    assert "analysis" not in data


def test_placeholder_api_key_treated_as_missing():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": "your_gemini_api_key_here"})
    client = app.test_client()

    health = client.get("/api/health").get_json()
    assert health["api_key_configured"] is False

    res = client.post(
        "/api/analyze",
        json={"code": "print(1)", "language": "python", "mode": "teacher"},
    )
    assert res.status_code == 503
    assert res.get_json()["error_code"] == "MISSING_API_KEY"


def test_gemini_api_errors_mapped_cleanly():
    for status_code, expected_http, expected_code in [
        (401, 502, "API_AUTH_ERROR"),
        (404, 502, "MODEL_NOT_FOUND"),
        (429, 429, "RATE_LIMITED"),
    ]:
        def error_factory(_api_key: str, code=status_code):
            class FailingModels:
                def generate_content(self, **_kwargs):
                    raise genai_errors.APIError(code, {"error": {"message": "test error", "status": "ERR"}})

            return SimpleNamespace(models=FailingModels())

        app = create_app(
            {
                "TESTING": True,
                "GEMINI_API_KEY": "real-looking-test-key",
                "GEMINI_CLIENT_FACTORY": error_factory,
            }
        )
        client = app.test_client()
        res = client.post(
            "/api/analyze",
            json={"code": "print(1)", "language": "python", "mode": "direct"},
        )
        assert res.status_code == expected_http
        assert res.get_json()["error_code"] == expected_code


def test_malformed_ai_response_returns_502():
    factory = make_fake_client_factory("{not valid json")
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "dummy-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={"code": "print(1)", "language": "python", "mode": "teacher"},
    )
    assert res.status_code == 502
    data = res.get_json()
    assert data["error_code"] == "INVALID_AI_RESPONSE"


def test_api_exception_does_not_leak_secret_key():
    secret = "SECRET_GEMINI_KEY_999"

    def failing_factory(_api_key: str):
        class BrokenModels:
            def generate_content(self, **_kwargs):
                raise RuntimeError(f"Connection failed for key {secret}")

        return SimpleNamespace(models=BrokenModels())

    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": secret,
            "GEMINI_CLIENT_FACTORY": failing_factory,
        }
    )
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={"code": "print(1)", "language": "python", "mode": "direct"},
    )
    assert res.status_code == 502
    raw = res.get_data(as_text=True)
    assert secret not in raw
    assert res.get_json()["error_code"] == "AI_CONNECTION_ERROR"


def test_not_found_api_returns_json():
    app = create_app({"TESTING": True})
    client = app.test_client()
    res = client.get("/api/does-not-exist")
    assert res.status_code == 404
    assert res.get_json()["error_code"] == "NOT_FOUND"


def test_sqlite_history_persists_and_deletes(tmp_path):
    db_file = tmp_path / "history.db"
    payload = make_valid_analysis_dict(mode="teacher", detected_language="Python")
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
            "DATABASE_PATH": str(db_file),
        }
    )
    client = app.test_client()

    assert client.get("/api/history").get_json()["items"] == []

    analyze_res = client.post(
        "/api/analyze",
        json={"code": "print('hello')", "language": "python", "mode": "teacher"},
    )
    assert analyze_res.status_code == 200
    record_id = analyze_res.get_json()["record_id"]
    assert isinstance(record_id, int)

    history = client.get("/api/history").get_json()["items"]
    assert len(history) == 1
    assert history[0]["id"] == record_id
    assert history[0]["code"] == "print('hello')"

    del_one = client.delete(f"/api/history/{record_id}")
    assert del_one.status_code == 200
    assert client.get("/api/history").get_json()["items"] == []

    # Save another record and test clearing all
    client.post("/api/analyze", json={"code": "x = 2", "language": "python", "mode": "direct"})
    assert len(client.get("/api/history").get_json()["items"]) == 1
    clear_res = client.delete("/api/history")
    assert clear_res.status_code == 200
    assert clear_res.get_json()["deleted_count"] == 1
    assert client.get("/api/history").get_json()["items"] == []


def test_save_api_key_endpoint_verifies_writes_env_and_never_echoes_secret(tmp_path):
    env_file = tmp_path / ".env"
    secret = "AIza_TEST_KEY_SHOULD_NOT_ECHO"

    def ok_factory(_api_key: str):
        class OkModels:
            def get(self, model: str):
                return {"name": model}

        return SimpleNamespace(models=OkModels())

    app = create_app(
        {
            "TESTING": True,
            "ENV_FILE_PATH": env_file,
            "GEMINI_CLIENT_FACTORY": ok_factory,
        }
    )
    client = app.test_client()

    bad = client.post("/api/settings/api-key", json={"api_key": "your_gemini_api_key_here"})
    assert bad.status_code == 400
    assert bad.get_json()["error_code"] == "MISSING_API_KEY"

    good = client.post("/api/settings/api-key", json={"api_key": secret})
    assert good.status_code == 200
    body = good.get_json()
    assert body["saved"] is True
    assert body["api_key_configured"] is True
    assert secret not in good.get_data(as_text=True)
    assert f"GEMINI_API_KEY={secret}" in env_file.read_text(encoding="utf-8")


def test_fallback_api_key_used_on_primary_rate_limit():
    payload = make_valid_analysis_dict(mode="direct", detected_language="Python")
    attempted_keys = []

    def fallback_factory(api_key: str):
        attempted_keys.append(api_key)

        class Models:
            def generate_content(self, **_kwargs):
                if api_key == "primary-rate-limited":
                    raise genai_errors.APIError(429, {"error": {"message": "quota", "status": "RESOURCE_EXHAUSTED"}})
                return SimpleNamespace(text=json.dumps(payload))

        return SimpleNamespace(models=Models())

    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "primary-rate-limited",
            "GEMINI_FALLBACK_API_KEY": "backup-working-key",
            "GEMINI_CLIENT_FACTORY": fallback_factory,
        }
    )
    client = app.test_client()
    res = client.post(
        "/api/analyze",
        json={"code": "print(1)", "language": "python", "mode": "direct"},
    )
    assert res.status_code == 200
    assert attempted_keys == ["primary-rate-limited", "backup-working-key"]


def test_transient_503_retries_and_succeeds():
    payload = make_valid_analysis_dict(mode="teacher", detected_language="Python")
    attempts = {"count": 0}

    def transient_factory(_api_key: str):
        class Models:
            def generate_content(self, **_kwargs):
                attempts["count"] += 1
                if attempts["count"] == 1:
                    raise genai_errors.APIError(503, {"error": {"message": "busy", "status": "UNAVAILABLE"}})
                return SimpleNamespace(text=json.dumps(payload))

        return SimpleNamespace(models=Models())

    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "primary-key",
            "GEMINI_CLIENT_FACTORY": transient_factory,
        }
    )
    client = app.test_client()
    res = client.post(
        "/api/analyze",
        json={"code": "print(1)", "language": "python", "mode": "teacher"},
    )
    assert res.status_code == 200
    assert attempts["count"] == 2


def test_vercel_serverless_entrypoint_and_readonly_protection(monkeypatch, tmp_path):
    monkeypatch.setenv("VERCEL", "1")
    from pathlib import Path
    import tempfile
    from config import get_default_database_path
    import app as root_app_module

    default_path = Path(get_default_database_path())
    assert default_path.parent == Path(tempfile.gettempdir())
    assert root_app_module.app is not None

    serverless_app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    client = serverless_app.test_client()

    home = client.get("/")
    assert home.status_code == 200
    assert "Vercel Project" in home.get_data(as_text=True)

    assert client.get("/privacy").status_code == 200
    assert client.get("/terms").status_code == 200
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/history").status_code == 200
    assert client.get("/static/favicon.svg").status_code == 200
    assert client.get("/static/css/style.css").status_code == 200
    assert client.get("/static/js/app.js").status_code == 200

    res = client.post("/api/settings/api-key", json={"api_key": "some-key"})
    assert res.status_code == 403
    assert res.get_json()["error_code"] == "SERVERLESS_ENV_READONLY"


def test_resolve_writable_db_path_falls_back_on_readonly_error(monkeypatch, tmp_path):
    from pathlib import Path
    import tempfile
    from services.database import resolve_writable_db_path

    readonly_target = tmp_path / "readonly_dir" / "codementor.db"
    original_mkdir = Path.mkdir

    def fake_mkdir(self, mode=0o777, parents=False, exist_ok=False):
        if "readonly_dir" in str(self):
            raise OSError(30, "Read-only file system")
        return original_mkdir(self, mode=mode, parents=parents, exist_ok=exist_ok)

    monkeypatch.setattr(Path, "mkdir", fake_mkdir)
    resolved = resolve_writable_db_path(readonly_target)
    assert resolved.parent == Path(tempfile.gettempdir())


def test_503_rotates_to_fallback_model_and_succeeds():
    payload = make_valid_analysis_dict(mode="direct", detected_language="Python")
    attempted_models = []

    def model_fallback_factory(_api_key: str):
        class Models:
            def generate_content(self, **kwargs):
                model = kwargs.get("model")
                attempted_models.append(model)
                if model == "gemini-3.5-flash-lite":
                    raise genai_errors.APIError(503, {"error": {"message": "busy", "status": "UNAVAILABLE"}})
                return SimpleNamespace(text=json.dumps(payload))

        return SimpleNamespace(models=Models())

    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "primary-key",
            "GEMINI_MODEL": "gemini-3.5-flash-lite",
            "GEMINI_CLIENT_FACTORY": model_fallback_factory,
        }
    )
    client = app.test_client()
    res = client.post(
        "/api/analyze",
        json={"code": "print(1)", "language": "python", "mode": "direct"},
    )
    assert res.status_code == 200
    assert "gemini-3.5-flash-lite" in attempted_models
    assert "gemini-3.6-flash" in attempted_models
