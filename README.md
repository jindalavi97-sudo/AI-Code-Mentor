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
7. **Interactive CodeMirror 6 Editor, Visual Walkthrough & Ask AI Follow-Up**
   - Dark-slate developer workspace featuring **CodeMirror 6** (syntax highlighting for Python, Java, C, C++, and JavaScript, auto-indentation, bracket matching, theme switcher, Find/Replace, and inline red/yellow/blue issue markers that jump directly to verified lines) with automatic fallback to a line-numbered textarea if external modules are unavailable.
   - Interactive **Big O Complexity Chart**, step-by-step **Conceptual Visual Code Walkthrough**, and an **Ask AI About This Code** follow-up mentor chat.
   - Public Vercel deployments disable shared server-side SQLite history and keep saved analyses strictly private in the visitor's own browser (`localStorage`), whereas local desktop instances save analyses to local SQLite (`data/codementor.db`).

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
    PROMPT -->|"google-genai JSON Schema"| LLM["Gemini API (gemini-3.6-flash)"]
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
|   |-- direct_mode.py      # Direct Mode prompt template + untrusted input framing
|   |-- followup_mode.py    # Grounded follow-up mentor prompt template
|   |-- schemas.py          # Pydantic AnalysisResponse & FollowupResponse schemas
|   `-- teacher_mode.py     # Teacher Mode prompt template + untrusted input framing
|-- services/
|   |-- __init__.py
|   |-- ai_service.py       # Gemini API client, time-budgeted retry & fallback logic
|   |-- database.py         # Local SQLite persistence (disabled on public Vercel)
|   |-- languages.py        # Extensible language registry & auto-detect heuristic
|   |-- rate_limiter.py     # Per-IP cooldown, per-minute, and daily quota protection
|   `-- validation.py       # Request validation + prompt-injection delimiter escaping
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
|           |-- editor.js   # CodeMirror 6 integration & verified inline review markers
|           `-- app.js      # Workspace controller, API client, charts, and followup chat
`-- tests/
    |-- __init__.py
    |-- conftest.py         # Isolates tests from local .env keys and data/codementor.db
    |-- test_analysis.py    # Language, complexity, recursion, and prompt-integrity tests
    `-- test_app.py         # Route, privacy, rate-limit, security, and UI contract tests
```

---

## REST API Reference

| Method & Path | Purpose |
|---|---|
| `GET /` | Main AI CodeMentor workspace |
| `GET /privacy` | Privacy Policy page |
| `GET /terms` | Terms and Conditions page |
| `GET /api/health` | Safe runtime status (key configured flag, active model, storage mode, supported languages/modes) |
| `POST /api/analyze` | Validates input, enforces rate limit, queries Gemini, saves locally if enabled, returns structured analysis |
| `POST /api/followup` | Answers follow-up mentor questions grounded in current code and analysis summary |
| `GET /api/history` | Lists recent local SQLite analyses locally; returns empty `browser_local` mode on public Vercel |
| `DELETE /api/history/<id>` | Deletes a local SQLite analysis by ID (`403 SERVER_HISTORY_DISABLED` on public Vercel) |
| `DELETE /api/history` | Clears local SQLite analyses (`403 SERVER_HISTORY_DISABLED` on public Vercel) |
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
| `MAX_FOLLOWUP_QUESTION_LENGTH` | `1000` | Maximum allowed Ask AI follow-up question length |
| `MAX_ANALYSIS_BUDGET_SECONDS` | `48.0` | Total server time budget across Gemini retries/fallbacks |
| `RATE_LIMIT_COOLDOWN_SECONDS` | `3` | Minimum seconds between AI requests from the same client IP |
| `RATE_LIMIT_PER_MINUTE` | `8` | Maximum AI requests per minute per client IP |
| `RATE_LIMIT_DAILY` | `80` | Maximum AI requests per day per client IP |
| `UPSTASH_REDIS_REST_URL` | *(optional)* | Upstash Redis REST URL for shared serverless rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | *(optional)* | Upstash Redis REST token for shared serverless rate limiting |
| `ENABLE_SHARED_SERVER_HISTORY` | *(auto)* | Disabled automatically when `VERCEL` or `VERCEL_ENV` is set |
| `DATABASE_PATH` | `data/codementor.db` | Local SQLite database file path (local desktop usage only) |

---

## Testing & Verification

Run the automated test suite with `pytest`:

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### Automated Test Coverage (33 Tests)

- **Language & Prompt Integrity (`tests/test_analysis.py`):**
  - Clean Python code (`overall_status == "looks_good"`, no fabricated errors)
  - Python syntax error with line citation (`1: ...` prompt format verified)
  - Python logical error detection & Direct Mode prompt structure
  - Java code analysis with Java-specific guidance (`StringBuilder`)
  - C++ recursive function complexity and call-stack space reasoning
  - Nested loops evaluated in context (2D matrix `O(R * C)`) with theoretical complexity disclaimer
  - Auto-detect language heuristic (`cpp`, `java`, `python`, `javascript`) and endpoint integration
