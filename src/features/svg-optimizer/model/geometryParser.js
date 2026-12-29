import { getSvgParser } from "../../../shared/lib/index.js";
import { strictSanitizeSvg } from "./sanitizer.js";

const PATH_TOKEN_RE = /([a-zA-Z])|([+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?)/gu;
const NUM_RE = /[+-]?(?:\d*\.\d+|\d+)(?:[eE][+-]?\d+)?/gu;
const NON_RENDERABLE_ANCESTOR =
  "defs, clipPath, mask, metadata, title, desc, symbol, pattern, marker";

export const parseViewBoxString = (vbStr) => {
  if (!vbStr) {
    return null;
  }
  const parts = vbStr
    .trim()
    .split(/[\s,]+/u)
    .map(Number.parseFloat);
  if (
    parts.length === 4 &&
    parts.every(Number.isFinite) &&
    parts[2] > 0 &&
    parts[3] > 0
  ) {
    return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
  }
  return null;
};

export const parseViewBox = (svgEl) => {
  const parsed = parseViewBoxString(svgEl?.getAttribute("viewBox"));
  if (parsed) {
    return parsed;
  }
  const w = Number.parseFloat(svgEl?.getAttribute("width") || "") || 24;
  const h = Number.parseFloat(svgEl?.getAttribute("height") || "") || 24;
  return { x: 0, y: 0, w, h };
};

export const parseSvgDoc = (svgStr) => {
  const parser = getSvgParser();
  if (!(parser && svgStr)) {
    return null;
  }
  const doc = parser.parseFromString(svgStr, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || doc.querySelector("parsererror")) {
    return null;
  }
  return { doc, root };
};

/**
 * Returns false for elements inside non-rendered containers or hidden via display/visibility/opacity.
 */
export const isRenderableShape = (el) => {
  if (!el || el.closest(NON_RENDERABLE_ANCESTOR)) {
    return false;
  }
  let cur = el;
  while (cur && cur.nodeType === 1) {
    const display = cur.getAttribute?.("display")?.trim().toLowerCase();
    const visibility = cur.getAttribute?.("visibility")?.trim().toLowerCase();
    const opacity = cur.getAttribute?.("opacity")?.trim();
    if (display === "none" || visibility === "hidden" || opacity === "0") {
      return false;
    }
    cur = cur.parentElement;
  }
  return true;
};

/**
 * Strips scripts, event handlers, foreignObject, and unsafe URIs before inserting preview SVG via innerHTML.
 */
export const sanitizeSvgForPreview = (svgStr) => {
  const parsed = parseSvgDoc(svgStr);
  if (!parsed) {
    return "";
  }
  const { doc, root } = parsed;
  strictSanitizeSvg(doc);
  return new XMLSerializer().serializeToString(root);
};

export const getElementTransformChain = (el, root) => {
  const chain = [];
  let cur = el;
  while (cur && cur !== root) {
    const tf = cur.getAttribute?.("transform")?.trim();
    if (tf) {
      chain.unshift(tf);
    }
    cur = cur.parentElement;
  }
  return chain.join(" ");
};

export const wrapWithTransform = (markup, transform) =>
  transform ? `<g transform="${transform}">${markup}</g>` : markup;

/**
 * Converts an SVG elliptical arc (W3C F.6.5) to cubic Bezier segments so arcs display real handles.
 */
const arcToCubicSegments = (
  x1,
  y1,
  rxIn,
  ryIn,
  angleDeg,
  largeArcFlag,
  sweepFlag,
  x2,
  y2
) => {
  if (x1 === x2 && y1 === y2) {
    return [];
  }
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) {
    return [];
  }

  const phi = (angleDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;
  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq;
  const coef =
    (largeArcFlag === sweepFlag ? -1 : 1) *
    Math.sqrt(den === 0 ? 0 : num / den);
  const cxp = (coef * (rx * y1p)) / ry;
  const cyp = (coef * -(ry * x1p)) / rx;

  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const vecAngle = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy;
    const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    const clamped = len === 0 ? 1 : Math.min(1, Math.max(-1, dot / len));
    const ang = Math.acos(clamped);
    return ux * vy - uy * vx < 0 ? -ang : ang;
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let delta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );
  if (!sweepFlag && delta > 0) {
    delta -= Math.PI * 2;
  } else if (sweepFlag && delta < 0) {
    delta += Math.PI * 2;
  }

  const segCount = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)));
  const segDelta = delta / segCount;
  const alpha = (4 / 3) * Math.tan(segDelta / 4);
  const segments = [];

  const mapPt = (px, py) => ({
    x: cosPhi * (rx * px) - sinPhi * (ry * py) + cx,
    y: sinPhi * (rx * px) + cosPhi * (ry * py) + cy,
  });

  for (let s = 0; s < segCount; s++) {
    const t1 = theta1 + s * segDelta;
    const t2 = t1 + segDelta;
    const c1 = Math.cos(t1);
    const s1 = Math.sin(t1);
    const c2 = Math.cos(t2);
    const s2 = Math.sin(t2);

    const p1 = mapPt(c1, s1);
    const cp1 = mapPt(c1 - alpha * s1, s1 + alpha * c1);
    const cp2 = mapPt(c2 + alpha * s2, s2 - alpha * c2);
    const p2 = mapPt(c2, s2);
    segments.push({
      x1: p1.x,
      y1: p1.y,
      cp1x: cp1.x,
      cp1y: cp1.y,
      cp2x: cp2.x,
      cp2y: cp2.y,
      x2: p2.x,
      y2: p2.y,
    });
  }
  return segments;
};

