const DEFAULT_PRECISION = 2;
const URL_REF_RE = /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/giu;
const NUMBER_RE = /[+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?/gu;
const TRANSFORM_FN_RE = /([a-zA-Z]+)\s*\(([^)]*)\)/gu;
const PATH_CMD_RE = /([a-zA-Z])|([+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?)/gu;
const MONO_COLOR_RE =
  /^(?:#0{3}|#0{6}|black|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\))$/iu;

const formatNum = (num, precision = DEFAULT_PRECISION) => {
  const n = typeof num === "number" ? num : Number.parseFloat(num);
  if (!Number.isFinite(n)) {
    return "0";
  }
  let s = n.toFixed(precision);
  if (s.includes(".")) {
    s = s.replace(/\.?0+$/u, "");
  }
  return s === "-0" ? "0" : s;
};

const getTag = (el) => (el.localName || el.tagName || "").toLowerCase();

export const ensureStandaloneSvgXmlns = (svgString) => {
  if (!svgString || typeof svgString !== "string") {
    return svgString;
  }
  const match = svgString.match(/<svg\b([^>]*)>/iu);
  if (!match) {
    return svgString;
  }
  if (/(?:^|\s)xmlns\s*=/iu.test(match[1] || "")) {
    return svgString;
  }
  return svgString.replace(
    /<svg\b/iu,
    '<svg xmlns="http://www.w3.org/2000/svg"'
  );
};

export const ensureViewBox = (doc, precision = DEFAULT_PRECISION) => {
  const root = doc?.documentElement;
  if (!root || root.hasAttribute("viewBox")) {
    return;
  }
  const w = Number.parseFloat(root.getAttribute("width") || "");
  const h = Number.parseFloat(root.getAttribute("height") || "");
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
    root.setAttribute(
      "viewBox",
      `0 0 ${formatNum(w, precision)} ${formatNum(h, precision)}`
    );
  }
};

export const removeSvgDimensions = (doc) => {
  const root = doc?.documentElement;
  if (!root?.hasAttribute("viewBox")) {
    return;
  }
  root.removeAttribute("width");
  root.removeAttribute("height");
};

const canonicalSignature = (el) => {
  const attrs = Array.from(el.attributes || [])
    .filter((a) => a.name !== "id")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => `${a.name}=${a.value.trim()}`)
    .join(";");
  const children = Array.from(el.children || [])
    .map((child) => `${getTag(child)}(${canonicalSignature(child)})`)
    .join("|");
  return `${getTag(el)}{${attrs}}[${children}]`;
};

const remapIdReferences = (doc, idMap) => {
  if (idMap.size === 0) {
    return;
  }
  for (const el of doc.querySelectorAll("*")) {
    for (const attr of Array.from(el.attributes || [])) {
      let val = attr.value;
      if (val.includes("url(")) {
        const replaced = val.replace(URL_REF_RE, (full, refId) =>
          idMap.has(refId) ? `url(#${idMap.get(refId)})` : full
        );
        if (replaced !== val) {
          el.setAttribute(attr.name, replaced);
        }
      } else if (
        (attr.name === "href" || attr.name === "xlink:href") &&
        val.startsWith("#")
      ) {
        const refId = val.slice(1).trim();
        if (idMap.has(refId)) {
          val = `#${idMap.get(refId)}`;
          el.setAttribute(attr.name, val);
        }
      }
    }
  }
};

const deduplicateBySelector = (doc, selector) => {
  const seen = new Map();
  const remap = new Map();

  for (const el of Array.from(doc.querySelectorAll(selector))) {
    const id = el.getAttribute("id");
    if (!id) {
      continue;
    }
    const sig = canonicalSignature(el);
    if (seen.has(sig)) {
      remap.set(id, seen.get(sig));
      el.remove();
    } else {
      seen.set(sig, id);
    }
  }

  remapIdReferences(doc, remap);
  return remap.size;
};

