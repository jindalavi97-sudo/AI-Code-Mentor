"""Flask application entry point and REST API routes for AI CodeMentor."""

import logging

from flask import Flask, jsonify, render_template, request

from config import Config, get_live_gemini_settings, is_valid_api_key_value
from services.ai_service import AIServiceError, analyze_code_with_gemini
from services.languages import get_supported_languages_payload
from services.validation import RequestValidationError, validate_analysis_request

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")


def create_app(test_config: dict | None = None) -> Flask:
    """Create and configure the Flask application instance."""
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    def _resolve_gemini_settings() -> tuple[str, str]:
        if app.config.get("TESTING") or app.config.get("GEMINI_CLIENT_FACTORY"):
            return (
                (app.config.get("GEMINI_API_KEY") or "").strip(),
                (app.config.get("GEMINI_MODEL") or Config.GEMINI_MODEL).strip() or "gemini-2.5-flash",
            )
        return get_live_gemini_settings()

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
            api_key_configured=api_key_configured,
            model_name=model_name,
        )

    @app.route("/privacy")
    def privacy_policy():
        """Serve the Privacy Policy page."""
        return render_template("privacy.html")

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
            }
        )

    @app.route("/api/analyze", methods=["POST"])
    def analyze():
        """Analyze submitted source code through the configured Gemini AI service."""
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

        api_key, model_name = _resolve_gemini_settings()
        try:
            analysis = analyze_code_with_gemini(
                validated=validated,
                api_key=api_key,
                model_name=model_name,
                client_factory=app.config.get("GEMINI_CLIENT_FACTORY"),
            )
        except AIServiceError as exc:
            return jsonify({"error": exc.message, "error_code": exc.error_code}), exc.status_code

        return jsonify({"analysis": analysis}), 200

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
