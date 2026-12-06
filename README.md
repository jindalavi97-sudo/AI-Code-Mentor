# AI CodeMentor

**Tagline:** "Don't just fix code. Understand it, review it, and optimize it."

AI CodeMentor is an educational web application built for the AI OpenBuild hackathon. It helps beginner programmers, college DSA students, and interview candidates understand unfamiliar code, develop step-by-step algorithmic thinking, review mistakes, analyze theoretical Big O complexity, and evaluate behavior-preserving optimizations.

---

## Problem Statement

When learners paste buggy or unfamiliar code into generic AI chat tools, they often receive a corrected code block immediately without learning how to diagnose the problem, why the original logic failed, or what complexity trade-offs exist. Over time, this creates dependency rather than engineering skill.

## Inspiration

AI CodeMentor is designed around how an experienced programming mentor teaches: understand the problem and constraints first, decompose the logic, inspect edge cases and bugs honestly, reason about time and space costs, and only then compare improved implementations.

---

## Implemented Features

1. **AI Code Understanding**
   - Explains detected programming language, apparent purpose, comparison with optional user-provided problem statements, key functions/variables, step-by-step execution, expected output (when determinable), and explicit assumptions.
   - Instructed never to invent an unstated problem goal if the user did not provide one.
2. **AI Thinking Assistant**
   - Walks through problem understanding, inputs, expected outputs, subtask breakdown, relevant concepts, algorithm/data structure selection, logical reasoning, and edge cases before presenting improved code.
3. **Intelligent Code Review**
   - Checks for syntax errors, logical errors, runtime risks, unnecessary operations, duplicate code, unused variables, naming issues, readability problems, edge cases, and security concerns.
   - Cites line numbers when reliably available and reports cleanly when no errors are found.
4. **Time and Space Complexity Analyzer**
   - Provides best-case, average-case, and worst-case Big O time complexity alongside auxiliary space and input space estimates.
   - Evaluates nested loops in context and explicitly distinguishes theoretical Big O estimates from measured runtime benchmarks.
5. **AI Code Optimizer**
   - Presents original vs. improved code side-by-side, itemized changes, complexity comparisons, memory/performance trade-offs, and readability notes.
   - Preserves intended behavior and avoids unnecessary changes when the original code is already reasonable.
6. **Learning Assistant**
   - Generates key takeaways, important concepts, common mistakes to avoid, further study topics, and 2 to 3 interactive practice questions with toggleable hints and guided answers.
7. **Two Analysis Modes**
   - **Teacher Mode (Default):** Orders output pedagogically from problem understanding and thinking steps through explanation, review, complexity, optimization suggestions, improved code, and learning summary.
   - **Direct Mode:** Orders output concisely for experienced developers (Summary, Detected Issues, Complexity, Optimization Suggestions, Improved Code).
8. **Multi-Language Support**
   - Supports **Python, Java, C, C++, JavaScript**, and **Auto-detect** via an extensible language registry in `services/languages.py`.
9. **Web Interface, How to Use Guide & Legal Pages**
   - Responsive dark-mode workspace with Dashboard, Code Analyzer (line-numbered editor, Paste/Clear controls, sample snippets), Code Review, Complexity Analysis, Code Optimization, Learning Center, How to Use, About, Privacy Policy (`/privacy`), and Terms and Conditions (`/terms`).
   - Built-in localhost API key connection panel that verifies and writes `GEMINI_API_KEY` to `.env`.
   - Local SQLite database persistence (`data/codementor.db`) via `services/database.py` with `GET /api/history`, `DELETE /api/history/<id>`, and `DELETE /api/history`.

---

## Technology Stack

- **Backend:** Python 3, Flask (`app.py`, `config.py`), SQLite (`services/database.py`)
- **Validation & Schemas:** Pydantic (`prompts/schemas.py`, `services/validation.py`)
- **AI Integration:** Google Gemini API via the official `google-genai` Python SDK (`services/ai_service.py`)
- **Frontend:** HTML5 (Jinja2 templates), CSS3, Vanilla JavaScript
- **Testing:** `pytest` (`tests/test_app.py`, `tests/test_analysis.py`)

---

## Architecture

1. The browser sends `POST /api/analyze` with `{ code, language, mode, problem_statement }`.
2. `services/validation.py` validates non-empty code, character limits (`MAX_CODE_LENGTH`, `MAX_PROBLEM_LENGTH`), supported language selection, and analysis mode.
3. `services/ai_service.py` selects either `prompts/teacher_mode.py` or `prompts/direct_mode.py`, formats numbered lines for accurate issue citations, and calls the Gemini API using `google-genai` with `response_mime_type="application/json"` and `response_schema=AnalysisResponse`.
4. Pydantic validates the returned JSON payload, `services/database.py` stores the analysis in local SQLite (`data/codementor.db`), and Flask returns the structured response to the frontend.
5. `static/js/app.js` renders the structured response according to the active mode and updates dedicated inspection views.

