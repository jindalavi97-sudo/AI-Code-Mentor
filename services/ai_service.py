"""Gemini API integration service for AI CodeMentor."""

import json
import logging
import time
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from config import Config, is_serverless_runtime, is_valid_api_key_value
from prompts.direct_mode import build_direct_prompt
from prompts.schemas import AnalysisResponse
from prompts.teacher_mode import build_teacher_prompt
from services.languages import (
    AUTO_DETECT_KEY,
    detect_language_heuristic,
    get_language_spec,
)
from services.validation import ValidatedAnalysisInput

logger = logging.getLogger(__name__)

FALLBACK_MODELS = ("gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
_MODEL_COOLDOWN_SECONDS = 120.0
_MODEL_COOLDOWN_UNTIL: dict[str, float] = {}


class AIServiceError(Exception):
    """Domain-level error returned safely to the API layer without leaking secrets."""

    def __init__(self, message: str, error_code: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.error_code = error_code
        self.status_code = status_code


def _extract_json_text(response: Any) -> str:
    """Safely extract text payload from Gemini response object."""
    text = getattr(response, "text", None)
    if isinstance(text, str) and text.strip():
        return text.strip()
    raise AIServiceError(
        "The AI service returned an empty response. Please try analyzing again.",
        error_code="EMPTY_AI_RESPONSE",
        status_code=502,
    )


def _strip_markdown_fences(raw_text: str) -> str:
    """Remove accidental markdown code fences around JSON if a model includes them."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    return cleaned


def _normalize_parsed_response(parsed: AnalysisResponse, mode: str) -> dict[str, Any]:
    """Normalize validated Pydantic data into a clean dictionary."""
    data = parsed.model_dump()
    data["mode"] = mode

    status = str(data["code_review"].get("overall_status", "")).strip().lower()
    if status not in ("issues_found", "looks_good"):
        status = "issues_found" if data["code_review"].get("issues") else "looks_good"
    data["code_review"]["overall_status"] = status

    for issue in data["code_review"].get("issues", []):
        sev = str(issue.get("severity", "medium")).strip().lower()
        if sev not in ("high", "medium", "low", "info"):
            sev = "medium"
        issue["severity"] = sev

    return data


def analyze_code_with_gemini(
    validated: ValidatedAnalysisInput,
    api_key: str | None = None,
    model_name: str | None = None,
    client_factory: Any = None,
    fallback_api_keys: list[str] | None = None,
) -> dict[str, Any]:
    """Send validated code to Google Gemini and return schema-verified analysis.

    Never executes user code and never returns mock output when the API key is missing.
    """
    primary_key = (api_key if api_key is not None else Config.GEMINI_API_KEY).strip()
    raw_fallbacks = fallback_api_keys if fallback_api_keys is not None else [Config.GEMINI_FALLBACK_API_KEY]
    candidate_keys: list[str] = []
    for k in [primary_key, *raw_fallbacks]:
        cleaned = (k or "").strip()
        if is_valid_api_key_value(cleaned) and cleaned not in candidate_keys:
            candidate_keys.append(cleaned)

    if not candidate_keys:
        missing_msg = (
            "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in your Vercel Project Environment Variables and redeploy."
            if is_serverless_runtime()
            else "GEMINI_API_KEY is not configured. Open the .env file in the project root, set GEMINI_API_KEY to your Google Gemini API key, and submit again."
        )
        raise AIServiceError(
            missing_msg,
            error_code="MISSING_API_KEY",
            status_code=503,
        )

    resolved_model = (model_name or Config.GEMINI_MODEL).strip() or "gemini-3.6-flash"

    language_spec = None
    auto_hint = None
    if validated.language == AUTO_DETECT_KEY:
        language_label = "Auto-detect"
        auto_hint = detect_language_heuristic(validated.code)
    else:
        language_spec = get_language_spec(validated.language)
        language_label = language_spec.display_name if language_spec else validated.language

    if validated.mode == "direct":
        prompt = build_direct_prompt(
            code=validated.code,
            language_label=language_label,
            language_spec=language_spec,
            problem_statement=validated.problem_statement,
            auto_hint=auto_hint,
        )
    else:
        prompt = build_teacher_prompt(
            code=validated.code,
            language_label=language_label,
            language_spec=language_spec,
            problem_statement=validated.problem_statement,
            auto_hint=auto_hint,
        )

    ordered_models = [resolved_model] + [m for m in FALLBACK_MODELS if m != resolved_model]
    if client_factory is None:
        now = time.monotonic()
        healthy_models = [m for m in ordered_models if _MODEL_COOLDOWN_UNTIL.get(m, 0.0) <= now]
        cooling_models = [m for m in ordered_models if _MODEL_COOLDOWN_UNTIL.get(m, 0.0) > now]
        candidate_models = healthy_models + cooling_models
    else:
        candidate_models = ordered_models
    response = None
    last_error: AIServiceError | None = None

    for model_idx, active_model in enumerate(candidate_models):
        is_primary_model = active_model == resolved_model
        has_next_model = model_idx + 1 < len(candidate_models)
        # Try each model once when fallbacks exist so a 503 demand spike moves
        # immediately to the next healthy model instead of stacking delays.
        max_attempts = 1 if has_next_model else 2

        config_kwargs: dict[str, Any] = {
            "response_mime_type": "application/json",
            "response_schema": AnalysisResponse,
            "temperature": 0.2,
        }
        if "lite" not in active_model.lower():
            config_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)

        for idx, active_key in enumerate(candidate_keys):
            has_next_key = idx + 1 < len(candidate_keys)
            for attempt in range(max_attempts):
                try:
                    client = (
                        client_factory(active_key)
                        if client_factory
                        else genai.Client(
                            api_key=active_key,
                            http_options=types.HttpOptions(timeout=22000),
                        )
                    )
                    response = client.models.generate_content(
                        model=active_model,
                        contents=prompt,
                        config=types.GenerateContentConfig(**config_kwargs),
                    )
                    last_error = None
                    break
                except genai_errors.APIError as exc:
                    status_code = getattr(exc, "code", None)
                    logger.warning(
                        "Gemini API error occurred (model=%s, status=%s, key_index=%s, attempt=%s)",
                        active_model,
                        status_code,
                        idx,
                        attempt,
                    )
                    if status_code == 429:
                        last_error = AIServiceError(
                            "Gemini API rate limit reached. Wait a moment and submit your request again.",
                            error_code="RATE_LIMITED",
                            status_code=429,
                        )
                        if has_next_key:
                            break
                        if has_next_model:
                            break
                        raise last_error from exc
                    if status_code in (400, 401, 403):
                        last_error = AIServiceError(
                            "Gemini API rejected the request or API key. Verify that GEMINI_API_KEY in .env is a valid Google AI Studio key.",
                            error_code="API_AUTH_ERROR",
                            status_code=502,
                        )
                        if has_next_key and status_code in (401, 403):
                            break
                        raise last_error from exc
                    if status_code == 404:
                        if not is_primary_model and has_next_model:
                            break
                        if is_primary_model:
                            raise AIServiceError(
                                "Configured GEMINI_MODEL was not found or is unavailable. Check GEMINI_MODEL in .env (for example, gemini-3.6-flash).",
                                error_code="MODEL_NOT_FOUND",
                                status_code=502,
                            ) from exc
                        break
                    if status_code in (500, 502, 503, 504):
                        if client_factory is None:
                            _MODEL_COOLDOWN_UNTIL[active_model] = time.monotonic() + _MODEL_COOLDOWN_SECONDS
                        last_error = AIServiceError(
                            "The Gemini AI service is temporarily busy. Please try again in a few seconds.",
                            error_code="AI_SERVICE_UNAVAILABLE",
                            status_code=503,
                        )
                        if attempt + 1 < max_attempts:
                            if client_factory is None:
                                time.sleep(0.5)
                            continue
                        if has_next_model:
                            break
                        if has_next_key:
                            break
                        raise last_error from exc
                    raise AIServiceError(
                        "Unable to complete analysis with the Gemini API right now. Please try again shortly.",
                        error_code="AI_API_ERROR",
                        status_code=502,
                    ) from exc
                except Exception as exc:
                    exc_name = type(exc).__name__
                    logger.warning("Unexpected error communicating with Gemini API: %s", exc_name)
                    if ("timeout" in exc_name.lower() or isinstance(exc, TimeoutError)) and has_next_model:
                        if client_factory is None:
                            _MODEL_COOLDOWN_UNTIL[active_model] = time.monotonic() + _MODEL_COOLDOWN_SECONDS
                        last_error = AIServiceError(
                            "The Gemini AI service timed out. Please try again in a few seconds.",
                            error_code="AI_TIMEOUT",
                            status_code=504,
                        )
                        break
                    raise AIServiceError(
                        "An error occurred while contacting the AI service. Check your internet connection and configuration.",
                        error_code="AI_CONNECTION_ERROR",
                        status_code=502,
                    ) from exc
            if response is not None:
                break
            if last_error is not None and last_error.error_code in ("AI_SERVICE_UNAVAILABLE", "AI_TIMEOUT") and has_next_model:
                break
        if response is not None:
            break

    if last_error is not None:
        raise last_error

    raw_text = _extract_json_text(response)
    cleaned_text = _strip_markdown_fences(raw_text)

    try:
        payload_dict = json.loads(cleaned_text)
        parsed = AnalysisResponse.model_validate(payload_dict)
    except (json.JSONDecodeError, ValidationError) as exc:
        logger.warning("Malformed structured response from Gemini: %s", type(exc).__name__)
        raise AIServiceError(
            "The AI service returned a malformed analysis payload that failed schema validation. Please try again.",
            error_code="INVALID_AI_RESPONSE",
            status_code=502,
        ) from exc

    return _normalize_parsed_response(parsed, mode=validated.mode)


def verify_gemini_api_key(
    api_key: str,
    model_name: str | None = None,
    client_factory: Any = None,
) -> None:
    """Verify a candidate Gemini API key by querying the configured model metadata."""
    clean_key = (api_key or "").strip()
    if not is_valid_api_key_value(clean_key):
        raise AIServiceError(
            "Please enter a valid Google Gemini API key (not a placeholder).",
            error_code="MISSING_API_KEY",
            status_code=400,
        )

    resolved_model = (model_name or Config.GEMINI_MODEL).strip() or "gemini-3.6-flash"
    try:
        client = client_factory(clean_key) if client_factory else genai.Client(api_key=clean_key)
        client.models.get(model=resolved_model)
    except genai_errors.APIError as exc:
        status_code = getattr(exc, "code", None)
        if status_code in (400, 401, 403):
            raise AIServiceError(
                "The Gemini API rejected this key. Double-check your key in Google AI Studio.",
                error_code="API_AUTH_ERROR",
                status_code=400,
            ) from exc
        if status_code == 404:
            raise AIServiceError(
                "Configured GEMINI_MODEL was not found. Check GEMINI_MODEL in .env.",
                error_code="MODEL_NOT_FOUND",
                status_code=400,
            ) from exc
        if status_code == 429:
            raise AIServiceError(
                "Gemini API rate limit reached while verifying the key. Try again in a moment.",
                error_code="RATE_LIMITED",
                status_code=429,
            ) from exc
        raise AIServiceError(
            "Unable to verify the Gemini API key right now.",
            error_code="AI_API_ERROR",
            status_code=502,
        ) from exc
    except Exception as exc:
        raise AIServiceError(
            "Could not reach the Gemini API to verify the key. Check your internet connection.",
            error_code="AI_CONNECTION_ERROR",
            status_code=502,
        ) from exc
