"""Language registry and language-specific analysis instructions.

Designed as an extensible dictionary so new languages can be added cleanly
without rewriting core application logic.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class LanguageSpec:
    """Metadata and analysis guidance for a supported programming language."""

    key: str
    display_name: str
    file_extension: str
    analysis_notes: str
    tested_in_suite: bool


SUPPORTED_LANGUAGES: dict[str, LanguageSpec] = {
    "python": LanguageSpec(
        key="python",
        display_name="Python",
        file_extension=".py",
        analysis_notes=(
            "Check indentation, dynamic typing assumptions, mutable default arguments, "
            "list/dict slicing costs, Python built-in complexities (e.g., list.pop(0) O(n) vs "
            "collections.deque.popleft O(1), set/dict average O(1) lookup), and PEP 8 readability."
        ),
        tested_in_suite=True,
    ),
    "java": LanguageSpec(
        key="java",
        display_name="Java",
        file_extension=".java",
        analysis_notes=(
            "Check class/method structure, static typing, NullPointerException risks, "
            "String concatenation in loops vs StringBuilder, ArrayList vs LinkedList costs, "
            "integer overflow, and standard Java naming conventions."
        ),
        tested_in_suite=True,
    ),
    "c": LanguageSpec(
        key="c",
        display_name="C",
        file_extension=".c",
        analysis_notes=(
            "Check pointer safety, uninitialized variables, buffer bounds, memory allocation "
            "and free() pairing, off-by-one array indexing, return values, and undefined behavior."
        ),
        tested_in_suite=False,
    ),
    "cpp": LanguageSpec(
        key="cpp",
        display_name="C++",
        file_extension=".cpp",
        analysis_notes=(
            "Check STL container complexity (vector, unordered_map vs map), pass-by-value vs "
            "const reference copies, out-of-bounds indexing, integer overflow, memory management, "
            "and uninitialized variables."
        ),
        tested_in_suite=True,
    ),
    "javascript": LanguageSpec(
        key="javascript",
        display_name="JavaScript",
        file_extension=".js",
        analysis_notes=(
            "Check strict equality (=== vs ==), var/let/const scoping, async/await error handling, "
            "Array methods (shift/unshift O(n) vs push/pop O(1)), Map/Set usage, and undefined/null checks."
        ),
        tested_in_suite=False,
    ),
}

AUTO_DETECT_KEY = "auto"


def is_valid_language_selection(language: str) -> bool:
    """Return True if the selected language key is supported or 'auto'."""
    normalized = (language or "").strip().lower()
    return normalized == AUTO_DETECT_KEY or normalized in SUPPORTED_LANGUAGES


def get_language_spec(language: str) -> LanguageSpec | None:
    """Return the LanguageSpec for a normalized language key, or None for auto/unknown."""
    normalized = (language or "").strip().lower()
    return SUPPORTED_LANGUAGES.get(normalized)


def get_supported_languages_payload() -> list[dict]:
    """Return serializable metadata for all supported languages."""
    return [
        {
            "key": spec.key,
            "display_name": spec.display_name,
            "file_extension": spec.file_extension,
            "tested_in_suite": spec.tested_in_suite,
        }
        for spec in SUPPORTED_LANGUAGES.values()
    ]


def detect_language_heuristic(code: str) -> str | None:
    """Provide a lightweight fallback hint when auto-detection is requested.

    The AI model performs the primary detection; this helper provides quick
    structural signals to guide the prompt without claiming certainty.
    """
    text = code.strip()
    if not text:
        return None
    if "#include <iostream>" in text or "std::" in text or "cout <<" in text:
        return "cpp"
    if "#include <stdio.h>" in text or "printf(" in text or "malloc(" in text:
        return "c"
    if "public static void main" in text or "System.out.println" in text:
        return "java"
    if "console.log(" in text or "=>" in text or "const " in text or "let " in text:
        return "javascript"
    if "def " in text or "elif " in text or ("import " in text and ";" not in text):
        return "python"
    return None
