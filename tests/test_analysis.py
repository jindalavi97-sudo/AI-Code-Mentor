"""Scenario-level tests for Python, Java, C++, complexity, recursion, and prompt integrity."""

import json

from app import create_app
from services.languages import detect_language_heuristic
from tests.test_app import make_fake_client_factory, make_valid_analysis_dict


def test_correct_python_code_no_invented_errors():
    payload = make_valid_analysis_dict(
        mode="teacher",
        detected_language="Python",
        overall_status="looks_good",
        issues=[],
        optimization_available=False,
        improved_code="def add(a, b):\n    return a + b",
        worst_case_time="O(1)",
        auxiliary_space="O(1)",
        explanation="Performs a single arithmetic addition in constant time.",
    )
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={
            "code": "def add(a, b):\n    return a + b",
            "language": "python",
            "mode": "teacher",
        },
    )
    assert res.status_code == 200
    data = res.get_json()["analysis"]
    assert data["code_review"]["overall_status"] == "looks_good"
    assert data["code_review"]["issues"] == []
    assert data["optimization"]["optimization_available"] is False


def test_python_syntax_error_reported_with_line_number():
    payload = make_valid_analysis_dict(
        mode="teacher",
        detected_language="Python",
        overall_status="issues_found",
        issues=[
            {
                "category": "Syntax Error",
                "severity": "high",
                "title": "Missing colon after function definition",
                "line_reference": "Line 1",
                "why_it_is_a_problem": "Python requires a colon at the end of a def header.",
                "how_to_fix": "Add ':' at the end of line 1.",
                "corrected_example": "def greet(name):",
            }
        ],
        optimization_available=True,
        improved_code="def greet(name):\n    print('Hello', name)",
    )
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={
            "code": "def greet(name)\n    print('Hello', name)",
            "language": "python",
            "mode": "teacher",
        },
    )
    assert res.status_code == 200
    issues = res.get_json()["analysis"]["code_review"]["issues"]
    assert len(issues) == 1
    assert issues[0]["category"] == "Syntax Error"
    assert issues[0]["line_reference"] == "Line 1"
    # Verify numbered lines were sent in the prompt to Gemini
    sent_prompt = factory.calls[0]["contents"]
    assert "1: def greet(name)" in sent_prompt


def test_logical_error_detection_and_direct_mode():
    payload = make_valid_analysis_dict(
        mode="direct",
        detected_language="Python",
        overall_status="issues_found",
        issues=[
            {
                "category": "Logical Error",
                "severity": "high",
                "title": "Division by zero on empty list",
                "line_reference": "Line 5",
                "why_it_is_a_problem": "Calling len(numbers) when numbers is empty raises ZeroDivisionError.",
                "how_to_fix": "Guard against empty input before dividing.",
                "corrected_example": "if not numbers:\n    return 0.0",
            }
        ],
        optimization_available=True,
        improved_code="def avg(numbers):\n    if not numbers:\n        return 0.0\n    return sum(numbers) / len(numbers)",
    )
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={
            "code": "def avg(numbers):\n    total = 0\n    for n in numbers:\n        total += n\n    return total / len(numbers)",
            "language": "python",
            "mode": "direct",
            "problem_statement": "Return average or 0.0 for empty lists.",
        },
    )
    assert res.status_code == 200
    analysis = res.get_json()["analysis"]
    assert analysis["mode"] == "direct"
    assert analysis["code_review"]["issues"][0]["category"] == "Logical Error"
    assert "DIRECT MODE" in factory.calls[0]["contents"]


def test_java_code_analysis_includes_java_context():
    payload = make_valid_analysis_dict(
        mode="teacher",
        detected_language="Java",
        overall_status="issues_found",
        issues=[
            {
                "category": "Unnecessary Operation",
                "severity": "medium",
                "title": "String concatenation inside a loop",
                "line_reference": "Line 5",
                "why_it_is_a_problem": "Repeated String concatenation allocates new String objects each iteration.",
                "how_to_fix": "Use StringBuilder instead.",
                "corrected_example": "StringBuilder sb = new StringBuilder();",
            }
        ],
        optimization_available=True,
        improved_code="public class Main { }",
        worst_case_time="O(n^2)",
    )
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    java_code = (
        "public class Main {\n"
        "    public static String rev(String s) {\n"
        "        String r = \"\";\n"
        "        for (int i = s.length() - 1; i >= 0; i--) {\n"
        "            r = r + s.charAt(i);\n"
        "        }\n"
        "        return r;\n"
        "    }\n"
        "}"
    )
    res = client.post("/api/analyze", json={"code": java_code, "language": "java", "mode": "teacher"})
    assert res.status_code == 200
    assert res.get_json()["analysis"]["code_understanding"]["detected_language"] == "Java"
    assert "StringBuilder" in factory.calls[0]["contents"]


