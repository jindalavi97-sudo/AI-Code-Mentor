"""Input validation helpers for AI CodeMentor API requests."""

from dataclasses import dataclass

from config import Config
from services.languages import is_valid_language_selection


class RequestValidationError(Exception):
    """Raised when user input fails validation rules."""

    def __init__(self, message: str, error_code: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.error_code = error_code
        self.status_code = status_code


@dataclass(frozen=True)
class ValidatedAnalysisInput:
    """Sanitized and validated request payload."""

    code: str
    language: str
    mode: str
    problem_statement: str


def validate_analysis_request(
    payload: object,
    max_code_length: int | None = None,
    max_problem_length: int | None = None,
) -> ValidatedAnalysisInput:
    """Validate incoming JSON payload for /api/analyze.

    Checks payload type, non-empty code, maximum length limits,
    supported language selection, and valid analysis mode.
    """
    resolved_max_code = Config.MAX_CODE_LENGTH if max_code_length is None else max_code_length
    resolved_max_problem = Config.MAX_PROBLEM_LENGTH if max_problem_length is None else max_problem_length

    if not isinstance(payload, dict):
        raise RequestValidationError(
            "Request body must be a JSON object.",
            error_code="INVALID_PAYLOAD",
            status_code=400,
        )

    raw_code = payload.get("code")
    if not isinstance(raw_code, str) or not raw_code.strip():
        raise RequestValidationError(
            "Please enter source code to analyze. Empty submissions cannot be analyzed.",
            error_code="EMPTY_CODE",
            status_code=400,
        )

    if len(raw_code) > resolved_max_code:
        raise RequestValidationError(
            f"Submitted code exceeds the {resolved_max_code} character limit "
            f"(received {len(raw_code)} characters). Please shorten the snippet.",
            error_code="CODE_TOO_LONG",
            status_code=400,
        )

    raw_language = payload.get("language", "python")
    if not isinstance(raw_language, str) or not is_valid_language_selection(raw_language):
        raise RequestValidationError(
            "Selected programming language is not supported. Choose Python, Java, C, C++, JavaScript, or Auto-detect.",
            error_code="UNSUPPORTED_LANGUAGE",
            status_code=400,
        )
    language = raw_language.strip().lower()

    raw_mode = payload.get("mode", "teacher")
    if not isinstance(raw_mode, str) or raw_mode.strip().lower() not in Config.SUPPORTED_MODES:
        raise RequestValidationError(
            "Analysis mode must be 'teacher' or 'direct'.",
            error_code="INVALID_MODE",
            status_code=400,
        )
    mode = raw_mode.strip().lower()

    raw_problem = payload.get("problem_statement", "")
    if raw_problem is None:
        raw_problem = ""
    if not isinstance(raw_problem, str):
        raise RequestValidationError(
            "Problem statement must be text.",
            error_code="INVALID_PROBLEM_STATEMENT",
            status_code=400,
        )
    problem_statement = raw_problem.strip()
    if len(problem_statement) > resolved_max_problem:
        raise RequestValidationError(
            f"Problem statement exceeds the {resolved_max_problem} character limit.",
            error_code="PROBLEM_TOO_LONG",
            status_code=400,
        )

    return ValidatedAnalysisInput(
        code=raw_code,
        language=language,
        mode=mode,
        problem_statement=problem_statement,
    )
