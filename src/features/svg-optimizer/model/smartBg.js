import { isRenderableShape, parseSvgDoc } from "./geometryParser.js";

const SENTINEL_HEX = "#010203";
const SMART_DARK_LUMINANCE_THRESHOLD = 0.72;

let colorProbeCtx = null;

const parseColorToRgb = (rawColor) => {
  const value = rawColor?.trim().toLowerCase();
  if (
    !value ||
    value === "none" ||
    value === "transparent" ||
    value === "currentcolor" ||
    value === "inherit" ||
    value.startsWith("url(") ||
    typeof document === "undefined"
  ) {
    return null;
  }

  if (!colorProbeCtx) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    colorProbeCtx = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!colorProbeCtx) {
    return null;
  }

  colorProbeCtx.fillStyle = SENTINEL_HEX;
  colorProbeCtx.fillStyle = value;
  if (
    colorProbeCtx.fillStyle === SENTINEL_HEX &&
    value !== SENTINEL_HEX &&
    value !== "rgb(1, 2, 3)"
  ) {
    return null;
  }

  colorProbeCtx.clearRect(0, 0, 1, 1);
  colorProbeCtx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = colorProbeCtx.getImageData(0, 0, 1, 1).data;
  if (a < 16) {
    return null;
  }
  return [r / 255, g / 255, b / 255];
};

const srgbToLinear = (c) =>
  c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

const getRelativeLuminance = ([r, g, b]) =>
  0.2126 * srgbToLinear(r) +
  0.7152 * srgbToLinear(g) +
  0.0722 * srgbToLinear(b);

const extractInlineStylePaint = (styleStr) => {
  const colors = [];
  if (!styleStr) {
    return colors;
  }
  for (const decl of styleStr.split(";")) {
    const colon = decl.indexOf(":");
    if (colon === -1) {
      continue;
    }
    const prop = decl.slice(0, colon).trim().toLowerCase();
    if (prop === "fill" || prop === "stroke" || prop === "stop-color") {
      colors.push(decl.slice(colon + 1).trim());
    }
  }
  return colors;
};

/**
 * Picks a high-contrast stage background ("grid" or "dark") for an SVG icon
 * based on the average WCAG luminance of its explicit painted colors.
 */
export const detectSmartStageBg = (svgStr) => {
  const parsed = parseSvgDoc(svgStr);
  if (!parsed) {
    return "grid";
  }
  const { doc } = parsed;
  let lumSum = 0;
  let count = 0;

  const sample = (raw) => {
    const rgb = parseColorToRgb(raw);
    if (!rgb) {
      return;
    }
    lumSum += getRelativeLuminance(rgb);
    count++;
  };

  for (const el of doc.querySelectorAll("*")) {
    if (!isRenderableShape(el)) {
      continue;
    }
    const fill = el.getAttribute("fill");
    const stroke = el.getAttribute("stroke");
    const stopColor = el.getAttribute("stop-color");
    if (fill) {
      sample(fill);
    }
    if (stroke) {
      sample(stroke);
    }
    if (stopColor) {
      sample(stopColor);
    }
    for (const c of extractInlineStylePaint(el.getAttribute("style"))) {
      sample(c);
    }
  }

  if (count === 0) {
    return "grid";
  }
  return lumSum / count >= SMART_DARK_LUMINANCE_THRESHOLD ? "dark" : "grid";
};
