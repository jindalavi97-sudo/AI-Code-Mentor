# AI CodeMentor

**Tagline:** "Don't just fix code. Understand it, review it, and optimize it."

AI CodeMentor is an educational web application built for the AI OpenBuild hackathon. Designed for beginner programming students, college DSA learners, interview candidates, and working developers, it teaches problem-solving reasoning alongside code review, theoretical complexity analysis, and behavior-preserving optimization.

---

## Table of Contents

1. [Problem Statement & Inspiration](#problem-statement--inspiration)
2. [Core Features](#core-features)
3. [Teacher Mode vs. Direct Mode](#teacher-mode-vs-direct-mode)
4. [Supported Programming Languages](#supported-programming-languages)
5. [Technology Stack & Architecture](#technology-stack--architecture)
6. [REST API Reference](#rest-api-reference)
7. [Installation & Windows Setup (VS Code)](#installation--windows-setup-vs-code)
8. [Environment Variables](#environment-variables)
9. [Testing & Verification](#testing--verification)
10. [AI Model Usage, Security & Privacy](#ai-model-usage-security--privacy)
11. [Documented Failure Cases & Limitations](#documented-failure-cases--limitations)
12. [Future Improvements](#future-improvements)
13. [Credits & Development Transparency](#credits--development-transparency)

---

## Problem Statement & Inspiration

When learners paste buggy or unfamiliar code into generic AI chat interfaces, they typically receive a corrected code block immediately without learning how to break down the problem, why the original logic failed, or what time and space trade-offs exist. Over time, that creates dependency rather than engineering judgment.

AI CodeMentor models the workflow of a human programming mentor: clarify what the code is doing, reason through inputs, outputs, subtasks, and edge cases first, inspect mistakes honestly without inventing bugs, estimate Big O complexity, and compare behavior-preserving improvements.

---

## Core Features

1. **AI Code Understanding**
   - Identifies the programming language, summarizes what the code does, separates apparent behavior from any optional user-provided problem statement, lists key functions/variables, walks through execution step by step, notes expected output when determinable, and states explicit assumptions.
   - Instructed never to invent an unstated problem goal when the user omits a problem statement.
2. **AI Thinking Assistant**
   - Walks through problem understanding, inputs, expected outputs, subtask decomposition, relevant programming concepts, algorithm/data structure selection, logical reasoning, and edge cases before presenting improved code.
3. **Intelligent Code Review**
   - Inspects for syntax errors, logical errors, runtime risks, unnecessary operations, duplicate code, unused variables, naming problems, readability issues, edge cases, and security concerns.
   - Cites line numbers when reliably available (`1: ...` line-numbered prompts) and explicitly reports when submitted code appears sound without inventing errors.
4. **Time and Space Complexity Analyzer**
   - Reports best-case, average-case, and worst-case Big O time complexity along with auxiliary space and input space.
   - Evaluates nested loops in context (rather than flagging every nested loop automatically) and clearly separates theoretical asymptotic estimates from measured runtime benchmarks.
5. **AI Code Optimizer**
   - Displays original and improved code side-by-side with copy buttons, itemized changes, why each change matters, original vs. improved complexity, memory/performance trade-offs, and readability notes.
   - Preserves intended behavior and avoids unnecessary rewrites when the original implementation is already appropriate.
6. **Learning Assistant**
   - Summarizes key takeaways, core concepts, common mistakes to avoid, suggested further study topics, and 2 to 3 practice questions with toggleable hints and guided answers.
7. **Full Workspace, Built-in Guide & Legal Pages**
   - Dark-slate developer workspace featuring **Dashboard**, **Code Analyzer** (line-numbered editor, Tab indentation, Paste/Clear controls, 5 built-in sample snippets), **Code Review**, **Complexity Analysis**, **Code Optimization**, **Learning Center**, **How to Use**, and **About**, plus dedicated **Privacy Policy** (`/privacy`) and **Terms and Conditions** (`/terms`) pages.
   - Local SQLite persistence (`data/codementor.db`) for revisiting, deleting, or clearing past analyses.

---

## Teacher Mode vs. Direct Mode

| Order | Teacher Mode (Default) | Direct Mode |
|---|---|---|
| 1 | Understand the problem (inputs, outputs, subtasks) | Code summary & key components |
| 2 | How to think about the solution (concepts, approach, edge cases) | Detected review issues & fixes |
| 3 | Explain what the submitted code does | Time & space complexity analysis |
| 4 | Identify mistakes & review issues | Optimization suggestions & trade-offs |
| 5 | Analyze time & space complexity | Improved code comparison |
| 6 | Suggest improvements & trade-offs | *(Thinking & Learning available in secondary tab)* |
| 7 | Show improved code comparison | |
| 8 | Explain what you learned & practice questions | |

---

## Supported Programming Languages

Languages are registered in `services/languages.py` (`SUPPORTED_LANGUAGES`) so additional languages can be added cleanly without changing core routes or frontend logic:

- **Python** (`.py`, explicitly covered in automated test suite)
- **Java** (`.java`, explicitly covered in automated test suite)
- **C++** (`.cpp`, explicitly covered in automated test suite)
- **C** (`.c`, supported via registry and UI)
- **JavaScript** (`.js`, supported via registry, UI, and heuristic detection)
- **Auto-detect** (`auto`, lightweight structural hint verified by Gemini)

---

## Technology Stack & Architecture

- **Backend:** Python 3, Flask (`app.py`, `config.py`), SQLite (`services/database.py`)
- **Validation & Schemas:** Pydantic (`prompts/schemas.py`, `services/validation.py`)
- **AI Integration:** Official Google Gen AI Python SDK (`google-genai`) via `services/ai_service.py`
- **Frontend:** Semantic HTML5 (Jinja2 templates), CSS3, Vanilla JavaScript
- **Testing:** `pytest` (`tests/conftest.py`, `tests/test_app.py`, `tests/test_analysis.py`)

```mermaid
flowchart LR
    UI["Browser UI (index.html / app.js)"] -->|"POST /api/analyze"| API["Flask API (app.py)"]
    API --> VAL["Input Validation (validation.py)"]
    VAL --> PROMPT["Prompt Builder (teacher_mode.py / direct_mode.py)"]
    PROMPT -->|"google-genai JSON Schema"| LLM["Gemini API (gemini-3.5-flash-lite)"]
    LLM --> SCHEMA["Pydantic Verification (schemas.py)"]
    SCHEMA --> DB["SQLite Storage (database.py)"]
    DB --> UI
```

### Project Directory Layout

```text
AI CodeMentor/
|-- app.py                  # Flask application factory, HTML routes, REST API endpoints
|-- config.py               # Environment config, live .env loader, key validation helpers
|-- requirements.txt        # Python dependencies
|-- .env.example            # Example environment configuration template
|-- .gitignore              # Excludes .env, .venv, data/, __pycache__, .pytest_cache
|-- README.md               # Project documentation
|-- prompts/
|   |-- __init__.py
|   |-- direct_mode.py      # Direct Mode prompt template + line numbering
|   |-- schemas.py          # Pydantic AnalysisResponse schema
|   `-- teacher_mode.py     # Teacher Mode prompt template + line numbering
|-- services/
|   |-- __init__.py
|   |-- ai_service.py       # Gemini API client, retry & fallback logic, schema checks
|   |-- database.py         # SQLite persistence (data/codementor.db)
|   |-- languages.py        # Extensible language registry & auto-detect heuristic
|   `-- validation.py       # Request validation (empty, length, mode, language)
|-- templates/
|   |-- index.html          # Main 8-section workspace template
|   |-- privacy.html        # Privacy Policy page (/privacy)
|   |-- terms.html          # Terms and Conditions page (/terms)
|   |-- 404.html            # Not Found error page
|   `-- 500.html            # Server Error page
|-- public/
|   `-- static/
|       |-- favicon.svg     # SVG site favicon
|       |-- css/
|       |   `-- style.css   # Dark-slate UI styles
|       `-- js/
|           `-- app.js      # Line-numbered editor, API client, results renderer
`-- tests/
    |-- __init__.py
    |-- conftest.py         # Isolates tests from local .env keys and data/codementor.db
    |-- test_analysis.py    # Language, complexity, recursion, and prompt-integrity tests
    `-- test_app.py         # Route, validation, SQLite, API key setup, and retry tests
```

---

## REST API Reference

| Method & Path | Purpose |
|---|---|
| `GET /` | Main AI CodeMentor workspace |
| `GET /privacy` | Privacy Policy page |
| `GET /terms` | Terms and Conditions page |
| `GET /api/health` | Safe runtime status (key configured flag, active model, supported languages/modes) |
| `POST /api/analyze` | Validates `{ code, language, mode, problem_statement }`, queries Gemini, saves to SQLite, returns structured analysis |
| `GET /api/history` | Lists recent saved analyses from SQLite (`data/codementor.db`) |
| `DELETE /api/history/<id>` | Deletes a single saved analysis by row ID |
| `DELETE /api/history` | Clears all saved analyses from SQLite |
| `POST /api/settings/api-key` | Localhost-only helper (`127.0.0.1` / `::1`) that verifies a Gemini key and writes it to `.env` |

---

## Installation & Windows Setup (VS Code)

### Prerequisites

- Python 3.11+ installed on Windows
- A Google Gemini API key from Google AI Studio (`https://aistudio.google.com/apikey`)

### Setup Steps

1. Clone the repository and open the `AI CodeMentor` folder in VS Code:
   ```powershell
   git clone https://github.com/jindalavi97-sudo/AI-Code-Mentor.git
   cd AI-Code-Mentor
   ```
2. Create and activate a virtual environment:
   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```
3. Install dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
4. Create your `.env` file from `.env.example`:
   ```powershell
   Copy-Item .env.example .env
   ```
   Set `GEMINI_API_KEY` inside `.env` (or paste it into the **Connect Your Google Gemini API Key** panel in the UI after starting the server).
5. Run the Flask server:
   ```powershell
   python app.py
   ```
6. Open `http://127.0.0.1:5000` in your browser.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | *(required)* | Primary Google Gemini API key (read server-side from `.env` or environment) |
| `GEMINI_FALLBACK_API_KEY` | *(optional)* | Secondary key used automatically if the primary key hits `429` or `401`/`403`, or after a transient `503` retry |
| `GEMINI_MODEL` | `gemini-3.6-flash` | Gemini model ID passed to `google-genai` |
| `FLASK_ENV` | `development` | Flask environment mode |
| `FLASK_DEBUG` | `0` | Set to `1` only for local debugging |
| `PORT` | `5000` | Local HTTP port |
| `MAX_CODE_LENGTH` | `20000` | Maximum allowed source code length in characters |
| `MAX_PROBLEM_LENGTH` | `3000` | Maximum allowed optional problem statement length |
| `DATABASE_PATH` | `data/codementor.db` | Local SQLite database file path |

---

## Testing & Verification

Run the automated test suite with `pytest`:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### Automated Test Coverage (22 Tests)

- **Language & Prompt Integrity (`tests/test_analysis.py`):**
  - Clean Python code (`overall_status == "looks_good"`, no fabricated errors)
  - Python syntax error with line citation (`1: ...` prompt format verified)
  - Python logical error detection & Direct Mode prompt structure
  - Java code analysis with Java-specific guidance (`StringBuilder`)
  - C++ recursive function complexity and call-stack space reasoning
  - Nested loops evaluated in context (2D matrix `O(R * C)`) with theoretical complexity disclaimer
  - Auto-detect language heuristic (`cpp`, `java`, `python`, `javascript`) and endpoint integration
- **Routes, Validation, SQLite & Error Handling (`tests/test_app.py`):**
  - Page routes (`/`, `/privacy`, `/terms`), favicon delivery, clean typography, and strict UI rules
  - `/api/health` secret protection (`GEMINI_API_KEY` never leaked)
  - Empty code (`400 EMPTY_CODE`), unsupported language (`400 UNSUPPORTED_LANGUAGE`), oversized code (`400 CODE_TOO_LONG`)
  - Missing or placeholder `GEMINI_API_KEY` (`503 MISSING_API_KEY` without fake mock analysis)
  - Gemini `APIError` mapping (`401` -> `API_AUTH_ERROR`, `404` -> `MODEL_NOT_FOUND`, `429` -> `RATE_LIMITED`)
  - Malformed AI JSON (`502 INVALID_AI_RESPONSE`) and secret-safe exception handling
  - JSON `404` for unknown `/api/...` routes
  - SQLite persistence, single-item delete, and clear-all (`GET` / `DELETE /api/history`)
  - Localhost API key verification & `.env` write (`POST /api/settings/api-key`) without echoing secrets
  - Automatic fallback key rotation on `429` rate limit and transient `503` retry recovery

Note: `pytest` tests isolate the SQLite database and mock the Gemini client via `GEMINI_CLIENT_FACTORY` so they run deterministically offline without consuming quota. Live Gemini calls require valid API credentials and network access.

---

## AI Model Usage, Security & Privacy

- **Configured Model:** Uses `gemini-3.6-flash` by default (with `thinking_budget=0`, ~7 to 12s typical response time, a 22s per-call timeout, and automatic 120s cooldown failover across `gemini-3.5-flash`, `gemini-3.5-flash-lite`, and `gemini-3.1-flash-lite`) via the official `google-genai` SDK with `response_mime_type="application/json"` and `response_schema=AnalysisResponse`.
- **No Code Execution:** Submitted source code is analyzed strictly as static text. The server never compiles, evaluates, or executes user code.
- **Secret Protection:** `GEMINI_API_KEY` and `GEMINI_FALLBACK_API_KEY` stay exclusively on the backend. `.env` and `data/` are excluded via `.gitignore`, and error handlers strip raw exceptions.
- **Local Storage Transparency:** Recent analyses are saved in local SQLite (`data/codementor.db`) and can be deleted individually or cleared completely from the Dashboard, as documented in `/privacy`.

---

## Documented Failure Cases & Limitations

1. **Missing or Placeholder API Key (`503 MISSING_API_KEY`):**
   - When `GEMINI_API_KEY` is empty or left as `your_gemini_api_key_here`, `/api/analyze` returns HTTP `503` with setup instructions instead of fabricating a mock AI response.
2. **Upstream Transient Overloads (`503 AI_SERVICE_UNAVAILABLE`):**
   - If the Gemini endpoint returns a transient `503` overload, the service automatically retries once and checks any configured `GEMINI_FALLBACK_API_KEY`, returning a clear retry message if all attempts remain overloaded.
3. **Static Text Analysis Boundaries:**
   - Without compiling or executing code, the mentor cannot verify runtime behavior against external project files, private datasets, or measured hardware timings.
4. **Test Coverage Scope:**
   - Automated unit tests directly cover Python, Java, and C++ payloads using mocked Gemini outputs, while C and JavaScript are configured via `services/languages.py` and verified through UI/language registration and heuristic checks.

---

## Future Improvements

- Downloadable Markdown/PDF export for individual mentoring reports.
- Optional offline syntax-highlighting tokenizer for the code editor.
- Additional language specs in `services/languages.py` (for example, TypeScript, Go, Rust).

---

## Credits & Development Transparency

- All application modules, Flask routes, SQLite persistence layer, Pydantic schemas, prompt templates, frontend templates/CSS/JS, and automated tests in this repository were developed for the AI OpenBuild hackathon prototype.
- Built with open-source Python packages: `Flask`, `google-genai`, `Pydantic`, `python-dotenv`, and `pytest`.