```text
AI CodeMentor/
|-- app.py
|-- config.py
|-- requirements.txt
|-- .env.example
|-- .gitignore
|-- README.md
|-- prompts/
|   |-- __init__.py
|   |-- direct_mode.py
|   |-- schemas.py
|   `-- teacher_mode.py
|-- services/
|   |-- __init__.py
|   |-- ai_service.py
|   |-- database.py
|   |-- languages.py
|   `-- validation.py
|-- templates/
|   |-- index.html
|   |-- privacy.html
|   |-- terms.html
|   |-- 404.html
|   `-- 500.html
|-- static/
|   |-- favicon.svg
|   |-- css/
|   |   `-- style.css
|   `-- js/
|       `-- app.js
`-- tests/
    |-- __init__.py
    |-- conftest.py
    |-- test_app.py
    `-- test_analysis.py
```

---

## Installation & Running on Windows (VS Code)

### Prerequisites

- Python 3.11+ installed on Windows
- A Google Gemini API key (obtainable from Google AI Studio)

### Setup Steps

1. Open the `AI CodeMentor` folder in VS Code and open a PowerShell terminal.
2. Create and activate a virtual environment:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
3. Install dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
4. Configure environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   Open `.env` and replace `your_gemini_api_key_here` with your actual `GEMINI_API_KEY`:
   ```env
   GEMINI_API_KEY=your_actual_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   FLASK_ENV=development
   FLASK_DEBUG=0
   PORT=5000
   MAX_CODE_LENGTH=20000
   ```
5. Start the application:
   ```powershell
   python app.py
   ```
6. Open `http://127.0.0.1:5000` in your browser.

---

## Testing Instructions

Run the automated test suite using `pytest`:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### What Is Tested

The automated test suite (`tests/test_app.py` and `tests/test_analysis.py`) includes 16 tests covering:
- Clean Python code (verifying no fabricated bugs)
- Python syntax error detection with line number citation
- Python logical error detection and Direct Mode prompt selection
- Java code analysis with Java-specific review context
- C++ recursive function complexity and call-stack space reasoning
- Nested loops evaluated in context (2D matrix traversal) plus theoretical complexity disclaimer
- Auto-detect language heuristic and endpoint handling
- Empty code rejection (`400 EMPTY_CODE`)
- Unsupported language rejection (`400 UNSUPPORTED_LANGUAGE`)
- Overly long code rejection (`400 CODE_TOO_LONG`)
- Missing `GEMINI_API_KEY` handling (`503 MISSING_API_KEY`, confirming no fake mock output is returned)
- Malformed Gemini JSON response handling (`502 INVALID_AI_RESPONSE`)
- Secret-safe API error handling (verifying the API key is never leaked in responses)
- HTML routes (`/`, `/privacy`, `/terms`), favicon delivery, and JSON 404 handling

Note: Automated unit tests use a mocked Gemini client factory so they run deterministically offline without consuming API quota. Live Gemini responses require a valid `GEMINI_API_KEY` and internet access.

---

## AI Model Usage & Security

- **Model:** Configured via `GEMINI_MODEL` (default: `gemini-3.5-flash-lite`) using the official `google-genai` SDK.
- **No Code Execution:** User-submitted code is analyzed strictly as static text via the Gemini API. The backend does not compile, evaluate, or execute submitted snippets.
- **Secret Protection:** `GEMINI_API_KEY` is read exclusively on the backend from environment variables, `.env` is ignored by Git, and error handlers strip internal exception details.

---

## Documented Failure Case & Limitations

1. **Missing or Invalid API Key (`MISSING_API_KEY` / `API_AUTH_ERROR`):**
   - If `.env` is not configured with a valid `GEMINI_API_KEY`, clicking "Analyze Code" returns HTTP 503 with explicit `.env` setup instructions rather than pretending a canned template is a real AI analysis.
2. **Static Text Analysis Boundaries:**
   - Because AI CodeMentor does not run a compiler or sandboxed runtime, it cannot verify runtime outputs on private datasets, project-wide imports across external files, or real-world execution timings.
3. **Language Test Coverage Scope:**
   - Python, Java, and C++ payloads are explicitly exercised in `tests/test_analysis.py` using mocked Gemini responses. C and JavaScript are configured in `services/languages.py` and the UI dropdown, and JavaScript heuristic detection is covered, while full end-to-end live Gemini runs require a live API key.

---

## Future Improvements

- Optional user-managed syntax highlighting with a dedicated offline parser bundle.
- Export analysis reports as downloadable Markdown files.
- Support for multi-file snippet comparison and additional languages via `services/languages.py`.

---

## Attribution & Development Transparency

- Application code, Flask backend, Pydantic schemas, prompt modules, frontend templates/CSS/JS, and automated tests were created in this workspace for the AI OpenBuild hackathon prototype.
- Built on open-source Python libraries (`Flask`, `google-genai`, `Pydantic`, `python-dotenv`, `pytest`).