def test_cpp_recursive_function_analysis():
    payload = make_valid_analysis_dict(
        mode="teacher",
        detected_language="C++",
        overall_status="issues_found",
        issues=[
            {
                "category": "Edge Case",
                "severity": "medium",
                "title": "Negative input causes infinite recursion",
                "line_reference": "Line 4",
                "why_it_is_a_problem": "Negative n hits base case n <= 1 immediately or could misbehave depending on intent.",
                "how_to_fix": "Validate n >= 0 at the start.",
                "corrected_example": "if (n < 0) return 0;",
            }
        ],
        optimization_available=True,
        improved_code="int fib(int n) { /* iterative */ return n; }",
        worst_case_time="O(2^n)",
        auxiliary_space="O(n)",
        explanation="Exponential recursive tree without memoization; call stack depth is O(n).",
    )
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    cpp_code = (
        "#include <iostream>\n"
        "int fib(int n) {\n"
        "    if (n <= 1) return n;\n"
        "    return fib(n - 1) + fib(n - 2);\n"
        "}\n"
    )
    res = client.post("/api/analyze", json={"code": cpp_code, "language": "cpp", "mode": "teacher"})
    assert res.status_code == 200
    comp = res.get_json()["analysis"]["complexity_analysis"]
    assert comp["worst_case_time"] == "O(2^n)"
    assert comp["auxiliary_space"] == "O(n)"


def test_nested_loops_context_and_theoretical_disclaimer():
    payload = make_valid_analysis_dict(
        mode="teacher",
        detected_language="Python",
        overall_status="looks_good",
        issues=[],
        optimization_available=False,
        improved_code="def sum_matrix(grid):\n    total = 0\n    for row in grid:\n        for val in row:\n            total += val\n    return total",
        worst_case_time="O(R * C)",
        auxiliary_space="O(1)",
        explanation="Visiting every cell in an R x C matrix requires O(R * C) time; nested loops are necessary here.",
    )
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    matrix_code = (
        "def sum_matrix(grid):\n"
        "    total = 0\n"
        "    for row in grid:\n"
        "        for val in row:\n"
        "            total += val\n"
        "    return total\n"
    )
    res = client.post("/api/analyze", json={"code": matrix_code, "language": "python", "mode": "teacher"})
    assert res.status_code == 200
    analysis = res.get_json()["analysis"]
    assert analysis["complexity_analysis"]["worst_case_time"] == "O(R * C)"
    assert "theoretical" in analysis["complexity_analysis"]["theoretical_vs_measured_note"].lower()
    assert "Do NOT blindly label every nested loop as inefficient" in factory.calls[0]["contents"]


def test_auto_detect_language_heuristic_and_endpoint():
    assert detect_language_heuristic("#include <iostream>\nstd::cout << 1;") == "cpp"
    assert detect_language_heuristic("public static void main(String[] args) {}") == "java"
    assert detect_language_heuristic("def hello():\n    return 1") == "python"
    assert detect_language_heuristic("const x = [1, 2]; console.log(x);") == "javascript"

    payload = make_valid_analysis_dict(mode="teacher", detected_language="Python")
    factory = make_fake_client_factory(json.dumps(payload))
    app = create_app(
        {
            "TESTING": True,
            "GEMINI_API_KEY": "test-key",
            "GEMINI_CLIENT_FACTORY": factory,
        }
    )
    client = app.test_client()

    res = client.post(
        "/api/analyze",
        json={"code": "def hi():\n    return 'hi'", "language": "auto", "mode": "teacher"},
    )
    assert res.status_code == 200
    assert "Auto-detect" in factory.calls[0]["contents"]
