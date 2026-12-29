const PATH_COMMAND_COUNTS = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
};

const URL_FUNC_RE = /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/giu;
const EXTERNAL_CSS_RE = /url\(\s*['"]?(?:https?:|\/\/)/iu;
const IMPORTANT_RE = /!important\b/iu;
const PATH_TOKEN_RE =
  /([a-zA-Z])|([+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?|NaN|Infinity)/gu;

const validatePathData = (d) => {
  if (!d || typeof d !== "string") {
    return null;
  }
  if (/\b(?:NaN|Infinity)\b/iu.test(d)) {
    return "Path contains NaN or Infinity coordinates";
  }

  const tokens = Array.from(d.matchAll(PATH_TOKEN_RE), (m) => m[0]);
  let currentCmd = null;
  let numCount = 0;

  const checkCount = () => {
    if (!currentCmd) {
      return null;
    }
    const upper = currentCmd.toUpperCase();
    const expected = PATH_COMMAND_COUNTS[upper];
    if (expected === undefined) {
      return `Unknown path command "${currentCmd}"`;
    }
    if (expected === 0 && numCount > 0) {
      return `Unexpected arguments after "${currentCmd}"`;
    }
    if (expected > 0 && numCount > 0 && numCount % expected !== 0) {
      return `Command "${currentCmd}" has ${numCount} args (expected multiple of ${expected})`;
    }
    return null;
  };

  for (const token of tokens) {
    if (/^[a-zA-Z]$/u.test(token)) {
      const err = checkCount();
      if (err) {
        return err;
      }
      if (!(token.toUpperCase() in PATH_COMMAND_COUNTS)) {
        return `Invalid path command "${token}"`;
      }
      currentCmd = token;
      numCount = 0;
    } else {
      numCount++;
    }
  }

  return checkCount();
};

const addIssue = (issues, severity, code, title, detail) => {
  issues.push({ severity, code, title, detail });
};

/**
 * Runs 10 quality, security, and accessibility checks on an SVG document.
 */
export const validateSvg = (doc, rawSvg = "") => {
  const issues = [];
  if (!doc?.documentElement) {
    addIssue(
      issues,
      "error",
      "parse",
      "Invalid XML",
      "SVG document could not be parsed."
    );
    return issues;
  }

  const root = doc.documentElement;
  const allElements = Array.from(doc.querySelectorAll("*"));

  // 1. Duplicate IDs
  const seenIds = new Map();
  const duplicateIds = [];
  for (const el of allElements) {
    const id = el.getAttribute("id");
    if (!id) {
      continue;
    }
    const count = (seenIds.get(id) || 0) + 1;
    seenIds.set(id, count);
    if (count === 2) {
      duplicateIds.push(id);
    }
  }
  if (duplicateIds.length > 0) {
    addIssue(
      issues,
      "error",
      "duplicate-ids",
      "Duplicate IDs",
      `Found duplicate ID(s): ${duplicateIds.slice(0, 5).join(", ")}`
    );
  }

  // 2. Broken internal references
  const brokenRefs = new Set();
  for (const el of allElements) {
    for (const attr of Array.from(el.attributes || [])) {
      const name = attr.name.toLowerCase();
      if (name === "href" || name === "xlink:href") {
        if (attr.value.startsWith("#")) {
          const refId = attr.value.slice(1).trim();
          if (refId && !seenIds.has(refId)) {
            brokenRefs.add(`#${refId}`);
          }
        }
      } else if (attr.value.includes("url(")) {
        for (const match of attr.value.matchAll(URL_FUNC_RE)) {
          const refId = match[1];
          if (refId && !seenIds.has(refId)) {
            brokenRefs.add(`#${refId}`);
          }
        }
      }
    }
  }
  if (brokenRefs.size > 0) {
    addIssue(
      issues,
      "error",
      "broken-refs",
      "Broken references",
      `Missing target ID(s): ${Array.from(brokenRefs).slice(0, 5).join(", ")}`
    );
  }

  // 3. Malformed path data
  const badPaths = [];
  for (const pathEl of doc.querySelectorAll("path[d]")) {
    const err = validatePathData(pathEl.getAttribute("d") || "");
    if (err) {
      badPaths.push(err);
    }
  }
  if (badPaths.length > 0) {
    addIssue(
      issues,
      "error",
      "malformed-path",
      "Malformed path data",
      `${badPaths.length} path issue(s): ${badPaths[0]}`
    );
  }

  // 4. External network URLs
  const externalCount = allElements.reduce((acc, el) => {
    let hits = 0;
    for (const attr of Array.from(el.attributes || [])) {
      if (
        /(?:https?:)?\/\//iu.test(attr.value) &&
        attr.name !== "xmlns" &&
        !attr.name.startsWith("xmlns:")
      ) {
        hits++;
      }
    }
    return acc + hits;
  }, 0);
  const styleText = Array.from(doc.querySelectorAll("style"))
    .map((s) => s.textContent || "")
    .join("\n");
  if (
    externalCount > 0 ||
    EXTERNAL_CSS_RE.test(styleText) ||
    /@import/iu.test(styleText)
  ) {
    addIssue(
      issues,
      "error",
      "external-url",
      "External network resources",
      "Contains external URLs or @import statements."
    );
  }

  // 5. Embedded raster images
  const rasters = doc.querySelectorAll("image").length;
  if (rasters > 0) {
    addIssue(
      issues,
      "warn",
      "raster-image",
      "Embedded raster image",
      `Contains ${rasters} <image> element(s).`
    );
  }

  // 6. SMIL animations
  const anims = doc.querySelectorAll(
    "animate, set, animateTransform, animateMotion"
  ).length;
  if (anims > 0) {
    addIssue(
      issues,
      "warn",
      "smil-animation",
      "SMIL animations detected",
      `Contains ${anims} animation element(s).`
    );
  }

  // 7. Accessibility
  const hasA11y =
    root.getAttribute("aria-hidden") === "true" ||
    Boolean(root.getAttribute("aria-label")) ||
    Boolean(root.getAttribute("aria-labelledby")) ||
    Boolean(root.querySelector("title"));
  if (!hasA11y) {
    addIssue(
      issues,
      "info",
      "a11y",
      "Missing accessibility attributes",
      'Add <title>, aria-label, or aria-hidden="true".'
    );
  }

  // 8. CSS !important overrides
  if (IMPORTANT_RE.test(styleText) || rawSvg.includes("!important")) {
    addIssue(
      issues,
      "warn",
      "css-important",
      "CSS !important overrides",
      "Stylesheet uses !important rules that complicate theming."
    );
  }

  // 9. Unconverted text
  const textNodes = doc.querySelectorAll("text, tspan").length;
  if (textNodes > 0) {
    addIssue(
      issues,
      "warn",
      "raw-text",
      "Unconverted <text> elements",
      `Found ${textNodes} text node(s); convert to outlines for consistent rendering.`
    );
  }

  // 10. ViewBox / responsive sizing
  if (!root.getAttribute("viewBox")) {
    addIssue(
      issues,
      "warn",
      "missing-viewbox",
      "Missing viewBox",
      "Add a viewBox attribute for predictable scaling."
    );
  }

  return issues;
};
