import { escapeHtml } from "../../../shared/lib/index.js";
import { renderIcon } from "../../../shared/ui/index.js";

let cachedPrism = null;

const loadPrism = async () => {
  if (!cachedPrism) {
    const mod = await import("prismjs");
    cachedPrism = mod.default || mod;
    if (!cachedPrism.languages?.markup) {
      await import("prismjs/components/prism-markup");
    }
  }
  return cachedPrism;
};

const formatPrettyXml = (xml) => {
  if (!xml) {
    return "";
  }
  let formatted = "";
  let indent = 0;
  const parts = xml.replaceAll(/>\s*</gu, ">\n<").split("\n");
  for (const rawLine of parts) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    if (/^<\/\w/u.test(line)) {
      indent = Math.max(0, indent - 1);
    }
    formatted += `${"  ".repeat(indent)}${line}\n`;
    if (
      /^<\w[^>]*[^/]>$/u.test(line) &&
      !/<\/\w+>$/u.test(line) &&
      !/^<(?:title|desc|style)\b/iu.test(line)
    ) {
      indent++;
    }
  }
  return formatted.trim();
};

const MAX_REGEX_LENGTH = 160;
const DEBOUNCE_INPUT_MS = 280;
const UNSAFE_REGEX_RE = /\([^)]*[+*][^)]*\)[+*]/u;

const compileSafeSearchRegex = (pattern) => {
  if (!pattern || pattern.length > MAX_REGEX_LENGTH) {
    return null;
  }
  if (UNSAFE_REGEX_RE.test(pattern)) {
    return null;
  }
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  return new RegExp(pattern, "gu");
};

const renderGutterLines = (gutterEl, text) => {
  if (!gutterEl) {
    return;
  }
  const lines = text ? text.split("\n").length : 1;
  gutterEl.textContent = Array.from({ length: lines }, (_, i) => i + 1).join(
    "\n"
  );
};