/**
 * Extracts anchor points and full cubic/quadratic Bezier control handles (including reflected S/T and A arcs).
 */
export const extractAnchors = (d) => {
  const tokens = Array.from(d.matchAll(PATH_TOKEN_RE), (m) => m[0]);
  const points = [];
  const handles = [];
  let cmd = "";
  let prevCmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let prevCtrlX = 0;
  let prevCtrlY = 0;
  let i = 0;

  const nextNum = () => Number.parseFloat(tokens[i++]);
  const hasNum = () => i < tokens.length && !/^[a-zA-Z]$/u.test(tokens[i]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/u.test(tokens[i])) {
      cmd = tokens[i++];
    }
    const upper = cmd.toUpperCase();
    const isRel = cmd !== upper;

    if (upper === "Z") {
      cx = sx;
      cy = sy;
      prevCmd = upper;
      continue;
    }
    if (!hasNum()) {
      break;
    }

    if (upper === "M" || upper === "L") {
      cx = nextNum() + (isRel ? cx : 0);
      cy = nextNum() + (isRel ? cy : 0);
      if (upper === "M") {
        sx = cx;
        sy = cy;
        cmd = isRel ? "l" : "L";
      }
      points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === "H") {
      cx = nextNum() + (isRel ? cx : 0);
      points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === "V") {
      cy = nextNum() + (isRel ? cy : 0);
      points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === "C" || upper === "S") {
      const isPrevCubic = prevCmd === "C" || prevCmd === "S";
      const x1 =
        upper === "C"
          ? nextNum() + (isRel ? cx : 0)
          : isPrevCubic
            ? 2 * cx - prevCtrlX
            : cx;
      const y1 =
        upper === "C"
          ? nextNum() + (isRel ? cy : 0)
          : isPrevCubic
            ? 2 * cy - prevCtrlY
            : cy;
      const x2 = nextNum() + (isRel ? cx : 0);
      const y2 = nextNum() + (isRel ? cy : 0);
      const nx = nextNum() + (isRel ? cx : 0);
      const ny = nextNum() + (isRel ? cy : 0);
      handles.push(
        { ax: cx, ay: cy, hx: x1, hy: y1 },
        { ax: nx, ay: ny, hx: x2, hy: y2 }
      );
      prevCtrlX = x2;
      prevCtrlY = y2;
      cx = nx;
      cy = ny;
      points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === "Q" || upper === "T") {
      const isPrevQuad = prevCmd === "Q" || prevCmd === "T";
      const qx =
        upper === "Q"
          ? nextNum() + (isRel ? cx : 0)
          : isPrevQuad
            ? 2 * cx - prevCtrlX
            : cx;
      const qy =
        upper === "Q"
          ? nextNum() + (isRel ? cy : 0)
          : isPrevQuad
            ? 2 * cy - prevCtrlY
            : cy;
      const nx = nextNum() + (isRel ? cx : 0);
      const ny = nextNum() + (isRel ? cy : 0);
      handles.push(
        { ax: cx, ay: cy, hx: qx, hy: qy },
        { ax: nx, ay: ny, hx: qx, hy: qy }
      );
      prevCtrlX = qx;
      prevCtrlY = qy;
      cx = nx;
      cy = ny;
      points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else if (upper === "A") {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const largeArc = nextNum() !== 0;
      const sweep = nextNum() !== 0;
      const nx = nextNum() + (isRel ? cx : 0);
      const ny = nextNum() + (isRel ? cy : 0);
      const cubics = arcToCubicSegments(
        cx,
        cy,
        rx,
        ry,
        rot,
        largeArc,
        sweep,
        nx,
        ny
      );
      for (let k = 0; k < cubics.length; k++) {
        const seg = cubics[k];
        handles.push(
          { ax: seg.x1, ay: seg.y1, hx: seg.cp1x, hy: seg.cp1y },
          { ax: seg.x2, ay: seg.y2, hx: seg.cp2x, hy: seg.cp2y }
        );
        if (k < cubics.length - 1) {
          points.push({ x: seg.x2, y: seg.y2 });
        }
      }
      if (cubics.length > 0) {
        const last = cubics.at(-1);
        prevCtrlX = last.cp2x;
        prevCtrlY = last.cp2y;
      }
      cx = nx;
      cy = ny;
      points.push({ x: cx, y: cy });
      prevCmd = upper;
    } else {
      i++;
    }
  }

  return { points, handles };
};

