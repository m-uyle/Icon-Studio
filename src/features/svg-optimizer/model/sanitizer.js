const DANGEROUS_ELEMENTS = new Set([
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "applet",
  "audio",
  "video",
  "canvas",
  "link",
  "meta",
  "base",
]);

const SMIL_ELEMENTS = new Set([
  "animate",
  "set",
  "animatetransform",
  "animatemotion",
  "animatecolor",
]);

const URL_ATTRS = new Set([
  "href",
  "xlink:href",
  "src",
  "data",
  "action",
  "formaction",
]);

const DANGEROUS_URI_RE = /^(?:javascript|vbscript|file):/iu;
const DANGEROUS_DATA_RE =
  /^data:(?!image\/(?:png|jpeg|jpg|gif|webp|avif);base64,)/iu;
const EXTERNAL_URL_RE = /^(?:https?:)?\/\//iu;
const CSS_IMPORT_RE = /@import\b[^;]*;?/giu;
const CSS_EXPRESSION_RE = /expression\s*\([^)]*\)/giu;
const CSS_JS_URL_RE =
  /url\s*\(\s*['"]?\s*(?:javascript:|vbscript:|data:text\/html|https?:|\/\/)[^)]*\)/giu;

const getTagName = (el) => (el.localName || el.tagName || "").toLowerCase();

const isDangerousUri = (value) => {
  if (!value) {
    return false;
  }
  const normalized = value.replaceAll(/\s+/gu, "").toLowerCase();
  return (
    DANGEROUS_URI_RE.test(normalized) || DANGEROUS_DATA_RE.test(normalized)
  );
};

const isExternalNetworkUri = (value) => {
  if (!value) {
    return false;
  }
  const trimmed = value.trim();
  return EXTERNAL_URL_RE.test(trimmed);
};

const sanitizeCssText = (cssText) => {
  if (!cssText) {
    return "";
  }
  return cssText
    .replaceAll(CSS_IMPORT_RE, "")
    .replaceAll(CSS_EXPRESSION_RE, "")
    .replaceAll(CSS_JS_URL_RE, "none")
    .trim();
};

const extractHashRef = (el) => {
  const href = el.getAttribute("href") || el.getAttribute("xlink:href") || "";
  if (!href.startsWith("#")) {
    return null;
  }
  return href.slice(1).trim() || null;
};

/**
 * Breaks circular <use> chains while preserving safe reusable <use> elements.
 */
export const removeCyclicUseElements = (doc) => {
  const idMap = new Map();
  for (const el of doc.querySelectorAll("[id]")) {
    const id = el.getAttribute("id");
    if (id && !idMap.has(id)) {
      idMap.set(id, el);
    }
  }

  const adj = new Map();
  for (const useEl of doc.querySelectorAll("use")) {
    const targetId = extractHashRef(useEl);
    if (!targetId) {
      continue;
    }
    const owner = useEl.closest("[id]");
    const ownerId = owner ? owner.getAttribute("id") : null;
    if (ownerId) {
      if (ownerId === targetId) {
        useEl.remove();
        continue;
      }
      if (!adj.has(ownerId)) {
        adj.set(ownerId, []);
      }
      adj.get(ownerId).push({ targetId, el: useEl });
    }
  }

  const visited = new Set();
  const inStack = new Set();
  const toRemove = new Set();

  const dfs = (id) => {
    visited.add(id);
    inStack.add(id);
    const edges = adj.get(id) || [];
    for (const edge of edges) {
      if (inStack.has(edge.targetId)) {
        toRemove.add(edge.el);
      } else if (!visited.has(edge.targetId) && adj.has(edge.targetId)) {
        dfs(edge.targetId);
      }
    }
    inStack.delete(id);
  };

  for (const id of adj.keys()) {
    if (!visited.has(id)) {
      dfs(id);
    }
  }

  for (const el of toRemove) {
    el.remove();
  }
};

const unwrapEmptyAnchors = (doc) => {
  for (const anchor of Array.from(doc.querySelectorAll("a"))) {
    const hasHref =
      anchor.hasAttribute("href") || anchor.hasAttribute("xlink:href");
    if (!hasHref && anchor.parentNode) {
      while (anchor.firstChild) {
        anchor.parentNode.insertBefore(anchor.firstChild, anchor);
      }
      anchor.remove();
    }
  }
};

export const strictSanitizeSvg = (doc) => {
  for (const el of Array.from(doc.querySelectorAll("*"))) {
    const tag = getTagName(el);
    if (DANGEROUS_ELEMENTS.has(tag)) {
      el.remove();
      continue;
    }
    if (tag === "image" || tag === "feimage") {
      const href =
        el.getAttribute("href") || el.getAttribute("xlink:href") || "";
      if (isExternalNetworkUri(href) || isDangerousUri(href)) {
        el.remove();
      }
    }
  }
};

export const sanitizeSvg = (doc, stripAnimations = false) => {
  for (const styleEl of Array.from(doc.querySelectorAll("style"))) {
    const cleaned = sanitizeCssText(styleEl.textContent || "");
    if (cleaned) {
      styleEl.textContent = cleaned;
    } else {
      styleEl.remove();
    }
  }

  for (const el of Array.from(doc.querySelectorAll("*"))) {
    const tag = getTagName(el);
    if (stripAnimations && SMIL_ELEMENTS.has(tag)) {
      el.remove();
      continue;
    }

    for (const attr of Array.from(el.attributes || [])) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        URL_ATTRS.has(name) &&
        (isDangerousUri(attr.value) || isExternalNetworkUri(attr.value))
      ) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (name === "style") {
        const sanitized = sanitizeCssText(attr.value);
        if (sanitized) {
          el.setAttribute("style", sanitized);
        } else {
          el.removeAttribute("style");
        }
      }
    }
  }

  unwrapEmptyAnchors(doc);
};

export const stripDangerousProlog = (rawSvg) =>
  rawSvg
    .replaceAll(/<!DOCTYPE[^[>]*\[[\s\S]*?\]>/giu, "")
    .replaceAll(/<!ENTITY[\s\S]*?>/giu, "");
