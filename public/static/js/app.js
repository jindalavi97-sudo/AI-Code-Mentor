(function () {
  "use strict";

  const APP_CONFIG = window.APP_CONFIG || {
    maxCodeLength: 20000,
    maxProblemLength: 3000,
    apiKeyConfigured: false
  };

  const SAMPLE_SNIPPETS = {
    python_two_sum: {
      language: "python",
      problem: "Given a list of integers and a target integer, return the indices of two numbers that add up to the target.",
      code: [
        "def two_sum(nums, target):",
        "    for i in range(len(nums)):",
        "        for j in range(i + 1, len(nums)):",
        "            if nums[i] + nums[j] == target:",
        "                return [i, j]",
        "    return []",
        "",
        "print(two_sum([2, 7, 11, 15], 9))"
      ].join("\n")
    },
    python_buggy_avg: {
      language: "python",
      problem: "Calculate the average of a list of numbers.",
      code: [
        "def calculate_average(numbers):",
        "    total = 0",
        "    for n in numbers:",
        "        total += n",
        "    return total / len(numbers)",
        "",
        "scores = [85, 90, 78]",
        "print(\"Average:\", calculate_average(scores))"
      ].join("\n")
    },
    java_palindrome: {
      language: "java",
      problem: "Check whether a string is a palindrome.",
      code: [
        "public class PalindromeCheck {",
        "    public static boolean isPalindrome(String s) {",
        "        String reversed = \"\";",
        "        for (int i = s.length() - 1; i >= 0; i--) {",
        "            reversed = reversed + s.charAt(i);",
        "        }",
        "        return s.equals(reversed);",
        "    }",
        "",
        "    public static void main(String[] args) {",
        "        System.out.println(isPalindrome(\"racecar\"));",
        "    }",
        "}"
      ].join("\n")
    },
    cpp_recursion: {
      language: "cpp",
      problem: "Compute the nth Fibonacci number.",
      code: [
        "#include <iostream>",
        "",
        "int fib(int n) {",
        "    if (n <= 1) {",
        "        return n;",
        "    }",
        "    return fib(n - 1) + fib(n - 2);",
        "}",
        "",
        "int main() {",
        "    std::cout << fib(10) << std::endl;",
        "    return 0;",
        "}"
      ].join("\n")
    },
    js_duplicates: {
      language: "javascript",
      problem: "Return true if an array contains any duplicate value.",
      code: [
        "function hasDuplicate(items) {",
        "  for (let i = 0; i < items.length; i++) {",
        "    for (let j = i + 1; j < items.length; j++) {",
        "      if (items[i] == items[j]) {",
        "        return true;",
        "      }",
        "    }",
        "  }",
        "  return false;",
        "}",
        "",
        "console.log(hasDuplicate([1, 4, 7, 4]));"
      ].join("\n")
    }
  };

  const state = {
    activeView: "dashboard",
    mode: "teacher",
    activeResultTab: "all",
    lastSubmittedCode: "",
    lastSubmittedLanguage: "python",
    lastProblemStatement: "",
    lastAnalysis: null,
    isLoading: false
  };

  // DOM Elements
  const sidebar = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const sidebarToggleBtn = document.getElementById("sidebarToggleBtn");
  const navButtons = document.querySelectorAll("[data-nav]");
  const viewSections = document.querySelectorAll(".view-section");

  const languageSelect = document.getElementById("languageSelect");
  const sampleSelect = document.getElementById("sampleSelect");
  const modeButtons = document.querySelectorAll(".mode-btn");
  const problemInput = document.getElementById("problemInput");
  const codeEditor = document.getElementById("codeEditor");
  const lineNumbers = document.getElementById("lineNumbers");
  const editorStats = document.getElementById("editorStats");

  const pasteCodeBtn = document.getElementById("pasteCodeBtn");
  const clearCodeBtn = document.getElementById("clearCodeBtn");
  const analyzeBtn = document.getElementById("analyzeBtn");
  const analyzeBtnText = document.getElementById("analyzeBtnText");
  const trySampleFromDashboardBtn = document.getElementById("trySampleFromDashboardBtn");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");
  const recentHistoryContainer = document.getElementById("recentHistoryContainer");

  const analyzerError = document.getElementById("analyzerError");
  const loadingIndicator = document.getElementById("loadingIndicator");
  const resultsSection = document.getElementById("resultsSection");
  const resultsModeEyebrow = document.getElementById("resultsModeEyebrow");
  const resultsTitle = document.getElementById("resultsTitle");
  const resultTabs = document.getElementById("resultTabs");
  const resultCardsContainer = document.getElementById("resultCardsContainer");
  const copyFullExplanationBtn = document.getElementById("copyFullExplanationBtn");
  const switchModeReanalyzeBtn = document.getElementById("switchModeReanalyzeBtn");

  const dedicatedReviewContainer = document.getElementById("dedicatedReviewContainer");
  const dedicatedComplexityContainer = document.getElementById("dedicatedComplexityContainer");
  const dedicatedOptimizationContainer = document.getElementById("dedicatedOptimizationContainer");
  const dedicatedLearningContainer = document.getElementById("dedicatedLearningContainer");

  const apiKeySetupPanel = document.getElementById("apiKeySetupPanel");
  const toggleApiKeyPanelBtn = document.getElementById("toggleApiKeyPanelBtn");
  const closeApiKeyPanelBtn = document.getElementById("closeApiKeyPanelBtn");
  const apiKeyInput = document.getElementById("apiKeyInput");
  const saveApiKeyBtn = document.getElementById("saveApiKeyBtn");
  const apiKeySetupStatus = document.getElementById("apiKeySetupStatus");
  const sidebarStatusDot = document.getElementById("sidebarStatusDot");
  const sidebarStatusLabel = document.getElementById("sidebarStatusLabel");

  function escapeHtml(value) {
    if (value === null || value === undefined) {
      return "";
    }
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatList(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return "<p class=\"muted-copy\">None noted.</p>";
    }
    return "<ul class=\"clean-list\">" + items.map((item) => "<li>" + escapeHtml(item) + "</li>").join("") + "</ul>";
  }

  function formatOrderedList(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return "<p class=\"muted-copy\">None noted.</p>";
    }
    return "<ol class=\"clean-list\">" + items.map((item) => "<li>" + escapeHtml(item) + "</li>").join("") + "</ol>";
  }

  function copyTextToClipboard(text, buttonEl) {
    const originalLabel = buttonEl ? buttonEl.textContent : "";
    const markCopied = () => {
      if (!buttonEl) return;
      buttonEl.textContent = "Copied";
      setTimeout(() => {
        buttonEl.textContent = originalLabel;
      }, 1500);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(markCopied).catch(() => {
        fallbackCopy(text, markCopied);
      });
    } else {
      fallbackCopy(text, markCopied);
    }
  }

  function fallbackCopy(text, onSuccess) {
    const temp = document.createElement("textarea");
    temp.value = text;
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    document.body.appendChild(temp);
    temp.select();
    try {
      document.execCommand("copy");
      if (onSuccess) onSuccess();
    } catch (_err) {
      // Ignore if copy is blocked
    }
    document.body.removeChild(temp);
  }

  function buildCodeBlock(title, codeText, copyId) {
    const safeTitle = escapeHtml(title);
    const safeCode = escapeHtml(codeText || "");
    return `
      <div class="code-block-wrap">
        <div class="code-block-header">
          <span>${safeTitle}</span>
          <button type="button" class="btn btn-secondary btn-sm copy-code-btn" data-copy-id="${escapeHtml(copyId)}">Copy Code</button>
        </div>
        <pre class="code-block"><code>${safeCode}</code></pre>
      </div>
    `;
  }

  function attachCopyHandlers(container, codeLookup) {
    const buttons = container.querySelectorAll(".copy-code-btn");
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-copy-id");
        const text = codeLookup[key] || "";
        copyTextToClipboard(text, btn);
      });
    });

    const sectionCopyButtons = container.querySelectorAll(".copy-section-btn");
    sectionCopyButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".card");
        if (card) {
          copyTextToClipboard(card.innerText, btn);
        }
      });
    });

    const toggleButtons = container.querySelectorAll(".practice-toggle-btn");
    toggleButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-target");
        const panel = document.getElementById(targetId);
        if (panel) {
          panel.classList.toggle("hidden");
        }
      });
    });
  }

  // Navigation
  function closeMobileSidebar() {
    sidebar.classList.remove("open");
    sidebarBackdrop.classList.add("hidden");
    if (sidebarToggleBtn) {
      sidebarToggleBtn.setAttribute("aria-expanded", "false");
    }
  }

  function navigateTo(viewName) {
    const targetSection = document.getElementById("view-" + viewName);
    if (!targetSection) {
      return;
    }
    state.activeView = viewName;

    viewSections.forEach((sec) => {
      sec.classList.toggle("active", sec.id === "view-" + viewName);
    });

    document.querySelectorAll(".sidebar-nav .nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-nav") === viewName);
    });

    closeMobileSidebar();
    if (window.location.hash !== "#" + viewName) {
      history.replaceState(null, "", "#" + viewName);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  navButtons.forEach((btn) => {
    btn.addEventListener("click", (event) => {
      const target = btn.getAttribute("data-nav");
      if (target) {
        event.preventDefault();
        navigateTo(target);
      }
    });
  });

  if (sidebarToggleBtn) {
    sidebarToggleBtn.addEventListener("click", () => {
      const isOpen = sidebar.classList.toggle("open");
      sidebarBackdrop.classList.toggle("hidden", !isOpen);
      sidebarToggleBtn.setAttribute("aria-expanded", String(isOpen));
    });
  }

  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener("click", closeMobileSidebar);
  }

  // Editor Behavior
  function updateEditorStatsAndLineNumbers() {
    const val = codeEditor.value || "";
    const lineCount = val === "" ? 1 : val.split("\n").length;
    const nums = [];
    for (let i = 1; i <= lineCount; i++) {
      nums.push(String(i));
    }
    lineNumbers.textContent = nums.join("\n");
    editorStats.textContent = `${lineCount} ${lineCount === 1 ? "line" : "lines"} | ${val.length} / ${APP_CONFIG.maxCodeLength} chars`;
  }

  codeEditor.addEventListener("input", updateEditorStatsAndLineNumbers);
  codeEditor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = codeEditor.scrollTop;
  });

  codeEditor.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      const start = codeEditor.selectionStart;
      const end = codeEditor.selectionEnd;
      const value = codeEditor.value;
      codeEditor.value = value.substring(0, start) + "    " + value.substring(end);
      codeEditor.selectionStart = codeEditor.selectionEnd = start + 4;
      updateEditorStatsAndLineNumbers();
    }
  });

  function loadSample(key) {
    const sample = SAMPLE_SNIPPETS[key];
    if (!sample) return;
    languageSelect.value = sample.language;
    problemInput.value = sample.problem;
    codeEditor.value = sample.code;
    updateEditorStatsAndLineNumbers();
    hideError();
  }

  sampleSelect.addEventListener("change", () => {
    if (sampleSelect.value) {
      loadSample(sampleSelect.value);
    }
  });

  if (trySampleFromDashboardBtn) {
    trySampleFromDashboardBtn.addEventListener("click", () => {
      sampleSelect.value = "python_two_sum";
      loadSample("python_two_sum");
      navigateTo("analyzer");
    });
  }

  pasteCodeBtn.addEventListener("click", async () => {
    hideError();
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      showError("Clipboard paste is unavailable in this browser context. Use Ctrl+V inside the code editor.");
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text) {
        showError("Your clipboard is empty.");
        return;
      }
      codeEditor.value = text;
      updateEditorStatsAndLineNumbers();
    } catch (_err) {
      showError("Clipboard access was denied by the browser. Use Ctrl+V inside the code editor.");
    }
  });

  clearCodeBtn.addEventListener("click", () => {
    codeEditor.value = "";
    problemInput.value = "";
    sampleSelect.value = "";
    updateEditorStatsAndLineNumbers();
    hideError();
  });

  function setMode(mode) {
    state.mode = mode === "direct" ? "direct" : "teacher";
    modeButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-mode") === state.mode);
    });
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setMode(btn.getAttribute("data-mode"));
    });
  });

  // Error & Loading
  function showError(message) {
    analyzerError.innerHTML = `<div class="alert-title">Analysis Notice</div><p>${escapeHtml(message)}</p>`;
    analyzerError.classList.remove("hidden");
  }

  function hideError() {
    analyzerError.innerHTML = "";
    analyzerError.classList.add("hidden");
  }

  let loadingTimerId = null;

  function setLoading(loading) {
    state.isLoading = loading;
    analyzeBtn.disabled = loading;
    if (loadingTimerId) {
      clearInterval(loadingTimerId);
      loadingTimerId = null;
    }
    if (loading) {
      let elapsedSeconds = 0;
      analyzeBtnText.textContent = "Analyzing... (0s)";
      loadingTimerId = setInterval(() => {
        elapsedSeconds += 1;
        analyzeBtnText.textContent = `Analyzing... (${elapsedSeconds}s)`;
      }, 1000);
    } else {
      analyzeBtnText.textContent = "Analyze Code";
    }
    loadingIndicator.classList.toggle("hidden", !loading);
  }

  // Card Builders for All 6 Features
  function buildUnderstandProblemCard(thinking, stepLabel) {
    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}Understand the Problem</h3>
          <button type="button" class="btn btn-secondary btn-sm copy-section-btn">Copy</button>
        </div>
        <p>${escapeHtml(thinking.understand_problem)}</p>
        <div class="grid-two">
          <div>
            <h4>Inputs</h4>
            ${formatList(thinking.inputs)}
          </div>
          <div>
            <h4>Expected Outputs</h4>
            ${formatList(thinking.expected_outputs)}
          </div>
        </div>
        <h4>Break Into Smaller Tasks</h4>
        ${formatOrderedList(thinking.subtasks)}
      </div>
    `;
  }

  function buildThinkingApproachCard(thinking, stepLabel) {
    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}How to Think About the Solution</h3>
          <button type="button" class="btn btn-secondary btn-sm copy-section-btn">Copy</button>
        </div>
        <h4>Relevant Concepts</h4>
        ${formatList(thinking.relevant_concepts)}
        <h4>Recommended Algorithm or Data Structure</h4>
        <p>${escapeHtml(thinking.chosen_approach)}</p>
        <h4>Logical Reasoning</h4>
        <p>${escapeHtml(thinking.logical_solution)}</p>
        <h4>Edge Cases to Consider</h4>
        ${formatList(thinking.edge_cases)}
      </div>
    `;
  }

  function buildFullThinkingCard(thinking, stepLabel) {
    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}AI Thinking Assistant</h3>
          <button type="button" class="btn btn-secondary btn-sm copy-section-btn">Copy</button>
        </div>
        <p><strong>Problem Statement Restated:</strong> ${escapeHtml(thinking.understand_problem)}</p>
        <div class="grid-two">
          <div>
            <h4>Inputs</h4>
            ${formatList(thinking.inputs)}
          </div>
          <div>
            <h4>Expected Outputs</h4>
            ${formatList(thinking.expected_outputs)}
          </div>
        </div>
        <h4>Subtasks</h4>
        ${formatOrderedList(thinking.subtasks)}
        <h4>Relevant Concepts</h4>
        ${formatList(thinking.relevant_concepts)}
        <h4>Algorithm / Data Structure Choice</h4>
        <p>${escapeHtml(thinking.chosen_approach)}</p>
        <h4>Logical Solution</h4>
        <p>${escapeHtml(thinking.logical_solution)}</p>
        <h4>Edge Cases</h4>
        ${formatList(thinking.edge_cases)}
      </div>
    `;
  }

  function buildCodeUnderstandingCard(cu, stepLabel, titleOverride) {
    const componentsHtml = Array.isArray(cu.key_components) && cu.key_components.length > 0
      ? `<div class="component-grid">` + cu.key_components.map((comp) => `
          <div class="component-card">
            <div class="component-card-head">
              <code>${escapeHtml(comp.name)}</code>
              <span class="badge badge-neutral">${escapeHtml(comp.kind)}</span>
            </div>
            <p class="muted-copy">${escapeHtml(comp.purpose)}</p>
          </div>
        `).join("") + `</div>`
      : "<p class=\"muted-copy\">No named functions or key variables extracted.</p>";

    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}${escapeHtml(titleOverride || "What the Submitted Code Does")}</h3>
          <span class="badge badge-info">${escapeHtml(cu.detected_language)}</span>
        </div>
        <p><strong>Summary:</strong> ${escapeHtml(cu.summary)}</p>
        <p><strong>Apparent Problem Solved:</strong> ${escapeHtml(cu.apparent_purpose)}</p>
        <p><strong>Apparent vs. Intended Purpose:</strong> ${escapeHtml(cu.intended_purpose_comparison)}</p>
        <h4>Key Functions &amp; Variables</h4>
        ${componentsHtml}
        <h4>Step-by-Step Execution</h4>
        ${formatOrderedList(cu.step_by_step_execution)}
        <p><strong>Expected Output:</strong> ${escapeHtml(cu.expected_output)}</p>
        <h4>Assumptions &amp; Uncertainties</h4>
        ${formatList(cu.assumptions_and_uncertainties)}
      </div>
    `;
  }

  function severityBadgeClass(sev) {
    if (sev === "high") return "badge-danger";
    if (sev === "medium") return "badge-warning";
    if (sev === "low") return "badge-info";
    return "badge-neutral";
  }

  function buildCodeReviewCard(review, stepLabel, titleOverride, codeLookup) {
    const isGood = review.overall_status === "looks_good" || !Array.isArray(review.issues) || review.issues.length === 0;
    const statusBadge = isGood
      ? `<span class="badge badge-success">No Critical Issues Found</span>`
      : `<span class="badge badge-warning">${review.issues.length} Issue${review.issues.length === 1 ? "" : "s"} Identified</span>`;

    let issuesHtml = "";
    if (isGood) {
      issuesHtml = `<div class="alert-banner alert-success">
        <div class="alert-title">Code Review Check Passed</div>
        <p>${escapeHtml(review.summary)}</p>
      </div>`;
    } else {
      issuesHtml = `<p>${escapeHtml(review.summary)}</p>` + review.issues.map((issue, idx) => {
        const snippetId = `review_fix_${idx}_${Date.now()}`;
        codeLookup[snippetId] = issue.corrected_example || "";
        return `
          <div class="issue-card">
            <div class="issue-head">
              <strong>${escapeHtml(issue.title)}</strong>
              <div class="issue-meta">
                <span class="badge ${severityBadgeClass(issue.severity)}">${escapeHtml(issue.severity.toUpperCase())}</span>
                <span class="badge badge-neutral">${escapeHtml(issue.category)}</span>
                <span class="badge badge-neutral">${escapeHtml(issue.line_reference)}</span>
              </div>
            </div>
            <p><strong>Why it is a problem:</strong> ${escapeHtml(issue.why_it_is_a_problem)}</p>
            <p><strong>How to fix:</strong> ${escapeHtml(issue.how_to_fix)}</p>
            ${issue.corrected_example ? buildCodeBlock("Corrected Approach", issue.corrected_example, snippetId) : ""}
          </div>
        `;
      }).join("");
    }

    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}${escapeHtml(titleOverride || "Code Review & Mistakes")}</h3>
          ${statusBadge}
        </div>
        ${issuesHtml}
      </div>
    `;
  }

  function buildComplexityCard(comp, stepLabel) {
    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}Time &amp; Space Complexity</h3>
          <button type="button" class="btn btn-secondary btn-sm copy-section-btn">Copy</button>
        </div>
        <div class="complexity-grid">
          <div class="metric-box">
            <div class="metric-label">Best-Case Time</div>
            <div class="metric-value">${escapeHtml(comp.best_case_time)}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Average-Case Time</div>
            <div class="metric-value">${escapeHtml(comp.average_case_time)}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Worst-Case Time</div>
            <div class="metric-value">${escapeHtml(comp.worst_case_time)}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Auxiliary Space</div>
            <div class="metric-value">${escapeHtml(comp.auxiliary_space)}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Input Space</div>
            <div class="metric-value">${escapeHtml(comp.input_space)}</div>
          </div>
        </div>
        <p>${escapeHtml(comp.explanation)}</p>
        <h4>Potential Bottlenecks</h4>
        ${formatList(comp.bottlenecks)}
        <p><strong>Theoretical vs. Measured Performance:</strong> ${escapeHtml(comp.theoretical_vs_measured_note)}</p>
        <h4>Complexity Assumptions</h4>
        ${formatList(comp.assumptions)}
      </div>
    `;
  }

  function buildImprovementsCard(opt, stepLabel) {
    const changesHtml = Array.isArray(opt.changes_made) && opt.changes_made.length > 0
      ? `<ul class="clean-list">` + opt.changes_made.map((c) =>
          `<li><strong>${escapeHtml(c.change)}:</strong> ${escapeHtml(c.why_it_matters)}</li>`
        ).join("") + `</ul>`
      : `<p class="muted-copy">${escapeHtml(opt.reason_if_none || "The original implementation is already appropriate.")}</p>`;

    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}Optimization Suggestions</h3>
          <span class="badge ${opt.optimization_available ? "badge-info" : "badge-success"}">
            ${opt.optimization_available ? "Improvements Proposed" : "Already Reasonable"}
          </span>
        </div>
        ${!opt.optimization_available && opt.reason_if_none ? `<p>${escapeHtml(opt.reason_if_none)}</p>` : ""}
        <div class="grid-two" style="margin-bottom: 12px;">
          <div class="metric-box">
            <div class="metric-label">Original Complexity</div>
            <div class="metric-value">${escapeHtml(opt.original_complexity_summary)}</div>
          </div>
          <div class="metric-box">
            <div class="metric-label">Improved Complexity</div>
            <div class="metric-value">${escapeHtml(opt.improved_complexity_summary)}</div>
          </div>
        </div>
        <h4>Changes &amp; Why Each Matters</h4>
        ${changesHtml}
        <p><strong>Memory &amp; Performance Trade-offs:</strong> ${escapeHtml(opt.tradeoffs)}</p>
        <p><strong>Readability Considerations:</strong> ${escapeHtml(opt.readability_notes)}</p>
      </div>
    `;
  }

  function buildOptimizedCodeCard(opt, originalCode, stepLabel, codeLookup) {
    const origKey = "orig_code_" + Math.random().toString(36).slice(2, 8);
    const impKey = "imp_code_" + Math.random().toString(36).slice(2, 8);
    codeLookup[origKey] = originalCode || "";
    codeLookup[impKey] = opt.improved_code || originalCode || "";

    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}Improved Code Comparison</h3>
        </div>
        <div class="grid-two">
          ${buildCodeBlock("Original Code", originalCode || "", origKey)}
          ${buildCodeBlock(opt.optimization_available ? "Improved Code" : "Code (No Change Needed)", opt.improved_code || originalCode || "", impKey)}
        </div>
      </div>
    `;
  }

  function buildLearningCard(learning, stepLabel) {
    const questionsHtml = Array.isArray(learning.practice_questions) && learning.practice_questions.length > 0
      ? learning.practice_questions.map((pq, idx) => {
          const hintId = `pq_hint_${idx}_${Math.random().toString(36).slice(2, 7)}`;
          const ansId = `pq_ans_${idx}_${Math.random().toString(36).slice(2, 7)}`;
          return `
            <div class="practice-item">
              <p><strong>Question ${idx + 1}:</strong> ${escapeHtml(pq.question)}</p>
              <div class="practice-toggle-row">
                <button type="button" class="btn btn-secondary btn-sm practice-toggle-btn" data-target="${hintId}">Toggle Hint</button>
                <button type="button" class="btn btn-secondary btn-sm practice-toggle-btn" data-target="${ansId}">Toggle Guided Answer</button>
              </div>
              <div id="${hintId}" class="practice-reveal hidden"><strong>Hint:</strong> ${escapeHtml(pq.hint)}</div>
              <div id="${ansId}" class="practice-reveal hidden"><strong>Guided Answer:</strong> ${escapeHtml(pq.guided_answer)}</div>
            </div>
          `;
        }).join("")
      : "<p class=\"muted-copy\">No practice questions generated.</p>";

    return `
      <div class="card">
        <div class="card-header">
          <h3>${stepLabel ? `<span class="step-badge">${escapeHtml(stepLabel)}</span>` : ""}What You Learned &amp; Practice</h3>
          <button type="button" class="btn btn-secondary btn-sm copy-section-btn">Copy</button>
        </div>
        <p><strong>Key Takeaway:</strong> ${escapeHtml(learning.key_takeaway_summary)}</p>
        <div class="grid-two">
          <div>
            <h4>Important Concepts</h4>
            ${formatList(learning.important_concepts)}
          </div>
          <div>
            <h4>Common Mistakes to Avoid</h4>
            ${formatList(learning.common_mistakes_to_avoid)}
          </div>
        </div>
        <h4>Suggested Topics for Further Study</h4>
        ${formatList(learning.further_study_topics)}
        <h4>Practice Questions</h4>
        ${questionsHtml}
      </div>
    `;
  }

  function renderTabsForMode(mode) {
    const teacherTabs = [
      { id: "all", label: "All Steps (Teacher Order)" },
      { id: "understanding", label: "Code Understanding" },
      { id: "thinking", label: "Thinking Process" },
      { id: "review", label: "Code Review" },
      { id: "complexity", label: "Complexity Analysis" },
      { id: "optimization", label: "Optimized Code" },
      { id: "learning", label: "Learning Suggestions" }
    ];

    const directTabs = [
      { id: "all", label: "All Sections (Direct Order)" },
      { id: "understanding", label: "Code Summary" },
      { id: "review", label: "Detected Issues" },
      { id: "complexity", label: "Complexity Analysis" },
      { id: "optimization", label: "Optimized Code" },
      { id: "thinking", label: "Thinking & Learning" }
    ];

    const tabs = mode === "direct" ? directTabs : teacherTabs;
    resultTabs.innerHTML = tabs.map((tab) => `
      <button type="button" class="tab-btn ${state.activeResultTab === tab.id ? "active" : ""}" data-tab="${tab.id}" role="tab">
        ${escapeHtml(tab.label)}
      </button>
    `).join("");

    resultTabs.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeResultTab = btn.getAttribute("data-tab");
        renderAnalysisResults();
      });
    });
  }

  function renderAnalysisResults() {
    const analysis = state.lastAnalysis;
    if (!analysis) {
      resultsSection.classList.add("hidden");
      renderDedicatedViews();
      return;
    }

    const activeMode = analysis.mode === "direct" ? "direct" : "teacher";
    resultsSection.classList.remove("hidden");
    resultsModeEyebrow.textContent = activeMode === "direct" ? "Direct Mode Analysis" : "Teacher Mode Analysis";
    resultsTitle.textContent = `${analysis.code_understanding.detected_language} Code Analysis`;
    switchModeReanalyzeBtn.textContent =
      activeMode === "teacher" ? "Re-analyze in Direct Mode" : "Re-analyze in Teacher Mode";

    renderTabsForMode(activeMode);

    const codeLookup = {};
    const blocks = [];

    if (state.activeResultTab === "all") {
      if (activeMode === "teacher") {
        // Strict Teacher Mode 8-step order
        blocks.push(buildUnderstandProblemCard(analysis.thinking_process, "Step 1"));
        blocks.push(buildThinkingApproachCard(analysis.thinking_process, "Step 2"));
        blocks.push(buildCodeUnderstandingCard(analysis.code_understanding, "Step 3", "Explain What the Submitted Code Does"));
        blocks.push(buildCodeReviewCard(analysis.code_review, "Step 4", "Identify Mistakes & Review Issues", codeLookup));
        blocks.push(buildComplexityCard(analysis.complexity_analysis, "Step 5"));
        blocks.push(buildImprovementsCard(analysis.optimization, "Step 6"));
        blocks.push(buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "Step 7", codeLookup));
        blocks.push(buildLearningCard(analysis.learning_assistant, "Step 8"));
      } else {
        // Strict Direct Mode 5-step order
        blocks.push(buildCodeUnderstandingCard(analysis.code_understanding, "1", "Code Summary"));
        blocks.push(buildCodeReviewCard(analysis.code_review, "2", "Detected Issues", codeLookup));
        blocks.push(buildComplexityCard(analysis.complexity_analysis, "3"));
        blocks.push(buildImprovementsCard(analysis.optimization, "4"));
        blocks.push(buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "5", codeLookup));
      }
    } else if (state.activeResultTab === "understanding") {
      blocks.push(buildCodeUnderstandingCard(analysis.code_understanding, "", "Code Understanding"));
    } else if (state.activeResultTab === "thinking") {
      blocks.push(buildFullThinkingCard(analysis.thinking_process, ""));
      if (activeMode === "direct") {
        blocks.push(buildLearningCard(analysis.learning_assistant, ""));
      }
    } else if (state.activeResultTab === "review") {
      blocks.push(buildCodeReviewCard(analysis.code_review, "", "Intelligent Code Review", codeLookup));
    } else if (state.activeResultTab === "complexity") {
      blocks.push(buildComplexityCard(analysis.complexity_analysis, ""));
    } else if (state.activeResultTab === "optimization") {
      blocks.push(buildImprovementsCard(analysis.optimization, ""));
      blocks.push(buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "", codeLookup));
    } else if (state.activeResultTab === "learning") {
      blocks.push(buildLearningCard(analysis.learning_assistant, ""));
    }

    resultCardsContainer.innerHTML = blocks.join("");
    attachCopyHandlers(resultCardsContainer, codeLookup);
    renderDedicatedViews();
  }

  function buildEmptyDedicatedCard(title, description) {
    return `
      <div class="card">
        <h2>${escapeHtml(title)}</h2>
        <p class="muted-copy">${escapeHtml(description)}</p>
        <div class="action-row">
          <button type="button" class="btn btn-primary btn-sm goto-analyzer-btn">Go to Code Analyzer</button>
        </div>
      </div>
    `;
  }

  function renderDedicatedViews() {
    const analysis = state.lastAnalysis;
    if (!analysis) {
      dedicatedReviewContainer.innerHTML = buildEmptyDedicatedCard(
        "No Code Analyzed Yet",
        "Submit a snippet in the Code Analyzer to see line-by-line review findings here."
      );
      dedicatedComplexityContainer.innerHTML = buildEmptyDedicatedCard(
        "No Complexity Report Yet",
        "Analyze a program in the Code Analyzer to view Big O time and space estimates."
      );
      dedicatedOptimizationContainer.innerHTML = buildEmptyDedicatedCard(
        "No Optimization Comparison Yet",
        "Analyze a snippet in the Code Analyzer to compare original and improved implementations."
      );
      dedicatedLearningContainer.innerHTML = buildEmptyDedicatedCard(
        "No Learning Session Yet",
        "Analyze code first to generate tailored concepts, common mistakes, and practice questions."
      );

      document.querySelectorAll(".goto-analyzer-btn").forEach((btn) => {
        btn.addEventListener("click", () => navigateTo("analyzer"));
      });
      return;
    }

    const reviewLookup = {};
    dedicatedReviewContainer.innerHTML = buildCodeReviewCard(analysis.code_review, "", "Detailed Code Review", reviewLookup);
    attachCopyHandlers(dedicatedReviewContainer, reviewLookup);

    dedicatedComplexityContainer.innerHTML = buildComplexityCard(analysis.complexity_analysis, "");
    attachCopyHandlers(dedicatedComplexityContainer, {});

    const optLookup = {};
    dedicatedOptimizationContainer.innerHTML =
      buildImprovementsCard(analysis.optimization, "") +
      buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "", optLookup);
    attachCopyHandlers(dedicatedOptimizationContainer, optLookup);

    dedicatedLearningContainer.innerHTML = buildLearningCard(analysis.learning_assistant, "");
    attachCopyHandlers(dedicatedLearningContainer, {});
  }

  // SQLite Database History
  async function loadAndRenderHistory() {
    try {
      const response = await fetch("/api/history");
      if (!response.ok) {
        throw new Error("Failed to fetch history");
      }
      const data = await response.json();
      const items = Array.isArray(data.items) ? data.items : [];
      renderHistoryItems(items);
    } catch (_err) {
      recentHistoryContainer.innerHTML =
        "<p class=\"empty-state-text\">Unable to load saved analyses from the SQLite database.</p>";
    }
  }

  function renderHistoryItems(items) {
    if (!Array.isArray(items) || items.length === 0) {
      recentHistoryContainer.innerHTML =
        "<p class=\"empty-state-text\">No analyses saved in the database yet. Run your first analysis in the Code Analyzer.</p>";
      return;
    }

    recentHistoryContainer.innerHTML = items.map((item, idx) => `
      <div class="history-item">
        <div>
          <strong>${escapeHtml(item.language)} (${escapeHtml(item.mode === "direct" ? "Direct Mode" : "Teacher Mode")})</strong>
          <p class="muted-copy">${escapeHtml(item.summary)}</p>
          <span class="history-item-meta">${escapeHtml(item.created_at)}</span>
        </div>
        <div class="history-item-actions">
          <button type="button" class="btn btn-secondary btn-sm restore-history-btn" data-index="${idx}">Open</button>
          <button type="button" class="btn btn-secondary btn-sm delete-history-btn" data-id="${escapeHtml(item.id)}">Delete</button>
        </div>
      </div>
    `).join("");

    recentHistoryContainer.querySelectorAll(".restore-history-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-index"));
        const entry = items[idx];
        if (!entry) return;
        languageSelect.value = entry.selected_language || "python";
        problemInput.value = entry.problem_statement || "";
        codeEditor.value = entry.code || "";
        setMode(entry.mode || "teacher");
        updateEditorStatsAndLineNumbers();
        state.lastSubmittedCode = entry.code || "";
        state.lastSubmittedLanguage = entry.selected_language || "python";
        state.lastProblemStatement = entry.problem_statement || "";
        state.lastAnalysis = entry.analysis;
        state.activeResultTab = "all";
        renderAnalysisResults();
        navigateTo("analyzer");
      });
    });

    recentHistoryContainer.querySelectorAll(".delete-history-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const recordId = btn.getAttribute("data-id");
        if (!recordId) return;
        try {
          const res = await fetch(`/api/history/${encodeURIComponent(recordId)}`, { method: "DELETE" });
          if (res.ok) {
            await loadAndRenderHistory();
          }
        } catch (_err) {
          // Ignore network error
        }
      });
    });
  }

  clearHistoryBtn.addEventListener("click", async () => {
    try {
      await fetch("/api/history", { method: "DELETE" });
    } catch (_err) {
      // Ignore
    }
    await loadAndRenderHistory();
  });

  // Gemini API Key Setup Panel
  function showApiKeyStatus(message, isError) {
    if (!apiKeySetupStatus) return;
    apiKeySetupStatus.className = isError ? "alert-banner alert-error" : "alert-banner alert-success";
    apiKeySetupStatus.innerHTML = `<p>${escapeHtml(message)}</p>`;
  }

  if (toggleApiKeyPanelBtn && apiKeySetupPanel) {
    toggleApiKeyPanelBtn.addEventListener("click", () => {
      apiKeySetupPanel.classList.toggle("hidden");
    });
  }

  if (closeApiKeyPanelBtn && apiKeySetupPanel) {
    closeApiKeyPanelBtn.addEventListener("click", () => {
      apiKeySetupPanel.classList.add("hidden");
    });
  }

  if (saveApiKeyBtn && apiKeyInput) {
    saveApiKeyBtn.addEventListener("click", async () => {
      const candidateKey = (apiKeyInput.value || "").trim();
      if (!candidateKey) {
        showApiKeyStatus("Please paste your Google Gemini API key before saving.", true);
        return;
      }

      saveApiKeyBtn.disabled = true;
      saveApiKeyBtn.textContent = "Verifying...";
      try {
        const response = await fetch("/api/settings/api-key", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ api_key: candidateKey })
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || !data.saved) {
          const msg = (data && data.error) ? data.error : `Failed with status ${response.status}.`;
          showApiKeyStatus(msg, true);
          return;
        }

        apiKeyInput.value = "";
        APP_CONFIG.apiKeyConfigured = true;
        if (sidebarStatusDot) {
          sidebarStatusDot.classList.remove("dot-warn");
          sidebarStatusDot.classList.add("dot-ok");
        }
        if (sidebarStatusLabel) {
          sidebarStatusLabel.textContent = "Gemini API Ready";
        }
        if (toggleApiKeyPanelBtn) {
          toggleApiKeyPanelBtn.textContent = "Update API Key";
        }
        hideError();
        showApiKeyStatus("Gemini API key verified and saved to local .env. You can now analyze code.", false);
      } catch (_err) {
        showApiKeyStatus("Could not contact the local server to save the API key.", true);
      } finally {
        saveApiKeyBtn.disabled = false;
        saveApiKeyBtn.textContent = "Save & Verify Key";
      }
    });
  }

  // Submit Analysis
  async function runAnalysis() {
    hideError();
    const code = codeEditor.value || "";
    const language = languageSelect.value || "python";
    const problemStatement = problemInput.value || "";

    if (!code.trim()) {
      showError("Please paste or write source code before clicking Analyze Code.");
      return;
    }

    if (code.length > APP_CONFIG.maxCodeLength) {
      showError(`Code length exceeds the ${APP_CONFIG.maxCodeLength} character limit.`);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          code: code,
          language: language,
          mode: state.mode,
          problem_statement: problemStatement
        })
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.analysis) {
        const msg = (data && data.error)
          ? data.error
          : `Request failed with HTTP status ${response.status}.`;
        if (data && data.error_code === "MISSING_API_KEY" && apiKeySetupPanel) {
          apiKeySetupPanel.classList.remove("hidden");
        }
        showError(msg);
        return;
      }

      state.lastSubmittedCode = code;
      state.lastSubmittedLanguage = language;
      state.lastProblemStatement = problemStatement;
      state.lastAnalysis = data.analysis;
      state.activeResultTab = "all";

      renderAnalysisResults();
      loadAndRenderHistory();
    } catch (_err) {
      showError("Could not reach the AI CodeMentor server. Make sure the Flask app is running locally.");
    } finally {
      setLoading(false);
    }
  }

  analyzeBtn.addEventListener("click", runAnalysis);

  switchModeReanalyzeBtn.addEventListener("click", () => {
    const nextMode = state.mode === "teacher" ? "direct" : "teacher";
    setMode(nextMode);
    if (codeEditor.value.trim()) {
      runAnalysis();
    }
  });

  copyFullExplanationBtn.addEventListener("click", () => {
    copyTextToClipboard(resultCardsContainer.innerText, copyFullExplanationBtn);
  });

  // Initial render
  const initialHash = (window.location.hash || "").replace("#", "");
  if (initialHash && document.getElementById("view-" + initialHash)) {
    navigateTo(initialHash);
  }
  updateEditorStatsAndLineNumbers();
  loadAndRenderHistory();
  renderDedicatedViews();
})();
