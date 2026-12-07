(function () {
  "use strict";

  const PRIVATE_HISTORY_KEY = "ai_codementor_private_history_v1";
  const MAX_PRIVATE_HISTORY = 8;

  const APP_CONFIG = window.APP_CONFIG || {
    maxCodeLength: 20000,
    maxProblemLength: 3000,
    maxFollowupLength: 1000,
    apiKeyConfigured: false,
    isServerless: false,
    sharedServerHistoryEnabled: true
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
    isLoading: false,
    followupHistory: [],
    isFollowupLoading: false,
    walkthroughStepIdx: 0
  };

  // DOM Elements
  const sidebar = document.getElementById("sidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const sidebarToggleBtn = document.getElementById("sidebarToggleBtn");
  const navButtons = document.querySelectorAll("[data-nav]");
  const viewSections = document.querySelectorAll(".view-section");
  const workflowSteps = document.querySelectorAll("[data-workflow-tab]");

  const languageSelect = document.getElementById("languageSelect");
  const sampleSelect = document.getElementById("sampleSelect");
  const modeButtons = document.querySelectorAll(".mode-btn");
  const problemInput = document.getElementById("problemInput");
  const codeEditor = document.getElementById("codeEditor");
  const lineNumbers = document.getElementById("lineNumbers");
  const editorStats = document.getElementById("editorStats");
  const editorThemeSelect = document.getElementById("editorThemeSelect");
  const findReplaceBtn = document.getElementById("findReplaceBtn");
  const inlineReviewLegend = document.getElementById("inlineReviewLegend");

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

  const followupMessages = document.getElementById("followupMessages");
  const followupError = document.getElementById("followupError");
  const followupInput = document.getElementById("followupInput");
  const askFollowupBtn = document.getElementById("askFollowupBtn");
  const askFollowupBtnText = document.getElementById("askFollowupBtnText");
  const resetFollowupBtn = document.getElementById("resetFollowupBtn");
  const followupPromptChips = document.querySelectorAll(".followup-chip");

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

  // Editor Abstraction (CodeMirror 6 when available, synchronized textarea fallback)
  function getEditorCode() {
    if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
      return window.CodeMentorEditor.getValue();
    }
    return codeEditor.value || "";
  }

  function setEditorCode(text) {
    const next = text || "";
    if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
      window.CodeMentorEditor.setValue(next);
    } else {
      codeEditor.value = next;
    }
    updateEditorStatsAndLineNumbers();
  }

  function syncEditorLanguage(langKey) {
    if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
      window.CodeMentorEditor.setLanguage(langKey);
    }
  }

  function jumpToEditorLine(lineNumber) {
    if (!Number.isInteger(lineNumber) || lineNumber < 1) {
      return;
    }
    navigateTo("analyzer");
    if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
      window.CodeMentorEditor.scrollToLine(lineNumber);
      return;
    }
    const lines = (codeEditor.value || "").split("\n");
    if (lineNumber > lines.length) return;
    let offset = 0;
    for (let i = 0; i < lineNumber - 1; i++) {
      offset += lines[i].length + 1;
    }
    codeEditor.focus();
    codeEditor.setSelectionRange(offset, offset + lines[lineNumber - 1].length);
  }

  // Strictly parse verified line numbers; returns [] for uncertain/out-of-range lines.
  function parseVerifiedLineNumbers(lineRef, totalLines) {
    if (!lineRef || typeof lineRef !== "string") {
      return [];
    }
    const trimmed = lineRef.trim();
    if (/not\s+reliably\s+pinpointed|unknown|general|n\/a/i.test(trimmed)) {
      return [];
    }
    const rangeMatch = trimmed.match(/lines?\s*(\d+)\s*[-\u2013\u2014to]+\s*(\d+)/i);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start >= 1 && end >= start && end <= totalLines && end - start <= 15) {
        const list = [];
        for (let l = start; l <= end; l++) {
          list.push(l);
        }
        return list;
      }
      return [];
    }
    const singleMatch = trimmed.match(/^(?:line\s*)?(\d+)$/i);
    if (singleMatch) {
      const num = Number(singleMatch[1]);
      if (num >= 1 && num <= totalLines) {
        return [num];
      }
    }
    return [];
  }

  function mapIssueToMarkerSeverity(issue) {
    const sev = String(issue.severity || "").toLowerCase();
    const cat = String(issue.category || "").toLowerCase();
    if (sev === "high" || cat.includes("syntax") || cat.includes("logical")) {
      return "error";
    }
    if (sev === "medium" || cat.includes("runtime") || cat.includes("edge") || cat.includes("security")) {
      return "warning";
    }
    return "info";
  }

  function applyInlineReviewMarkers(issues, codeText) {
    const totalLines = (codeText || "").split("\n").length;
    const markers = [];
    if (Array.isArray(issues)) {
      issues.forEach((issue) => {
        const lines = parseVerifiedLineNumbers(issue.line_reference, totalLines);
        const markerSev = mapIssueToMarkerSeverity(issue);
        lines.forEach((lineNo) => {
          markers.push({
            line: lineNo,
            severity: markerSev,
            message: `${issue.title || "Issue"} (${issue.line_reference})`
          });
        });
      });
    }

    if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
      window.CodeMentorEditor.setMarkers(markers);
    }
    if (inlineReviewLegend) {
      inlineReviewLegend.classList.toggle("hidden", markers.length === 0);
    }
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

  workflowSteps.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tabId = btn.getAttribute("data-workflow-tab");
      if (!tabId) return;
      navigateTo("analyzer");
      if (state.lastAnalysis) {
        state.activeResultTab = tabId;
        renderAnalysisResults();
        resultsSection.scrollIntoView({ behavior: "auto", block: "start" });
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

  // Editor Events
  function updateEditorStatsAndLineNumbers() {
    const val = getEditorCode();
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
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      runAnalysis();
    }
  });

  window.addEventListener("cm-change", updateEditorStatsAndLineNumbers);
  window.addEventListener("cm-submit", runAnalysis);
  window.addEventListener("cm-ready", () => {
    syncEditorLanguage(languageSelect.value);
    if (state.lastAnalysis && state.lastAnalysis.code_review) {
      applyInlineReviewMarkers(state.lastAnalysis.code_review.issues, getEditorCode());
    }
    updateEditorStatsAndLineNumbers();
  });

  if (editorThemeSelect) {
    editorThemeSelect.addEventListener("change", () => {
      if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
        window.CodeMentorEditor.setTheme(editorThemeSelect.value);
      }
    });
  }

  if (findReplaceBtn) {
    findReplaceBtn.addEventListener("click", () => {
      if (window.CodeMentorEditor && window.CodeMentorEditor.isCodeMirror) {
        window.CodeMentorEditor.openSearch();
      } else {
        showError("Press Ctrl+F in your browser to search within the fallback editor.");
      }
    });
  }

  languageSelect.addEventListener("change", () => {
    syncEditorLanguage(languageSelect.value);
  });

  function loadSample(key) {
    const sample = SAMPLE_SNIPPETS[key];
    if (!sample) return;
    languageSelect.value = sample.language;
    syncEditorLanguage(sample.language);
    problemInput.value = sample.problem;
    setEditorCode(sample.code);
    applyInlineReviewMarkers([], sample.code);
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
      setEditorCode(text);
    } catch (_err) {
      showError("Clipboard access was denied by the browser. Use Ctrl+V inside the code editor.");
    }
  });

  clearCodeBtn.addEventListener("click", () => {
    setEditorCode("");
    problemInput.value = "";
    sampleSelect.value = "";
    applyInlineReviewMarkers([], "");
    resetFollowupConversation();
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

  // Card Builders
  function attachCardHandlers(container, codeLookup) {
    container.querySelectorAll(".copy-code-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-copy-id");
        copyTextToClipboard(codeLookup[key] || "", btn);
      });
    });

    container.querySelectorAll(".copy-section-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".card");
        if (card) {
          copyTextToClipboard(card.innerText, btn);
        }
      });
    });

    container.querySelectorAll(".practice-toggle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panel = document.getElementById(btn.getAttribute("data-target"));
        if (panel) {
          panel.classList.toggle("hidden");
        }
      });
    });

    container.querySelectorAll(".issue-jump-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lineNo = Number(btn.getAttribute("data-line"));
        if (Number.isInteger(lineNo) && lineNo >= 1) {
          jumpToEditorLine(lineNo);
        }
      });
    });

    attachComplexityChartHandlers(container);
    attachWalkthroughHandlers(container);
  }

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

    const totalLines = (state.lastSubmittedCode || getEditorCode()).split("\n").length;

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
        const verifiedLines = parseVerifiedLineNumbers(issue.line_reference, totalLines);
        const lineBadgeText = verifiedLines.length > 0 ? issue.line_reference : "General / Unpinpointed";
        const jumpBtnHtml = verifiedLines.length > 0
          ? `<button type="button" class="btn btn-secondary btn-sm issue-jump-btn" data-line="${verifiedLines[0]}">Jump to Line ${verifiedLines[0]}</button>`
          : "";
        return `
          <div class="issue-card ${verifiedLines.length > 0 ? "issue-card-clickable" : ""}">
            <div class="issue-head">
              <strong>${escapeHtml(issue.title)}</strong>
              <div class="issue-meta">
                <span class="badge ${severityBadgeClass(issue.severity)}">${escapeHtml(issue.severity.toUpperCase())}</span>
                <span class="badge badge-neutral">${escapeHtml(issue.category)}</span>
                <span class="badge badge-neutral">${escapeHtml(lineBadgeText)}</span>
              </div>
            </div>
            <p><strong>Why it is a problem:</strong> ${escapeHtml(issue.why_it_is_a_problem)}</p>
            <p><strong>How to fix:</strong> ${escapeHtml(issue.how_to_fix)}</p>
            ${jumpBtnHtml}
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

  function detectComplexityBucket(worstCaseText) {
    const t = String(worstCaseText || "").toLowerCase().replace(/\s+/g, "");
    if (t.includes("2^n") || t.includes("2**n") || t.includes("exponential")) return "O(2^n)";
    if (t.includes("n^2") || t.includes("n**2") || t.includes("n*n") || t.includes("r*c") || t.includes("m*n")) return "O(n^2)";
    if (t.includes("nlogn") || t.includes("n*logn")) return "O(n log n)";
    if (t.includes("logn")) return "O(log n)";
    if (t.includes("o(1)") || t.includes("constant")) return "O(1)";
    if (t.includes("o(n)") || t.includes("linear")) return "O(n)";
    return "";
  }

  function computeGrowthOps(n) {
    const logVal = Math.max(1, Math.round(Math.log2(Math.max(2, n))));
    const expVal = n <= 20 ? Math.pow(2, n) : Number.POSITIVE_INFINITY;
    return [
      { label: "O(1)", ops: 1 },
      { label: "O(log n)", ops: logVal },
      { label: "O(n)", ops: n },
      { label: "O(n log n)", ops: n * logVal },
      { label: "O(n^2)", ops: n * n },
      { label: "O(2^n)", ops: expVal }
    ];
  }

  function renderBigOBarsHtml(n, activeBucket) {
    const rows = computeGrowthOps(n);
    const maxLog = Math.log10(Math.max(10, n * n));
    return rows.map((row) => {
      const isActive = row.label === activeBucket;
      const opsText = Number.isFinite(row.ops) ? row.ops.toLocaleString() + " ops" : "> 1,000,000 ops";
      const pct = Number.isFinite(row.ops)
        ? Math.max(4, Math.min(100, Math.round((Math.log10(Math.max(1, row.ops)) / maxLog) * 100)))
        : 100;
      return `
        <div class="bigo-bar-row">
          <span class="bigo-bar-label ${isActive ? "active-class" : ""}">${escapeHtml(row.label)}</span>
          <div class="bigo-bar-track">
            <div class="bigo-bar-fill ${isActive ? "active-class" : ""}" style="width: ${pct}%;"></div>
          </div>
          <span class="bigo-bar-ops">${escapeHtml(opsText)}</span>
        </div>
      `;
    }).join("");
  }

  function attachComplexityChartHandlers(container) {
    container.querySelectorAll(".bigo-n-slider").forEach((slider) => {
      slider.addEventListener("input", () => {
        const n = Number(slider.value) || 50;
        const wrap = slider.closest(".bigo-chart-wrap");
        if (!wrap) return;
        const nLabel = wrap.querySelector(".bigo-n-value");
        const barsEl = wrap.querySelector(".bigo-bars");
        const activeBucket = wrap.getAttribute("data-active-bucket") || "";
        if (nLabel) nLabel.textContent = String(n);
        if (barsEl) barsEl.innerHTML = renderBigOBarsHtml(n, activeBucket);
      });
    });
  }

  function buildComplexityCard(comp, stepLabel) {
    const activeBucket = detectComplexityBucket(comp.worst_case_time);
    const initialN = 50;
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

        <div class="bigo-chart-wrap" data-active-bucket="${escapeHtml(activeBucket)}">
          <div class="bigo-controls">
            <div>
              <strong>Interactive Big O Growth Comparison</strong>
              <p class="muted-copy">Theoretical operation count comparison only (not measured execution runtime).${activeBucket ? ` Highlighted: ${escapeHtml(activeBucket)}` : ""}</p>
            </div>
            <label class="bigo-slider-wrap">
              <span>Input size <code>n = <span class="bigo-n-value">${initialN}</span></code></span>
              <input type="range" class="bigo-n-slider" min="10" max="500" step="10" value="${initialN}">
            </label>
          </div>
          <div class="bigo-bars">
            ${renderBigOBarsHtml(initialN, activeBucket)}
          </div>
        </div>

        <p>${escapeHtml(comp.explanation)}</p>
        <h4>Dominant Operations &amp; Bottlenecks</h4>
        ${formatList(comp.bottlenecks)}
        <p><strong>Theoretical vs. Measured Performance:</strong> ${escapeHtml(comp.theoretical_vs_measured_note)}</p>
        <h4>Complexity Assumptions</h4>
        ${formatList(comp.assumptions)}
      </div>
    `;
  }

  function buildVisualWalkthroughCard(walkthrough) {
    if (!walkthrough || !Array.isArray(walkthrough.steps) || walkthrough.steps.length === 0) {
      return "";
    }
    const total = walkthrough.steps.length;
    const idx = Math.max(0, Math.min(state.walkthroughStepIdx, total - 1));
    const step = walkthrough.steps[idx];
    const totalLines = (state.lastSubmittedCode || getEditorCode()).split("\n").length;
    const verifiedLines = parseVerifiedLineNumbers(step.line_reference, totalLines);
    const jumpHtml = verifiedLines.length > 0
      ? `<button type="button" class="btn btn-secondary btn-sm issue-jump-btn" data-line="${verifiedLines[0]}">Show Line ${verifiedLines[0]}</button>`
      : "";

    return `
      <div class="card walkthrough-card">
        <div class="card-header">
          <div>
            <h3>Visual Code Walkthrough: ${escapeHtml(walkthrough.suitable_pattern || "Conceptual Trace")}</h3>
            <p class="muted-copy">Sample input: <code>${escapeHtml(walkthrough.sample_input)}</code></p>
          </div>
          <span class="badge badge-info">Conceptual Walkthrough (Not Actual Execution)</span>
        </div>
        <p class="muted-copy">${escapeHtml(walkthrough.disclaimer || "Conceptual walkthrough based on static code reading, not actual program execution.")}</p>
        <div class="walkthrough-box">
          <div class="walkthrough-controls">
            <button type="button" class="btn btn-secondary btn-sm wt-prev-btn" ${idx === 0 ? "disabled" : ""}>Previous Step</button>
            <button type="button" class="btn btn-secondary btn-sm wt-next-btn" ${idx >= total - 1 ? "disabled" : ""}>Next Step</button>
            <button type="button" class="btn btn-secondary btn-sm wt-reset-btn">Reset</button>
            ${jumpHtml}
            <span class="walkthrough-step-counter">Step ${idx + 1} of ${total}</span>
          </div>
          <p><strong>Action (${escapeHtml(step.line_reference)}):</strong> ${escapeHtml(step.action)}</p>
          <div class="walkthrough-vars"><strong>Variables State:</strong> ${escapeHtml(step.variables_state)}</div>
        </div>
      </div>
    `;
  }

  function attachWalkthroughHandlers(container) {
    const wt = state.lastAnalysis && state.lastAnalysis.visual_walkthrough;
    if (!wt || !Array.isArray(wt.steps) || wt.steps.length === 0) return;

    const prevBtn = container.querySelector(".wt-prev-btn");
    const nextBtn = container.querySelector(".wt-next-btn");
    const resetBtn = container.querySelector(".wt-reset-btn");

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (state.walkthroughStepIdx > 0) {
          state.walkthroughStepIdx -= 1;
          renderAnalysisResults();
        }
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (state.walkthroughStepIdx < wt.steps.length - 1) {
          state.walkthroughStepIdx += 1;
          renderAnalysisResults();
        }
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.walkthroughStepIdx = 0;
        renderAnalysisResults();
      });
    }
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
      { id: "learning", label: "Learning & Walkthrough" }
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

    workflowSteps.forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-workflow-tab") === state.activeResultTab);
    });
  }

  function renderAnalysisResults() {
    const analysis = state.lastAnalysis;
    if (!analysis) {
      resultsSection.classList.add("hidden");
      applyInlineReviewMarkers([], getEditorCode());
      renderDedicatedViews();
      return;
    }

    const activeMode = analysis.mode === "direct" ? "direct" : "teacher";
    resultsSection.classList.remove("hidden");
    resultsModeEyebrow.textContent = activeMode === "direct" ? "Direct Mode Analysis" : "Teacher Mode Analysis";
    resultsTitle.textContent = `${analysis.code_understanding.detected_language} Code Analysis`;
    switchModeReanalyzeBtn.textContent =
      activeMode === "teacher" ? "Re-analyze in Direct Mode" : "Re-analyze in Teacher Mode";

    applyInlineReviewMarkers(analysis.code_review.issues, state.lastSubmittedCode);
    renderTabsForMode(activeMode);

    const codeLookup = {};
    const blocks = [];

    if (state.activeResultTab === "all") {
      if (activeMode === "teacher") {
        blocks.push(buildUnderstandProblemCard(analysis.thinking_process, "Step 1"));
        blocks.push(buildThinkingApproachCard(analysis.thinking_process, "Step 2"));
        blocks.push(buildCodeUnderstandingCard(analysis.code_understanding, "Step 3", "Explain What the Submitted Code Does"));
        blocks.push(buildVisualWalkthroughCard(analysis.visual_walkthrough));
        blocks.push(buildCodeReviewCard(analysis.code_review, "Step 4", "Identify Mistakes & Review Issues", codeLookup));
        blocks.push(buildComplexityCard(analysis.complexity_analysis, "Step 5"));
        blocks.push(buildImprovementsCard(analysis.optimization, "Step 6"));
        blocks.push(buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "Step 7", codeLookup));
        blocks.push(buildLearningCard(analysis.learning_assistant, "Step 8"));
      } else {
        blocks.push(buildCodeUnderstandingCard(analysis.code_understanding, "1", "Code Summary"));
        blocks.push(buildCodeReviewCard(analysis.code_review, "2", "Detected Issues", codeLookup));
        blocks.push(buildComplexityCard(analysis.complexity_analysis, "3"));
        blocks.push(buildImprovementsCard(analysis.optimization, "4"));
        blocks.push(buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "5", codeLookup));
        blocks.push(buildVisualWalkthroughCard(analysis.visual_walkthrough));
      }
    } else if (state.activeResultTab === "understanding") {
      blocks.push(buildCodeUnderstandingCard(analysis.code_understanding, "", "Code Understanding"));
      blocks.push(buildVisualWalkthroughCard(analysis.visual_walkthrough));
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
      blocks.push(buildVisualWalkthroughCard(analysis.visual_walkthrough));
      blocks.push(buildLearningCard(analysis.learning_assistant, ""));
    }

    resultCardsContainer.innerHTML = blocks.join("");
    attachCardHandlers(resultCardsContainer, codeLookup);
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
    attachCardHandlers(dedicatedReviewContainer, reviewLookup);

    dedicatedComplexityContainer.innerHTML = buildComplexityCard(analysis.complexity_analysis, "");
    attachCardHandlers(dedicatedComplexityContainer, {});

    const optLookup = {};
    dedicatedOptimizationContainer.innerHTML =
      buildImprovementsCard(analysis.optimization, "") +
      buildOptimizedCodeCard(analysis.optimization, state.lastSubmittedCode, "", optLookup);
    attachCardHandlers(dedicatedOptimizationContainer, optLookup);

    dedicatedLearningContainer.innerHTML =
      buildVisualWalkthroughCard(analysis.visual_walkthrough) +
      buildLearningCard(analysis.learning_assistant, "");
    attachCardHandlers(dedicatedLearningContainer, {});
  }

  // History Storage (Local SQLite when enabled locally; Private Browser localStorage on public Vercel)
  function loadPrivateBrowserHistory() {
    try {
      const raw = localStorage.getItem(PRIVATE_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      return [];
    }
  }

  function savePrivateBrowserHistory(code, language, problemStatement, analysis) {
    try {
      const existing = loadPrivateBrowserHistory();
      const entry = {
        id: String(Date.now()),
        created_at: new Date().toLocaleString(),
        language: analysis.code_understanding.detected_language || language,
        selected_language: language,
        mode: analysis.mode,
        problem_statement: problemStatement,
        code: code,
        summary: analysis.code_understanding.summary,
        analysis: analysis
      };
      const updated = [entry].concat(existing).slice(0, MAX_PRIVATE_HISTORY);
      localStorage.setItem(PRIVATE_HISTORY_KEY, JSON.stringify(updated));
    } catch (_err) {
      // Ignore storage quota issues
    }
  }

  async function loadAndRenderHistory() {
    if (!APP_CONFIG.sharedServerHistoryEnabled) {
      renderHistoryItems(loadPrivateBrowserHistory(), false);
      return;
    }
    try {
      const response = await fetch("/api/history");
      if (!response.ok) {
        throw new Error("Failed to fetch history");
      }
      const data = await response.json();
      if (data.shared_server_history_enabled === false) {
        renderHistoryItems(loadPrivateBrowserHistory(), false);
        return;
      }
      const items = Array.isArray(data.items) ? data.items : [];
      renderHistoryItems(items, true);
    } catch (_err) {
      recentHistoryContainer.innerHTML =
        "<p class=\"empty-state-text\">Unable to load saved analyses from the local database.</p>";
    }
  }

  function renderHistoryItems(items, isServerBacked) {
    if (!Array.isArray(items) || items.length === 0) {
      recentHistoryContainer.innerHTML = isServerBacked
        ? "<p class=\"empty-state-text\">No analyses saved in your local database yet. Run your first analysis in the Code Analyzer.</p>"
        : "<p class=\"empty-state-text\">No analyses saved in your browser yet. Run your first analysis in the Code Analyzer.</p>";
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
          <button type="button" class="btn btn-secondary btn-sm delete-history-btn" data-id="${escapeHtml(item.id)}" data-index="${idx}">Delete</button>
        </div>
      </div>
    `).join("");

    recentHistoryContainer.querySelectorAll(".restore-history-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-index"));
        const entry = items[idx];
        if (!entry) return;
        const selectedLang = entry.selected_language || "python";
        languageSelect.value = selectedLang;
        syncEditorLanguage(selectedLang);
        problemInput.value = entry.problem_statement || "";
        setEditorCode(entry.code || "");
        setMode(entry.mode || "teacher");
        state.lastSubmittedCode = entry.code || "";
        state.lastSubmittedLanguage = selectedLang;
        state.lastProblemStatement = entry.problem_statement || "";
        state.lastAnalysis = entry.analysis;
        state.activeResultTab = "all";
        state.walkthroughStepIdx = 0;
        resetFollowupConversation();
        renderAnalysisResults();
        navigateTo("analyzer");
      });
    });

    recentHistoryContainer.querySelectorAll(".delete-history-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!isServerBacked) {
          const idx = Number(btn.getAttribute("data-index"));
          const current = loadPrivateBrowserHistory();
          current.splice(idx, 1);
          localStorage.setItem(PRIVATE_HISTORY_KEY, JSON.stringify(current));
          renderHistoryItems(current, false);
          return;
        }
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
    if (!APP_CONFIG.sharedServerHistoryEnabled) {
      try {
        localStorage.removeItem(PRIVATE_HISTORY_KEY);
      } catch (_err) {
        // Ignore
      }
      renderHistoryItems([], false);
      return;
    }
    try {
      await fetch("/api/history", { method: "DELETE" });
    } catch (_err) {
      // Ignore
    }
    await loadAndRenderHistory();
  });

  // Gemini API Key Setup Panel (Localhost Only)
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

  // Ask AI Follow-Up Mentor
  function showFollowupError(msg) {
    if (!followupError) return;
    followupError.innerHTML = `<p>${escapeHtml(msg)}</p>`;
    followupError.classList.remove("hidden");
  }

  function hideFollowupError() {
    if (!followupError) return;
    followupError.innerHTML = "";
    followupError.classList.add("hidden");
  }

  function resetFollowupConversation() {
    state.followupHistory = [];
    if (followupMessages) {
      followupMessages.innerHTML = "";
    }
    if (followupInput) {
      followupInput.value = "";
    }
    hideFollowupError();
  }

  function renderFollowupMessages() {
    if (!followupMessages) return;
    followupMessages.innerHTML = state.followupHistory.map((turn) => `
      <div class="followup-msg ${turn.role === "user" ? "followup-msg-user" : "followup-msg-mentor"}">
        <div class="followup-msg-role">${turn.role === "user" ? "You" : "AI CodeMentor"}</div>
        <p>${escapeHtml(turn.content)}</p>
        ${turn.key_concept ? `<p class="muted-copy"><strong>Concept:</strong> ${escapeHtml(turn.key_concept)}</p>` : ""}
      </div>
    `).join("");
  }

  async function submitFollowupQuestion(customQuestion) {
    if (state.isFollowupLoading) return;
    hideFollowupError();
    if (!state.lastAnalysis) {
      showFollowupError("Analyze a code snippet first before asking follow-up questions.");
      return;
    }

    const question = (customQuestion !== undefined ? customQuestion : (followupInput ? followupInput.value : "")).trim();
    if (!question) {
      showFollowupError("Please enter a question for the AI mentor.");
      return;
    }

    state.isFollowupLoading = true;
    if (askFollowupBtn) askFollowupBtn.disabled = true;
    if (askFollowupBtnText) askFollowupBtnText.textContent = "Thinking...";

    const summaryContext = [
      "Language: " + state.lastAnalysis.code_understanding.detected_language,
      "Summary: " + state.lastAnalysis.code_understanding.summary,
      "Complexity: " + state.lastAnalysis.complexity_analysis.worst_case_time,
      "Optimization: " + state.lastAnalysis.optimization.improved_complexity_summary
    ].join(" | ");

    try {
      const response = await fetch("/api/followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question,
          code: state.lastSubmittedCode || getEditorCode(),
          language: state.lastSubmittedLanguage || languageSelect.value,
          mode: state.mode,
          analysis_summary: summaryContext,
          history: state.followupHistory.map((t) => ({ role: t.role, content: t.content }))
        })
      });

      const data = await response.json().catch(() => null);
      if (!response.ok || !data || !data.followup) {
        const msg = (data && data.error) ? data.error : `Request failed with status ${response.status}.`;
        showFollowupError(msg);
        return;
      }

      state.followupHistory.push({ role: "user", content: question });
      state.followupHistory.push({
        role: "mentor",
        content: data.followup.answer,
        key_concept: data.followup.key_concept || ""
      });
      if (followupInput) {
        followupInput.value = "";
      }
      renderFollowupMessages();
    } catch (_err) {
      showFollowupError("Could not contact the server for follow-up mentoring.");
    } finally {
      state.isFollowupLoading = false;
      if (askFollowupBtn) askFollowupBtn.disabled = false;
      if (askFollowupBtnText) askFollowupBtnText.textContent = "Ask Mentor";
    }
  }

  if (askFollowupBtn) {
    askFollowupBtn.addEventListener("click", () => submitFollowupQuestion());
  }

  if (followupInput) {
    followupInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submitFollowupQuestion();
      }
    });
  }

  if (resetFollowupBtn) {
    resetFollowupBtn.addEventListener("click", resetFollowupConversation);
  }

  followupPromptChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const q = chip.getAttribute("data-question");
      if (q) {
        if (followupInput) followupInput.value = q;
        submitFollowupQuestion(q);
      }
    });
  });

  // Submit Analysis
  async function runAnalysis() {
    if (state.isLoading) return;
    hideError();
    const code = getEditorCode();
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
      state.walkthroughStepIdx = 0;
      resetFollowupConversation();

      if (!APP_CONFIG.sharedServerHistoryEnabled) {
        savePrivateBrowserHistory(code, language, problemStatement, data.analysis);
      }

      renderAnalysisResults();
      loadAndRenderHistory();
    } catch (_err) {
      showError("Could not reach the AI CodeMentor server. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  analyzeBtn.addEventListener("click", runAnalysis);

  switchModeReanalyzeBtn.addEventListener("click", () => {
    const nextMode = state.mode === "teacher" ? "direct" : "teacher";
    setMode(nextMode);
    if (getEditorCode().trim()) {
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
