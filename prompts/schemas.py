"""Pydantic schemas defining the structured JSON contract between Gemini and Flask."""

from pydantic import BaseModel, Field


class KeyComponent(BaseModel):
    """Represents an important function, class, or variable in submitted code."""

    name: str = Field(description="Identifier name of the function, class, or variable.")
    kind: str = Field(description="Category such as function, class, method, parameter, or variable.")
    purpose: str = Field(description="Clear explanation of what this component does in the code.")


class CodeUnderstanding(BaseModel):
    """Feature 1: Detailed explanation of what the submitted code does."""

    detected_language: str = Field(description="Programming language identified in the submitted code.")
    apparent_purpose: str = Field(
        description="What the code appears to solve based strictly on the source code itself."
    )
    intended_purpose_comparison: str = Field(
        description=(
            "Comparison between the apparent purpose and the user's stated problem description, "
            "or a clear note if no problem description was provided. Never invent an unstated purpose."
        )
    )
    summary: str = Field(description="Plain-language overview of what the code does.")
    key_components: list[KeyComponent] = Field(
        description="Important functions, classes, and variables in the code."
    )
    step_by_step_execution: list[str] = Field(
        description="Ordered walkthrough of how the code executes step by step."
    )
    expected_output: str = Field(
        description=(
            "Expected output where it can be determined from the code, or an honest explanation "
            "of what inputs are needed to determine the output."
        )
    )
    assumptions_and_uncertainties: list[str] = Field(
        description="Any assumptions made or parts that are ambiguous without more context."
    )


class ThinkingProcess(BaseModel):
    """Feature 2: How a programmer should think through the problem before coding."""

    understand_problem: str = Field(description="Beginner-friendly restatement of the problem.")
    inputs: list[str] = Field(description="Inputs the problem requires or receives.")
    expected_outputs: list[str] = Field(description="Expected outputs and return values.")
    subtasks: list[str] = Field(description="Problem broken down into small, manageable steps.")
    relevant_concepts: list[str] = Field(description="Core programming concepts needed here.")
    chosen_approach: str = Field(description="Appropriate algorithm or data structure and why it fits.")
    logical_solution: str = Field(
        description="Step-by-step logical reasoning before jumping to final code."
    )
    edge_cases: list[str] = Field(description="Important edge cases and boundary inputs to consider.")


class ReviewIssue(BaseModel):
    """A single concrete issue found during code review."""

    category: str = Field(
        description=(
            "One of: Syntax Error, Logical Error, Runtime Risk, Unnecessary Operation, "
            "Duplicate Code, Unused Variable, Naming, Readability, Edge Case, Security."
        )
    )
    severity: str = Field(description="Severity level: high, medium, low, or info.")
    title: str = Field(description="Short title describing the specific issue.")
    line_reference: str = Field(
        description="Line number or range (e.g. 'Line 4' or 'Lines 7-10'), or 'Not reliably pinpointed'."
    )
    why_it_is_a_problem: str = Field(description="Clear explanation of why this causes trouble.")
    how_to_fix: str = Field(description="Actionable steps to fix the issue.")
    corrected_example: str = Field(description="Small code snippet illustrating the corrected approach.")


class CodeReview(BaseModel):
    """Feature 3: Intelligent code review findings."""

    overall_status: str = Field(
        description="Either 'issues_found' or 'looks_good' if no real issues were detected."
    )
    summary: str = Field(
        description="Concise summary of code quality. Explicitly state when code appears correct."
    )
    issues: list[ReviewIssue] = Field(
        description="List of verified issues found in the code. Empty list if code is already correct."
    )


class ComplexityAnalysis(BaseModel):
    """Feature 4: Time and space complexity analysis in Big O notation."""

    best_case_time: str = Field(description="Best-case time complexity in Big O notation.")
    average_case_time: str = Field(description="Average-case time complexity in Big O notation.")
    worst_case_time: str = Field(description="Worst-case time complexity in Big O notation.")
    auxiliary_space: str = Field(description="Auxiliary space complexity excluding input storage.")
    input_space: str = Field(description="Input space complexity when relevant.")
    explanation: str = Field(
        description=(
            "Detailed explanation of dominant operations, whether loops/nested loops or recursion "
            "drive complexity, and why."
        )
    )
    bottlenecks: list[str] = Field(description="Main performance or memory bottlenecks, if any.")
    theoretical_vs_measured_note: str = Field(
        description=(
            "Explicit distinction between theoretical Big O complexity and actual benchmarked runtime."
        )
    )
    assumptions: list[str] = Field(
        description="Assumptions made about input sizes, data types, or hidden costs."
    )


