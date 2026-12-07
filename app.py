"""Flask application entry point and REST API routes for AI CodeMentor."""

import logging

from flask import Flask, jsonify, render_template, request

from config import (
    BASE_DIR,
    Config,
    ENV_FILE,
    get_default_database_path,
    get_live_gemini_fallback_keys,
    get_live_gemini_settings,
    is_serverless_runtime,
    is_shared_server_history_enabled,
    is_valid_api_key_value,
    save_gemini_api_key_to_env,
)
from services.ai_service import (
    AIServiceError,
    analyze_code_with_gemini,
    ask_followup_with_gemini,
    verify_gemini_api_key,
)
from services.database import (
    clear_analyses,
    delete_analysis,
    init_db,
    list_analyses,
    resolve_writable_db_path,
    save_analysis,
)
from services.languages import get_supported_languages_payload
from services.rate_limiter import HybridRateLimiter
from services.validation import (
    RequestValidationError,
    validate_analysis_request,
    validate_followup_request,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)


def create_app(test_config: dict | None = None) -> Flask:
    """Create and configure the Flask application instance."""
    app = Flask(
        __name__,
        template_folder=str(BASE_DIR / "templates"),
        static_folder=str(BASE_DIR / "public" / "static"),
        static_url_path="/static",
    )
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    shared_history_enabled = (
        bool(app.config["SHARED_HISTORY_ENABLED"])
        if "SHARED_HISTORY_ENABLED" in app.config
        else is_shared_server_history_enabled()
    )

    db_path = None
    if shared_history_enabled:
        raw_db_path = (
            test_config.get("DATABASE_PATH")
            if test_config and "DATABASE_PATH" in test_config
            else (
                app.config.get("DATABASE_PATH")
                if app.config.get("TESTING")
                else get_default_database_path()
            )
        )
        db_path = resolve_writable_db_path(raw_db_path or get_default_database_path())
        init_db(db_path)

    rate_limiter = app.config.get("RATE_LIMITER") or HybridRateLimiter(
        upstash_url=app.config.get("UPSTASH_REDIS_REST_URL", ""),
        upstash_token=app.config.get("UPSTASH_REDIS_REST_TOKEN", ""),
    )

    def _resolve_gemini_settings() -> tuple[str, str]:
        if app.config.get("TESTING") or app.config.get("GEMINI_CLIENT_FACTORY"):
            return (
                (app.config.get("GEMINI_API_KEY") or "").strip(),
                (app.config.get("GEMINI_MODEL") or Config.GEMINI_MODEL).strip() or "gemini-3.6-flash",
            )
        return get_live_gemini_settings()

    def _resolve_gemini_fallback_keys() -> list[str]:
        if app.config.get("TESTING") or app.config.get("GEMINI_CLIENT_FACTORY"):
            raw = (app.config.get("GEMINI_FALLBACK_API_KEY") or "").strip()
            return [raw] if is_valid_api_key_value(raw) else []
        return get_live_gemini_fallback_keys()

    def _enforce_rate_limit():
        decision = rate_limiter.check(
            request,
            cooldown_seconds=int(app.config.get("RATE_LIMIT_COOLDOWN_SECONDS", Config.RATE_LIMIT_COOLDOWN_SECONDS)),
            per_minute_limit=int(app.config.get("RATE_LIMIT_PER_MINUTE", Config.RATE_LIMIT_PER_MINUTE)),
            daily_limit=int(app.config.get("RATE_LIMIT_DAILY", Config.RATE_LIMIT_DAILY)),
        )
        if not decision.allowed:
            resp = jsonify(
                {
                    "error": decision.message,
                    "error_code": decision.error_code,
                    "retry_after": decision.retry_after,
                }
            )
            resp.status_code = 429
            resp.headers["Retry-After"] = str(decision.retry_after)
            return resp
        return None

    @app.route("/")
    def index():
        """Serve the main AI CodeMentor workspace."""
        api_key, model_name = _resolve_gemini_settings()
        api_key_configured = is_valid_api_key_value(api_key)
        return render_template(
            "index.html",
            languages=get_supported_languages_payload(),
            max_code_length=app.config.get("MAX_CODE_LENGTH", Config.MAX_CODE_LENGTH),
            max_problem_length=app.config.get("MAX_PROBLEM_LENGTH", Config.MAX_PROBLEM_LENGTH),
            max_followup_length=app.config.get(
                "MAX_FOLLOWUP_QUESTION_LENGTH", Config.MAX_FOLLOWUP_QUESTION_LENGTH
            ),
            api_key_configured=api_key_configured,
            model_name=model_name,
            is_serverless=is_serverless_runtime(),
            shared_server_history_enabled=shared_history_enabled,
        )

    @app.route("/privacy")
    def privacy_policy():
        """Serve the Privacy Policy page."""
        return render_template("privacy.html", is_serverless=is_serverless_runtime())

    @app.route("/terms")
    def terms_conditions():
        """Serve the Terms and Conditions page."""
        return render_template("terms.html")

    @app.route("/api/health", methods=["GET"])
    def health():
        """Return safe runtime configuration status without exposing secrets."""
        api_key, model_name = _resolve_gemini_settings()
        api_key_configured = is_valid_api_key_value(api_key)
        return jsonify(
            {
                "status": "ok",
                "api_key_configured": api_key_configured,
                "model": model_name,
                "supported_languages": get_supported_languages_payload(),
                "supported_modes": list(Config.SUPPORTED_MODES),
                "max_code_length": app.config.get("MAX_CODE_LENGTH", Config.MAX_CODE_LENGTH),
                "shared_server_history_enabled": shared_history_enabled,
                "storage_mode": "local_sqlite" if shared_history_enabled else "browser_local",
            }
        )

    @app.route("/api/analyze", methods=["POST"])
    def analyze():
        """Analyze submitted source code through the configured Gemini AI service."""
        limit_resp = _enforce_rate_limit()
        if limit_resp is not None:
            return limit_resp

        payload = request.get_json(silent=True)
        if payload is None:
            return (
                jsonify(
                    {
                        "error": "Invalid or missing JSON request body.",
                        "error_code": "INVALID_JSON",
                    }
                ),
                400,
            )

        try:
            validated = validate_analysis_request(
                payload,
                max_code_length=app.config.get("MAX_CODE_LENGTH", Config.MAX_CODE_LENGTH),
                max_problem_length=app.config.get("MAX_PROBLEM_LENGTH", Config.MAX_PROBLEM_LENGTH),
            )
        except RequestValidationError as exc:
            return jsonify({"error": exc.message, "error_code": exc.error_code}), exc.status_code

        logger.info(
            "Analyze request accepted (language=%s, mode=%s, code_chars=%s)",
            validated.language,
            validated.mode,
            len(validated.code),
        )

        api_key, model_name = _resolve_gemini_settings()
        fallback_keys = _resolve_gemini_fallback_keys()
        budget = float(app.config.get("MAX_ANALYSIS_BUDGET_SECONDS", Config.MAX_ANALYSIS_BUDGET_SECONDS))
        try:
            analysis = analyze_code_with_gemini(
                validated=validated,
                api_key=api_key,
                model_name=model_name,
                client_factory=app.config.get("GEMINI_CLIENT_FACTORY"),
                fallback_api_keys=fallback_keys,
                total_budget_seconds=budget,
            )
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "error_code": exc.error_code}), exc.status_code

        record_id = None
        if shared_history_enabled and db_path is not None:
            record_id = save_analysis(
                db_path,
                code=validated.code,
                selected_language=validated.language,
                problem_statement=validated.problem_statement,
                analysis=analysis,
            )
        return jsonify({"analysis": analysis, "record_id": record_id}), 200

    @app.route("/api/followup", methods=["POST"])
    def followup():
        """Answer a follow-up question grounded in the user's current code and analysis."""
        limit_resp = _enforce_rate_limit()
        if limit_resp is not None:
            return limit_resp

        payload = request.get_json(silent=True)
        if payload is None:
            return (
                jsonify(
                    {
                        "error": "Invalid or missing JSON request body.",
                        "error_code": "INVALID_JSON",
                    }
                ),
                400,
            )

        try:
            validated = validate_followup_request(
                payload,
                max_code_length=app.config.get("MAX_CODE_LENGTH", Config.MAX_CODE_LENGTH),
                max_question_length=app.config.get(
                    "MAX_FOLLOWUP_QUESTION_LENGTH", Config.MAX_FOLLOWUP_QUESTION_LENGTH
                ),
            )
        except RequestValidationError as exc:
            return jsonify({"error": exc.message, "error_code": exc.error_code}), exc.status_code

        logger.info(
            "Follow-up request accepted (language=%s, mode=%s, question_chars=%s)",
            validated.language,
            validated.mode,
            len(validated.question),
        )

        api_key, model_name = _resolve_gemini_settings()
        fallback_keys = _resolve_gemini_fallback_keys()
        budget = float(app.config.get("MAX_ANALYSIS_BUDGET_SECONDS", Config.MAX_ANALYSIS_BUDGET_SECONDS))
        try:
            reply = ask_followup_with_gemini(
                validated=validated,
                api_key=api_key,
                model_name=model_name,
                client_factory=app.config.get("GEMINI_CLIENT_FACTORY"),
                fallback_api_keys=fallback_keys,
                total_budget_seconds=budget,
            )
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "error_code": exc.error_code}), exc.status_code

        return jsonify({"followup": reply}), 200

    @app.route("/api/history", methods=["GET"])
    def get_history():
        """Return saved analyses locally, or an empty private list on public serverless."""
        if not shared_history_enabled or db_path is None:
            return (
                jsonify(
                    {
                        "items": [],
                        "storage_mode": "browser_local",
                        "shared_server_history_enabled": False,
                    }
                ),
                200,
            )
        items = list_analyses(db_path)
        return (
            jsonify(
                {
                    "items": items,
                    "storage_mode": "local_sqlite",
                    "shared_server_history_enabled": True,
                }
            ),
            200,
        )

    @app.route("/api/history", methods=["DELETE"])
    def remove_all_history():
        """Clear local SQLite analyses (disabled on shared public deployments)."""
        if not shared_history_enabled or db_path is None:
            return (
                jsonify(
                    {
                        "error": "Shared server history is disabled on public deployments for visitor privacy.",
                        "error_code": "SERVER_HISTORY_DISABLED",
                    }
                ),
                403,
            )
        deleted_count = clear_analyses(db_path)
        return jsonify({"deleted_count": deleted_count}), 200

    @app.route("/api/history/<int:record_id>", methods=["DELETE"])
    def remove_history_item(record_id: int):
        """Delete a single local SQLite analysis (disabled on shared public deployments)."""
        if not shared_history_enabled or db_path is None:
            return (
                jsonify(
                    {
                        "error": "Shared server history is disabled on public deployments for visitor privacy.",
                        "error_code": "SERVER_HISTORY_DISABLED",
                    }
                ),
                403,
            )
        deleted = delete_analysis(db_path, record_id)
        if not deleted:
            return jsonify({"error": "Analysis record not found.", "error_code": "NOT_FOUND"}), 404
        return jsonify({"deleted": True, "id": record_id}), 200

    @app.route("/api/settings/api-key", methods=["POST"])
    def save_api_key():
        """Save and verify GEMINI_API_KEY in local .env for local development setups."""
        if is_serverless_runtime():
            return (
                jsonify(
                    {
                        "error": "Saving API keys to .env is disabled on serverless deployments. Configure GEMINI_API_KEY in your hosting Environment Variables.",
                        "error_code": "SERVERLESS_ENV_READONLY",
                    }
                ),
                403,
            )

        remote_addr = (request.remote_addr or "").strip()
        is_local = remote_addr in ("127.0.0.1", "::1", "::ffff:127.0.0.1", "")
        if not app.config.get("TESTING") and not is_local:
            return (
                jsonify(
                    {
                        "error": "Saving API keys from the UI is restricted to localhost.",
                        "error_code": "FORBIDDEN",
                    }
                ),
                403,
            )

        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Request body must be JSON.", "error_code": "INVALID_JSON"}), 400

        raw_key = payload.get("api_key")
        if not isinstance(raw_key, str) or not is_valid_api_key_value(raw_key):
            return (
                jsonify(
                    {
                        "error": "Enter a valid Google Gemini API key.",
                        "error_code": "MISSING_API_KEY",
                    }
                ),
                400,
            )

        _, model_name = _resolve_gemini_settings()
        try:
            verify_gemini_api_key(
                raw_key,
                model_name=model_name,
                client_factory=app.config.get("GEMINI_CLIENT_FACTORY"),
            )
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "error_code": exc.error_code}), exc.status_code

        target_env = app.config.get("ENV_FILE_PATH", ENV_FILE)
        try:
            save_gemini_api_key_to_env(raw_key, env_path=target_env)
        except ValueError as exc:
            return jsonify({"error": str(exc), "error_code": "INVALID_API_KEY"}), 400

        return jsonify({"saved": True, "api_key_configured": True, "model": model_name}), 200

    @app.errorhandler(413)
    def payload_too_large(_err):
        """Return structured JSON when request body exceeds MAX_CONTENT_LENGTH."""
        return (
            jsonify(
                {
                    "error": "Request payload is too large.",
                    "error_code": "PAYLOAD_TOO_LARGE",
                }
            ),
            413,
        )

    @app.errorhandler(404)
    def not_found(_err):
        """Return JSON for API 404s and HTML for page 404s."""
        if request.path.startswith("/api/"):
            return jsonify({"error": "API endpoint not found.", "error_code": "NOT_FOUND"}), 404
        return render_template("404.html"), 404

    @app.errorhandler(500)
    def internal_error(_err):
        """Never leak internal server exceptions or stack traces."""
        if request.path.startswith("/api/"):
            return (
                jsonify(
                    {
                        "error": "An unexpected internal error occurred.",
                        "error_code": "INTERNAL_ERROR",
                    }
                ),
                500,
            )
        return render_template("500.html"), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=Config.PORT, debug=Config.FLASK_DEBUG)
