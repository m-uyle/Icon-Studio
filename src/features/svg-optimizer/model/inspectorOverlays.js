import {
  collectPrimitiveAnchors,
  extractAnchors,
  getElementTransformChain,
  isRenderableShape,
  parseSvgDoc,
  parseViewBox,
  sanitizeSvgForPreview,
  wrapWithTransform,
} from "./geometryParser.js";

const PREVIEW_SIZES = [16, 24, 32, 48, 64];
const OUTLINE_STROKE_PX = "1.75";
const OUTLINE_SHAPE_SELECTOR =
  "path, rect, circle, ellipse, line, polyline, polygon";

export const buildOutlineMarkup = (svgStr) => {
  const parsed = parseSvgDoc(svgStr);
  if (!parsed) {
    return "";
  }
  const { doc, root } = parsed;
  const { x, y, w, h } = parseViewBox(root);
  for (const el of doc.querySelectorAll(OUTLINE_SHAPE_SELECTOR)) {
    if (!isRenderableShape(el)) {
      el.remove();
      continue;
    }
    el.setAttribute("fill", "none");
    el.setAttribute("stroke", "var(--optimize-xray-stroke)");
    el.setAttribute("stroke-width", OUTLINE_STROKE_PX);
    el.setAttribute("stroke-opacity", "1");
    el.setAttribute("opacity", "1");
    el.setAttribute("vector-effect", "non-scaling-stroke");
    el.removeAttribute("stroke-dasharray");
  }
  root.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
  root.removeAttribute("width");
  root.removeAttribute("height");
  return sanitizeSvgForPreview(new XMLSerializer().serializeToString(root));
};

export const buildNodesOverlayMarkup = (svgStr) => {
  const parsed = parseSvgDoc(svgStr);
  if (!parsed) {
    return "";
  }
  const { doc, root } = parsed;
  const { x, y, w, h } = parseViewBox(root);
  const vbMax = Math.max(w, h) || 24;
  const anchorR = vbMax * 0.019;
  const handleR = vbMax * 0.011;

  const lines = [];
  const dots = [];
  const anchors = [];

  for (const pathEl of doc.querySelectorAll("path[d]")) {
    if (!isRenderableShape(pathEl)) {
      continue;
    }
    const tf = getElementTransformChain(pathEl, root);
    const { points, handles } = extractAnchors(pathEl.getAttribute("d") || "");
    const pathLines = [];
    const pathDots = [];
    const pathAnchors = [];
    for (const hnd of handles) {
      if (Number.isFinite(hnd.hx) && Number.isFinite(hnd.hy)) {
        pathLines.push(
          `<line class="opt-node-line" x1="${hnd.ax}" y1="${hnd.ay}" x2="${hnd.hx}" y2="${hnd.hy}" stroke="var(--optimize-node-handle)" stroke-width="1.25" stroke-opacity="0.85" vector-effect="non-scaling-stroke" />`
        );
        pathDots.push(
          `<circle class="opt-node-handle" cx="${hnd.hx}" cy="${hnd.hy}" r="${handleR}" fill="var(--optimize-node-handle)" />`
        );
      }
    }
    for (const pt of points) {
      if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        pathAnchors.push(
          `<circle class="opt-node-anchor" cx="${pt.x}" cy="${pt.y}" r="${anchorR}" fill="var(--optimize-preview-light)" stroke="var(--optimize-node-handle)" stroke-width="1.5" vector-effect="non-scaling-stroke" />`
        );
      }
    }
    if (pathLines.length) {
      lines.push(wrapWithTransform(pathLines.join(""), tf));
    }
    if (pathDots.length) {
      dots.push(wrapWithTransform(pathDots.join(""), tf));
    }
    if (pathAnchors.length) {
      anchors.push(wrapWithTransform(pathAnchors.join(""), tf));
    }
  }

  for (const entry of collectPrimitiveAnchors(doc)) {
    const primAnchors = [];
    for (const pt of entry.pts) {
      if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
        primAnchors.push(
          `<circle class="opt-node-anchor" cx="${pt.x}" cy="${pt.y}" r="${anchorR}" fill="var(--optimize-preview-light)" stroke="var(--optimize-node-handle)" stroke-width="1.5" vector-effect="non-scaling-stroke" />`
        );
      }
    }
    if (primAnchors.length) {
      anchors.push(wrapWithTransform(primAnchors.join(""), entry.transform));
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" data-vb-max="${vbMax}" class="opt-nodes-svg">${lines.join("")}${dots.join("")}${anchors.join("")}</svg>`;
};

export const buildBoundsOverlayMarkup = () =>
  '<div class="opt-bounds-frame" aria-hidden="true"></div>';

export const buildSizesMatrixMarkup = (svgStr) => {
  const safeSvg = sanitizeSvgForPreview(svgStr);
  return `<div class="opt-sizes-matrix">${PREVIEW_SIZES.map(
    (size) => `
      <div class="opt-sizes-cell">
        <div class="opt-sizes-box" data-size="${size}">${safeSvg}</div>
        <span class="opt-sizes-label font-mono">${size}px</span>
      </div>`
  ).join("")}</div>`;
};