- **Routes, Security, Privacy, Rate Limits, Follow-Up & UI (`tests/test_app.py`):**
  - Page routes (`/`, `/privacy`, `/terms`), favicon delivery, clean typography, CodeMirror 6 + workflow UI markup, and static assets (`editor.js`, `app.js`, `style.css`)
  - `/api/health` secret protection (`GEMINI_API_KEY` never leaked)
  - Empty code (`400 EMPTY_CODE`), unsupported language (`400 UNSUPPORTED_LANGUAGE`), oversized code (`400 CODE_TOO_LONG`)
  - Missing or placeholder `GEMINI_API_KEY` (`503 MISSING_API_KEY` without fake mock analysis)
  - Gemini `APIError` mapping (`401` -> `API_AUTH_ERROR`, `404` -> `MODEL_NOT_FOUND`, `429` -> `RATE_LIMITED`)
  - Timeout and request time budget enforcement (`504 AI_TIMEOUT`), malformed AI JSON (`502 INVALID_AI_RESPONSE`), and secret-safe exception handling
  - Prompt-injection boundary framing (`<untrusted_source_code>`, `<untrusted_problem_statement>`, escaped closing tags, and `system_instruction`)
  - Public serverless history isolation (`VERCEL=1` forces `browser_local` mode and `403 SERVER_HISTORY_DISABLED` on deletes)
  - Per-IP cooldown, per-minute, and daily rate limits (in-memory and mocked Upstash Redis pipeline)
  - Local SQLite persistence, single-item delete, clear-all, and localhost `.env` key setup
  - Automatic fallback key rotation, model rotation across 503 overloads, all 5 supported languages, and `/api/followup` context/validation

Note: `pytest` tests isolate the SQLite database and mock the Gemini client via `GEMINI_CLIENT_FACTORY` so they run deterministically offline without consuming quota. Live Gemini calls require valid API credentials and network access.

---

## AI Model Usage, Security & Privacy

- **Configured Model:** Uses `gemini-3.6-flash` by default (with `thinking_budget=0`, ~7 to 12s typical response time, a 22s per-call timeout, 48s server budget cap, and automatic 120s cooldown failover across `gemini-3.8-flash`, `gemini-3.5-flash-lite`, and `gemini-3.1-flash-lite`) via the official `google-genai` SDK with `response_mime_type="application/json"`, `response_schema`, and strict `system_instruction`.
- **Untrusted Input Isolation & No Code Execution:** Submitted code, problem descriptions, and follow-up questions are enclosed inside escaped `<untrusted_*>` delimiters and analyzed strictly as static text. The server never compiles, evaluates, or executes user code.
- **Rate Limiting & Abuse Protection:** AI endpoints enforce per-IP cooldown, per-minute, and daily limits using SHA-256 hashed IP identifiers via Upstash Redis REST (when configured) with in-memory fallback.
- **Secret Protection:** `GEMINI_API_KEY`, `GEMINI_FALLBACK_API_KEY`, and `UPSTASH_REDIS_REST_TOKEN` stay exclusively on the backend. `.env` and `data/` are excluded via `.gitignore`, and logs omit raw code and secrets.
- **Public vs. Local History Transparency:** On public Vercel deployments, shared server-side SQLite history is disabled so no visitor can ever view or delete another visitor's code. Optional history stays strictly inside each visitor's own browser (`localStorage`), as documented in `/privacy`.

---

## Documented Failure Cases & Limitations

1. **Missing or Placeholder API Key (`503 MISSING_API_KEY`):**
   - When `GEMINI_API_KEY` is empty or left as `your_gemini_api_key_here`, `/api/analyze` returns HTTP `503` with setup instructions instead of fabricating a mock AI response.
2. **Upstream Transient Overloads (`503 AI_SERVICE_UNAVAILABLE`) & Timeout Budget (`504 AI_TIMEOUT`):**
   - If Gemini is overloaded or approaches the 48s total server budget, the backend rotates across configured fallback models and returns a clean JSON error instead of crashing with a Vercel gateway timeout.
3. **Static Text Analysis Boundaries:**
   - Without compiling or executing code, the mentor and Visual Code Walkthrough rely on conceptual static analysis rather than live execution traces or hardware benchmarks.
4. **CDN CodeMirror Fallback:**
   - CodeMirror 6 loads as browser ES modules from `esm.sh`; if offline or blocked by a strict network firewall, the editor automatically falls back to the built-in line-numbered textarea.
5. **Distributed Rate Limiting Without Upstash:**
   - If `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are unset on Vercel, per-IP limits apply per warm serverless instance rather than globally across all edge containers.

---

## Future Improvements

- Downloadable Markdown/PDF export for individual mentoring reports.
- Optional offline syntax-highlighting tokenizer for the code editor.
- Additional language specs in `services/languages.py` (for example, TypeScript, Go, Rust).

---

## Credits & Development Transparency

- All application modules, Flask routes, SQLite persistence layer, Pydantic schemas, prompt templates, frontend templates/CSS/JS, and automated tests in this repository were developed for the AI OpenBuild hackathon prototype.
- Built with open-source Python packages: `Flask`, `google-genai`, `Pydantic`, `python-dotenv`, and `pytest`.