class OptimizationChange(BaseModel):
    """Single improvement applied in the optimized code."""

    change: str = Field(description="What was changed.")
    why_it_matters: str = Field(description="Why this change improves correctness, clarity, or efficiency.")


class CodeOptimization(BaseModel):
    """Feature 5: Behavior-preserving optimization suggestions and improved code."""

    optimization_available: bool = Field(
        description="True if meaningful fixes or optimizations exist; False if original code is already solid."
    )
    reason_if_none: str = Field(
        description="If optimization_available is False, explain why the original approach is reasonable."
    )
    original_complexity_summary: str = Field(description="Summary of the submitted code's complexity.")
    improved_complexity_summary: str = Field(description="Summary of the improved code's complexity.")
    improved_code: str = Field(
        description="Complete improved code preserving intended behavior, or original code if unchanged."
    )
    changes_made: list[OptimizationChange] = Field(
        description="List of specific improvements made and why each matters."
    )
    tradeoffs: str = Field(description="Memory, speed, and complexity trade-offs of the improved version.")
    readability_notes: str = Field(description="Notes on readability and maintainability.")


class PracticeQuestion(BaseModel):
    """Practice question to reinforce learning."""

    question: str = Field(description="A thoughtful practice question related to the submitted code.")
    hint: str = Field(description="Helpful hint without immediately giving away the answer.")
    guided_answer: str = Field(description="Clear explanation of the answer.")


class LearningAssistant(BaseModel):
    """Feature 6: Concepts, mistakes to avoid, study topics, and practice questions."""

    key_takeaway_summary: str = Field(
        description="Concise summary of what the programmer learned from this analysis."
    )
    important_concepts: list[str] = Field(description="Core concepts demonstrated or needed here.")
    common_mistakes_to_avoid: list[str] = Field(description="Pitfalls learners often make on similar problems.")
    further_study_topics: list[str] = Field(description="Recommended topics to study next.")
    practice_questions: list[PracticeQuestion] = Field(
        description="Two or three practice questions related to the submitted code."
    )


class WalkthroughStep(BaseModel):
    """One conceptual step in a visual algorithm walkthrough."""

    step_number: int = Field(description="1-based step index.")
    line_reference: str = Field(
        description="Source line reference such as 'Line 4' or 'Not reliably pinpointed'."
    )
    variables_state: str = Field(
        description="Concise summary of key variables or data structure values at this step."
    )
    action: str = Field(description="Short beginner-friendly description of what happens at this step.")


class VisualWalkthrough(BaseModel):
    """Feature 7: Conceptual step-by-step visual walkthrough (not live execution)."""

    suitable_pattern: str = Field(
        description=(
            "Pattern category such as Array Traversal, Nested Loops, Linear Search, "
            "Binary Search, Recursion, Sorting, or Conceptual Walkthrough."
        )
    )
    is_conceptual_only: bool = Field(
        description="Always true because static analysis cannot execute user code."
    )
    disclaimer: str = Field(
        description=(
            "Clear note stating this is a conceptual walkthrough based on static code reading, "
            "not actual program execution."
        )
    )
    sample_input: str = Field(
        description="Small concrete example input used to illustrate the conceptual walkthrough."
    )
    steps: list[WalkthroughStep] = Field(
        description="3 to 6 concise conceptual steps tracing how variables and control flow progress."
    )


class FollowupResponse(BaseModel):
    """Structured response for the Ask AI follow-up mentor."""

    answer: str = Field(
        description="Beginner-friendly answer grounded in the submitted code and analysis."
    )
    key_concept: str = Field(description="Main programming concept relevant to this question.")
    suggested_next_question: str = Field(
        description="One helpful follow-up question the learner could ask next."
    )


class AnalysisResponse(BaseModel):
    """Complete structured analysis returned by the AI mentor."""

    mode: str = Field(description="Analysis mode used: 'teacher' or 'direct'.")
    code_understanding: CodeUnderstanding
    thinking_process: ThinkingProcess
    code_review: CodeReview
    complexity_analysis: ComplexityAnalysis
    optimization: CodeOptimization
    learning_assistant: LearningAssistant
    visual_walkthrough: VisualWalkthrough = Field(
        default_factory=lambda: VisualWalkthrough(
            suitable_pattern="Conceptual Walkthrough",
            is_conceptual_only=True,
            disclaimer=(
                "Conceptual walkthrough based on static code reading, not actual program execution."
            ),
            sample_input="Representative input based on code structure.",
            steps=[],
        )
    )