export const deduplicateGradients = (doc) =>
  deduplicateBySelector(doc, "linearGradient, radialGradient");

export const deduplicatePatternsAndMarkers = (doc) =>
  deduplicateBySelector(doc, "pattern, marker");

const collectReferencedIds = (doc) => {
  const refs = new Set();
  for (const el of doc.querySelectorAll("*")) {
    for (const attr of Array.from(el.attributes || [])) {
      if (attr.value.includes("url(")) {
        for (const m of attr.value.matchAll(URL_REF_RE)) {
          if (m[1]) {
            refs.add(m[1]);
          }
        }
      } else if (
        (attr.name === "href" || attr.name === "xlink:href") &&
        attr.value.startsWith("#")
      ) {
        const refId = attr.value.slice(1).trim();
        if (refId) {
          refs.add(refId);
        }
      }
    }
  }
  return refs;
};

export const cascadePruneDefs = (doc) => {
  let changed = true;
  while (changed) {
    changed = false;
    const refs = collectReferencedIds(doc);
    for (const defs of Array.from(doc.querySelectorAll("defs"))) {
      for (const child of Array.from(defs.children)) {
        const id = child.getAttribute("id");
        if (id && !refs.has(id)) {
          child.remove();
          changed = true;
        }
      }
      if (defs.children.length === 0 && !(defs.textContent || "").trim()) {
        defs.remove();
        changed = true;
      }
    }
  }
};

const PAINT_SKIP_TAGS = new Set([
  "defs",
  "lineargradient",
  "radialgradient",
  "stop",
]);

export const applyCurrentColorOptimization = (doc) => {
  const root = doc?.documentElement;
  if (!root) {
    return;
  }
  const colorAttrs = ["fill", "stroke"];
  const allColors = new Set();
  const candidates = [root, ...Array.from(doc.querySelectorAll("*"))].filter(
    (el) => !PAINT_SKIP_TAGS.has(getTag(el))
  );

  for (const el of candidates) {
    for (const attr of colorAttrs) {
      const val = el.getAttribute(attr);
      if (
        val &&
        val !== "none" &&
        val !== "currentColor" &&
        !val.startsWith("url(")
      ) {
        allColors.add(val.trim().toLowerCase());
      }
    }
  }

  const isMonochrome =
    allColors.size === 1 ||
    (allColors.size > 0 &&
      Array.from(allColors).every((c) => MONO_COLOR_RE.test(c)));
  if (!isMonochrome) {
    return;
  }

  for (const el of candidates) {
    for (const attr of colorAttrs) {
      const val = el.getAttribute(attr);
      if (val && val !== "none" && !val.startsWith("url(")) {
        el.setAttribute(attr, "currentColor");
      }
    }
  }
};

export const autoAddA11yDecorations = (doc) => {
  const root = doc?.documentElement;
  if (!root) {
    return;
  }
  root.setAttribute("aria-hidden", "true");
  root.setAttribute("focusable", "false");
};

export const autoAddTitleFromFilename = (doc, fileName) => {
  const root = doc?.documentElement;
  if (!(root && fileName) || root.querySelector("title")) {
    return;
  }
  const cleanTitle = fileName
    .replace(/\.svg$/iu, "")
    .replaceAll(/[-_]+/gu, " ")
    .trim();
  if (!cleanTitle) {
    return;
  }
  const titleEl = doc.createElementNS("http://www.w3.org/2000/svg", "title");
  titleEl.textContent = cleanTitle;
  root.insertBefore(titleEl, root.firstChild);
};