export const initCodeEditorPane = (
  containerEl,
  {
    editable = false,
    enableFind = false,
    onChange,
    onToggleCollapse,
    onNotify,
  } = {}
) => {
  if (!containerEl) {
    return { setCode: () => {}, setCollapsed: () => {}, destroy: () => {} };
  }

  const ac = new AbortController();
  const { signal } = ac;

  let currentCode = "";
  let debounceTimer = null;

  containerEl.innerHTML = `
    <div class="opt-code-pane is-wrap">
      <div class="opt-code-pane__body ui-scroll">
        <div class="opt-code-pane__gutter" aria-hidden="true" data-el="gutter">1</div>
        <div class="opt-code-pane__editor-wrap">
          <pre class="opt-code-pane__pre" aria-hidden="true"><code data-el="code"></code></pre>
          ${
            editable
              ? `<textarea
                  aria-label="Source SVG code editor"
                  autocapitalize="off"
                  autocomplete="off"
                  class="opt-code-pane__textarea"
                  data-el="textarea"
                  spellcheck="false"
                ></textarea>`
              : ""
          }
        </div>
      </div>
      ${
        enableFind
          ? `<div class="opt-code-pane__find is-hidden" data-el="findBar">
              <input class="opt-code-pane__find-input" data-el="findPattern" placeholder="Regex find…" type="text" aria-label="Regex search pattern">
              <input class="opt-code-pane__find-input" data-el="findReplace" placeholder="Replace…" type="text" aria-label="Replace text">
              <button class="opt-code-pane__btn opt-code-pane__apply-btn" data-action="replaceAll" type="button">Apply</button>
            </div>`
          : ""
      }
      <div class="opt-code-pane__bar">
        <div class="opt-code-pane__left">
          <button
            aria-expanded="true"
            aria-label="Toggle code panel"
            class="opt-code-pane__btn"
            data-action="collapse"
            type="button"
          >
            <span class="opt-code-pane__chevron" aria-hidden="true">${renderIcon("chevronDown")}</span>
          </button>
        </div>
        <div class="opt-code-pane__actions">
          ${
            enableFind
              ? `<button aria-pressed="false" class="opt-code-pane__btn" data-action="find" type="button">Find</button>`
              : ""
          }
        </div>
      </div>
    </div>
  `;

  const pane = containerEl.querySelector(".opt-code-pane");
  const gutterEl = containerEl.querySelector('[data-el="gutter"]');
  const codeEl = containerEl.querySelector('[data-el="code"]');
  const textareaEl = containerEl.querySelector('[data-el="textarea"]');
  const btnCollapse = containerEl.querySelector('[data-action="collapse"]');
  const btnFind = containerEl.querySelector('[data-action="find"]');
  const findBar = containerEl.querySelector('[data-el="findBar"]');
  const findPattern = containerEl.querySelector('[data-el="findPattern"]');
  const findReplace = containerEl.querySelector('[data-el="findReplace"]');
  const btnReplaceAll = containerEl.querySelector('[data-action="replaceAll"]');

  const renderHighlighted = async () => {
    const display = editable ? currentCode : formatPrettyXml(currentCode);
    const preDisplay = display.endsWith("\n") ? `${display} ` : display;
    renderGutterLines(gutterEl, display);
    if (
      textareaEl &&
      document.activeElement !== textareaEl &&
      textareaEl.value !== display
    ) {
      textareaEl.value = display;
    }
    if (!codeEl) {
      return;
    }
    codeEl.innerHTML = escapeHtml(preDisplay);
    try {
      const prism = await loadPrism();
      if (prism?.languages?.markup) {
        const html = prism.highlight(display, prism.languages.markup, "markup");
        codeEl.innerHTML = display.endsWith("\n") ? `${html} ` : html;
      }
    } catch {
      codeEl.textContent = preDisplay;
    }
  };

  const setCollapsed = (collapsed) => {
    pane?.classList.toggle("is-collapsed", Boolean(collapsed));
    btnCollapse?.setAttribute("aria-expanded", collapsed ? "false" : "true");
  };

  btnCollapse?.addEventListener(
    "click",
    () => {
      const nextCollapsed = !pane?.classList.contains("is-collapsed");
      setCollapsed(nextCollapsed);
      onToggleCollapse?.(nextCollapsed);
    },
    { signal }
  );

  btnFind?.addEventListener(
    "click",
    () => {
      const willOpen = findBar?.classList.contains("is-hidden");
      findBar?.classList.toggle("is-hidden", !willOpen);
      btnFind.setAttribute("aria-pressed", willOpen ? "true" : "false");
      if (willOpen) {
        findPattern?.focus();
      }
    },
    { signal }
  );

  btnReplaceAll?.addEventListener(
    "click",
    () => {
      const pattern = findPattern?.value || "";
      if (!pattern) {
        return;
      }
      try {
        const re = compileSafeSearchRegex(pattern);
        if (!re) {
          onNotify?.("Pattern is too long or unsafe for regex search");
          return;
        }
        const replacement = findReplace?.value || "";
        const next = currentCode.replaceAll(re, replacement);
        currentCode = next;
        if (textareaEl) {
          textareaEl.value = next;
        }
        void renderHighlighted();
        onChange?.(next);
        onNotify?.("Replaced matches in source SVG");
      } catch {
        onNotify?.("Invalid regex pattern");
      }
    },
    { signal }
  );

  findReplace?.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        btnReplaceAll?.click();
      }
    },
    { signal }
  );

  textareaEl?.addEventListener(
    "input",
    () => {
      currentCode = textareaEl.value;
      const preDisplay = currentCode.endsWith("\n")
        ? `${currentCode} `
        : currentCode;
      renderGutterLines(gutterEl, currentCode);
      if (codeEl) {
        codeEl.innerHTML = escapeHtml(preDisplay);
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        void renderHighlighted();
        onChange?.(currentCode);
      }, DEBOUNCE_INPUT_MS);
    },
    { signal }
  );

  const setCode = (code) => {
    currentCode = code || "";
    void renderHighlighted();
  };

  const destroy = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    ac.abort();
  };

  return { setCode, setCollapsed, destroy };
};