const extractPolygonPoints = (pointsStr) => {
  const nums = Array.from(pointsStr.matchAll(NUM_RE), (m) =>
    Number.parseFloat(m[0])
  );
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pts.push({ x: nums[i], y: nums[i + 1] });
  }
  return pts;
};

export const collectPrimitiveAnchors = (doc) => {
  const entries = [];
  const numAttr = (el, name) => Number.parseFloat(el.getAttribute(name) || "0");
  const root = doc.documentElement;

  const pushEntry = (el, pts) => {
    if (isRenderableShape(el) && pts.length > 0) {
      entries.push({
        el,
        transform: getElementTransformChain(el, root),
        pts,
      });
    }
  };

  for (const el of doc.querySelectorAll("rect")) {
    const x = numAttr(el, "x");
    const y = numAttr(el, "y");
    const w = numAttr(el, "width");
    const h = numAttr(el, "height");
    if (w > 0 && h > 0) {
      pushEntry(el, [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ]);
    }
  }
  for (const el of doc.querySelectorAll("circle")) {
    const cx = numAttr(el, "cx");
    const cy = numAttr(el, "cy");
    const r = numAttr(el, "r");
    if (r > 0) {
      pushEntry(el, [
        { x: cx, y: cy - r },
        { x: cx + r, y: cy },
        { x: cx, y: cy + r },
        { x: cx - r, y: cy },
      ]);
    }
  }
  for (const el of doc.querySelectorAll("ellipse")) {
    const cx = numAttr(el, "cx");
    const cy = numAttr(el, "cy");
    const rx = numAttr(el, "rx");
    const ry = numAttr(el, "ry");
    if (rx > 0 && ry > 0) {
      pushEntry(el, [
        { x: cx, y: cy - ry },
        { x: cx + rx, y: cy },
        { x: cx, y: cy + ry },
        { x: cx - rx, y: cy },
      ]);
    }
  }
  for (const el of doc.querySelectorAll("line")) {
    pushEntry(el, [
      { x: numAttr(el, "x1"), y: numAttr(el, "y1") },
      { x: numAttr(el, "x2"), y: numAttr(el, "y2") },
    ]);
  }
  for (const el of doc.querySelectorAll("polygon[points], polyline[points]")) {
    pushEntry(el, extractPolygonPoints(el.getAttribute("points") || ""));
  }
  return entries;
};

export const countAnchorNodes = (doc) => {
  if (!doc) {
    return 0;
  }
  let count = 0;
  for (const pathEl of doc.querySelectorAll("path[d]")) {
    if (!isRenderableShape(pathEl)) {
      continue;
    }
    const { points } = extractAnchors(pathEl.getAttribute("d") || "");
    for (const pt of points) {
      if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        count++;
      }
    }
  }
  for (const entry of collectPrimitiveAnchors(doc)) {
    for (const pt of entry.pts) {
      if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        count++;
      }
    }
  }
  return count;
};