const multiplyMatrices = (m1, m2) => [
  m1[0] * m2[0] + m1[2] * m2[1],
  m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
  m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

const parseTransformMatrix = (transformStr) => {
  let matrix = [1, 0, 0, 1, 0, 0];
  for (const match of transformStr.matchAll(TRANSFORM_FN_RE)) {
    const fn = match[1].toLowerCase();
    const nums = Array.from(match[2].matchAll(NUMBER_RE), (n) =>
      Number.parseFloat(n[0])
    );
    if (fn === "translate") {
      matrix = multiplyMatrices(matrix, [
        1,
        0,
        0,
        1,
        nums[0] || 0,
        nums[1] || 0,
      ]);
    } else if (fn === "scale") {
      const sx = nums[0] ?? 1;
      const sy = nums[1] ?? sx;
      matrix = multiplyMatrices(matrix, [sx, 0, 0, sy, 0, 0]);
    } else if (fn === "rotate") {
      const rad = ((nums[0] || 0) * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = nums[1] || 0;
      const cy = nums[2] || 0;
      if (cx || cy) {
        matrix = multiplyMatrices(matrix, [1, 0, 0, 1, cx, cy]);
        matrix = multiplyMatrices(matrix, [cos, sin, -sin, cos, 0, 0]);
        matrix = multiplyMatrices(matrix, [1, 0, 0, 1, -cx, -cy]);
      } else {
        matrix = multiplyMatrices(matrix, [cos, sin, -sin, cos, 0, 0]);
      }
    } else if (fn === "matrix" && nums.length >= 6) {
      matrix = multiplyMatrices(matrix, nums.slice(0, 6));
    } else {
      return null;
    }
  }
  return matrix;
};

const isPureTranslation = (m) =>
  Math.abs(m[0] - 1) < 1e-4 &&
  Math.abs(m[1]) < 1e-4 &&
  Math.abs(m[2]) < 1e-4 &&
  Math.abs(m[3] - 1) < 1e-4;

const translatePathData = (d, tx, ty, precision) => {
  const tokens = Array.from(d.matchAll(PATH_CMD_RE), (m) => m[0]);
  const out = [];
  let cmd = "";
  let idx = 0;

  for (const token of tokens) {
    if (/^[a-zA-Z]$/u.test(token)) {
      cmd = token;
      idx = 0;
      out.push(token);
      continue;
    }
    const val = Number.parseFloat(token);
    const upper = cmd.toUpperCase();
    const isAbs = cmd === upper;
    if (
      isAbs &&
      (upper === "M" ||
        upper === "L" ||
        upper === "T" ||
        upper === "C" ||
        upper === "S" ||
        upper === "Q")
    ) {
      const shifted = idx % 2 === 0 ? val + tx : val + ty;
      out.push(formatNum(shifted, precision));
    } else if (isAbs && upper === "H") {
      out.push(formatNum(val + tx, precision));
    } else if (isAbs && upper === "V") {
      out.push(formatNum(val + ty, precision));
    } else if (isAbs && upper === "A") {
      const mod = idx % 7;
      if (mod === 5) {
        out.push(formatNum(val + tx, precision));
      } else if (mod === 6) {
        out.push(formatNum(val + ty, precision));
      } else {
        out.push(formatNum(val, precision));
      }
    } else if (upper === "M" && idx < 2) {
      const shifted = idx === 0 ? val + tx : val + ty;
      out.push(formatNum(shifted, precision));
    } else {
      out.push(formatNum(val, precision));
    }
    idx++;
  }

  return out.join(" ").replaceAll(/\s+([a-zA-Z])/gu, "$1");
};

export const bakeTransformsIntoGeometry = (
  doc,
  precision = DEFAULT_PRECISION
) => {
  for (const el of doc.querySelectorAll("path[transform][d]")) {
    const tf = el.getAttribute("transform");
    const matrix = parseTransformMatrix(tf);
    if (!(matrix && isPureTranslation(matrix))) {
      continue;
    }
    if (
      el.hasAttribute("clip-path") ||
      el.hasAttribute("mask") ||
      el.hasAttribute("filter")
    ) {
      continue;
    }
    const nextD = translatePathData(
      el.getAttribute("d") || "",
      matrix[4],
      matrix[5],
      precision
    );
    el.setAttribute("d", nextD);
    el.removeAttribute("transform");
  }
};
