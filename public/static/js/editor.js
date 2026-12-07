import { basicSetup } from "codemirror";
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
  keymap,
} from "@codemirror/view";
import { Compartment, EditorState, StateEffect, StateField } from "@codemirror/state";
import { openSearchPanel } from "@codemirror/search";
import { oneDark } from "@codemirror/theme-one-dark";
import { python } from "@codemirror/lang-python";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { javascript } from "@codemirror/lang-javascript";

const slateTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#0a0e13",
      color: "#e6edf3",
      fontFamily: '"Cascadia Code", "JetBrains Mono", "Fira Code", Consolas, monospace',
      fontSize: "13.5px",
    },
    ".cm-content": {
      caretColor: "#58a6ff",
      padding: "10px 0",
    },
    ".cm-gutters": {
      backgroundColor: "#090d12",
      color: "#76889d",
      borderRight: "1px solid #242e3b",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(47, 129, 247, 0.08)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "#11161d",
      color: "#e6edf3",
    },
    "&.cm-focused .cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(47, 129, 247, 0.28)",
    },
    ".cm-panels": {
      backgroundColor: "#11161d",
      color: "#e6edf3",
      borderTop: "1px solid #242e3b",
    },
    ".cm-textfield": {
      backgroundColor: "#0a0e13",
      color: "#e6edf3",
      border: "1px solid #324052",
      borderRadius: "4px",
    },
    ".cm-button": {
      backgroundImage: "none",
      backgroundColor: "#161d26",
      color: "#e6edf3",
      border: "1px solid #324052",
      borderRadius: "4px",
    },
  },
  { dark: true }
);

const setReviewMarkersEffect = StateEffect.define();

class ReviewGutterMarker extends GutterMarker {
  constructor(severity, title) {
    super();
    this.severity = severity;
    this.title = title;
  }

  toDOM() {
    const el = document.createElement("span");
    el.className = `cm-review-dot cm-review-dot-${this.severity}`;
    el.title = this.title || "";
    return el;
  }
}

const reviewMarkersField = StateField.define({
  create() {
    return { decorations: Decoration.none, markers: [] };
  },
  update(value, tr) {
    let { decorations, markers } = value;
    if (tr.docChanged) {
      decorations = decorations.map(tr.changes);
    }
    for (const effect of tr.effects) {
      if (effect.is(setReviewMarkersEffect)) {
        markers = Array.isArray(effect.value) ? effect.value : [];
        const builder = [];
        const doc = tr.state.doc;
        const seenLines = new Set();
        const sorted = [...markers].sort((a, b) => a.line - b.line);
        for (const item of sorted) {
          if (!Number.isInteger(item.line) || item.line < 1 || item.line > doc.lines) {
            continue;
          }
          if (seenLines.has(item.line)) {
            continue;
          }
          seenLines.add(item.line);
          const lineObj = doc.line(item.line);
          builder.push(
            Decoration.line({
              attributes: { class: `cm-review-line cm-review-line-${item.severity}` },
            }).range(lineObj.from)
          );
        }
        decorations = Decoration.set(builder, true);
      }
    }
    return { decorations, markers };
  },
  provide: (field) => EditorView.decorations.from(field, (val) => val.decorations),
});

const reviewGutterExtension = gutter({
  class: "cm-review-gutter",
  lineMarker(view, line) {
    const lineNo = view.state.doc.lineAt(line.from).number;
    const markers = view.state.field(reviewMarkersField).markers;
    const match = markers.find((m) => m.line === lineNo);
    return match ? new ReviewGutterMarker(match.severity, match.message) : null;
  },
});

const languageCompartment = new Compartment();
const themeCompartment = new Compartment();

function resolveLangExtension(langKey) {
  switch ((langKey || "").toLowerCase()) {
    case "java":
      return java();
    case "c":
    case "cpp":
      return cpp();
    case "javascript":
      return javascript();
    case "python":
    default:
      return python();
  }
}

function resolveThemeExtension(themeKey) {
  return themeKey === "onedark" ? oneDark : slateTheme;
}

function initCodeMirror() {
  const host = document.getElementById("cmEditorHost");
  const fallbackWrap = document.getElementById("fallbackEditorContainer");
  const fallbackTextarea = document.getElementById("codeEditor");
  const langSelect = document.getElementById("languageSelect");
  const themeSelect = document.getElementById("editorThemeSelect");

  if (!host || !fallbackTextarea) {
    return;
  }

  const initialCode = fallbackTextarea.value || "";
  const initialLang = langSelect ? langSelect.value : "python";
  const initialTheme = themeSelect ? themeSelect.value : "slate";

  const view = new EditorView({
    state: EditorState.create({
      doc: initialCode,
      extensions: [
        basicSetup,
        languageCompartment.of(resolveLangExtension(initialLang)),
        themeCompartment.of(resolveThemeExtension(initialTheme)),
        reviewMarkersField,
        reviewGutterExtension,
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              window.dispatchEvent(new CustomEvent("cm-submit"));
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const text = update.state.doc.toString();
            fallbackTextarea.value = text;
            window.dispatchEvent(new CustomEvent("cm-change", { detail: { value: text } }));
          }
        }),
      ],
    }),
    parent: host,
  });

  host.classList.remove("hidden");
  if (fallbackWrap) {
    fallbackWrap.classList.add("hidden");
  }

  window.CodeMentorEditor = {
    isCodeMirror: true,
    getValue() {
      return view.state.doc.toString();
    },
    setValue(text) {
      const next = text || "";
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: next },
      });
      fallbackTextarea.value = next;
    },
    setLanguage(langKey) {
      view.dispatch({
        effects: languageCompartment.reconfigure(resolveLangExtension(langKey)),
      });
    },
    setTheme(themeKey) {
      view.dispatch({
        effects: themeCompartment.reconfigure(resolveThemeExtension(themeKey)),
      });
    },
    setMarkers(markers) {
      view.dispatch({
        effects: setReviewMarkersEffect.of(markers || []),
      });
    },
    scrollToLine(lineNumber) {
      const doc = view.state.doc;
      if (!Number.isInteger(lineNumber) || lineNumber < 1 || lineNumber > doc.lines) {
        return false;
      }
      const line = doc.line(lineNumber);
      view.dispatch({
        selection: { anchor: line.from, head: line.to },
        effects: EditorView.scrollIntoView(line.from, { y: "center" }),
      });
      view.focus();
      return true;
    },
    openSearch() {
      openSearchPanel(view);
      view.focus();
    },
  };

  window.dispatchEvent(new CustomEvent("cm-ready"));
}

initCodeMirror();
