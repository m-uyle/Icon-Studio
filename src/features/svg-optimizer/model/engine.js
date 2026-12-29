import { getSvgParser } from "../../../shared/lib/index.js";
import { countAnchorNodes } from "./geometryParser.js";
import {
  applyCurrentColorOptimization,
  autoAddA11yDecorations,
  autoAddTitleFromFilename,
  bakeTransformsIntoGeometry,
  cascadePruneDefs,
  deduplicateGradients,
  deduplicatePatternsAndMarkers,
  ensureStandaloneSvgXmlns,
  ensureViewBox,
  removeSvgDimensions,
} from "./postProcessor.js";
import {
  removeCyclicUseElements,
  sanitizeSvg,
  strictSanitizeSvg,
  stripDangerousProlog,
} from "./sanitizer.js";
import { buildSvgoConfig } from "./svgoConfig.js";
import { validateSvg } from "./validator.js";

const BYTE_UNITS = ["B", "KB", "MB"];
const BYTES_PER_KB = 1024;
const GZIP_FALLBACK_RATIO = 0.55;
const textEncoder = new TextEncoder();
let cachedSvgoOptimize = null;

const loadSvgoOptimize = async () => {
  if (!cachedSvgoOptimize) {
    const mod = await import("svgo/browser");
    cachedSvgoOptimize = mod.optimize;
  }
  return cachedSvgoOptimize;
};

const getByteLength = (str) => textEncoder.encode(str || "").length;

export const formatBytes = (bytes) => {
  if (!Number.isFinite(bytes) || bytes === 0) {
    return "0 B";
  }
  const abs = Math.abs(bytes);
  const idx = Math.min(
    Math.floor(Math.log(abs) / Math.log(BYTES_PER_KB)),
    BYTE_UNITS.length - 1
  );
  const val = abs / BYTES_PER_KB ** idx;
  const formatted =
    idx === 0 ? `${Math.round(val)}` : val.toFixed(2).replace(/\.?0+$/u, "");
  return `${bytes < 0 ? "-" : ""}${formatted} ${BYTE_UNITS[idx]}`;
};

const estimateGzipBytes = async (str) => {
  if (!str) {
    return 0;
  }
  if (typeof CompressionStream === "undefined") {
    return Math.round(getByteLength(str) * GZIP_FALLBACK_RATIO);
  }
  try {
    const stream = new Blob([str])
      .stream()
      .pipeThrough(new CompressionStream("gzip"));
    const buffer = await new Response(stream).arrayBuffer();
    return buffer.byteLength;
  } catch {
    return Math.round(getByteLength(str) * GZIP_FALLBACK_RATIO);
  }
};

export const getIconSourceSvg = (iconItem) => {
  if (!iconItem) {
    return "";
  }
  if (iconItem.rawSource) {
    return iconItem.rawSource;
  }
  const vb = iconItem.viewBox || "0 0 24 24";
  const attrs = Object.entries(iconItem.rootAttrs || {})
    .map(([k, v]) => ` ${k}="${v}"`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${attrs}>${iconItem.rawInner || ""}</svg>`;
};

const EMPTY_STRUCTURE = { elements: 0, nodes: 0, paths: 0, containers: 0 };

const countStructure = (doc) => {
  if (!doc) {
    return { ...EMPTY_STRUCTURE };
  }
  return {
    elements: doc.querySelectorAll("*").length,
    nodes: countAnchorNodes(doc),
    paths: doc.querySelectorAll("path").length,
    containers: doc.querySelectorAll("g, defs, symbol").length,
  };
};

const serializeSvg = (doc) =>
  new XMLSerializer().serializeToString(doc.documentElement).trim();

const runPreSanitize = (rawSvg, options) => {
  if (!(options.sanitize || options.animations)) {
    return rawSvg;
  }
  const cleanedRaw = options.sanitize ? stripDangerousProlog(rawSvg) : rawSvg;
  const parser = getSvgParser();
  if (!parser) {
    return cleanedRaw;
  }
  const doc = parser.parseFromString(cleanedRaw, "image/svg+xml");
  if (doc.querySelector("parsererror")) {
    return cleanedRaw;
  }
  if (options.sanitize) {
    strictSanitizeSvg(doc);
    sanitizeSvg(doc, Boolean(options.animations));
    removeCyclicUseElements(doc);
  } else if (options.animations) {
    for (const el of Array.from(
      doc.querySelectorAll(
        "animate, set, animateTransform, animateMotion, animateColor"
      )
    )) {
      el.remove();
    }
  }
  return serializeSvg(doc);
};

const runPostProcess = (svgCode, options, fileName) => {
  const parser = getSvgParser();
  if (!parser) {
    return { code: svgCode, doc: null };
  }
  const doc = parser.parseFromString(svgCode, "image/svg+xml");
  if (doc.querySelector("parsererror")) {
    return { code: svgCode, doc: null };
  }

  const precision = Number.isFinite(options.precision) ? options.precision : 2;
  if (options.ensureViewBox || options.removeDimensions) {
    ensureViewBox(doc, precision);
  }
  if (options.bakeTransforms) {
    bakeTransformsIntoGeometry(doc, precision);
  }
  if (options.dedupGradients) {
    deduplicateGradients(doc);
    deduplicatePatternsAndMarkers(doc);
  }
  if (options.unusedDefs) {
    cascadePruneDefs(doc);
  }
  if (options.currentColor) {
    applyCurrentColorOptimization(doc);
  }
  if (options.removeDimensions) {
    removeSvgDimensions(doc);
  }
  if (options.a11yDecorative) {
    autoAddA11yDecorations(doc);
  }
  if (!options.removeTitleDesc && fileName) {
    autoAddTitleFromFilename(doc, fileName);
  }

  const serialized = serializeSvg(doc);
  const finalCode = options.removeXmlns
    ? serialized
    : ensureStandaloneSvgXmlns(serialized);
  return { code: finalCode, doc };
};

/**
 * 3-stage optimization pipeline:
 * 1. Pre-Sanitize (active content, external URLs, cyclic <use>)
 * 2. SVGO v4 browser bundle (lazy loaded)
 * 3. Post-Processor (defs dedup, transform bake, currentColor, a11y, validation)
 */
export const optimizeSvg = async (rawSvg, options, { fileName = "" } = {}) => {
  if (!rawSvg?.trim()) {
    return {
      code: "",
      origBytes: 0,
      optBytes: 0,
      origGzip: 0,
      optGzip: 0,
      savedPct: 0,
      origStructure: { ...EMPTY_STRUCTURE },
      optStructure: { ...EMPTY_STRUCTURE },
      issues: [],
      durationMs: 0,
      error: null,
    };
  }

  const t0 = performance.now();
  const parser = getSvgParser();
  const origDoc = parser?.parseFromString(rawSvg, "image/svg+xml");
  const origStructure = countStructure(origDoc);
  const origBytes = getByteLength(rawSvg);

  try {
    const preSanitized = runPreSanitize(rawSvg, options);
    const svgoOptimize = await loadSvgoOptimize();
    const svgoResult = svgoOptimize(preSanitized, buildSvgoConfig(options));
    const { code, doc } = runPostProcess(svgoResult.data, options, fileName);

    const optBytes = getByteLength(code);
    const [origGzip, optGzip] = await Promise.all([
      estimateGzipBytes(rawSvg),
      estimateGzipBytes(code),
    ]);
    const savedPct =
      origBytes > 0 ? ((origBytes - optBytes) / origBytes) * 100 : 0;
    const issues = validateSvg(doc, code);

    return {
      code,
      origBytes,
      optBytes,
      origGzip,
      optGzip,
      savedPct,
      origStructure,
      optStructure: countStructure(doc),
      issues,
      durationMs: Number((performance.now() - t0).toFixed(1)),
      error: null,
    };
  } catch (err) {
    return {
      code: rawSvg,
      origBytes,
      optBytes: origBytes,
      origGzip: await estimateGzipBytes(rawSvg),
      optGzip: await estimateGzipBytes(rawSvg),
      savedPct: 0,
      origStructure,
      optStructure: origStructure,
      issues: [
        {
          severity: "error",
          code: "engine-error",
          title: "Optimization failed",
          detail: err instanceof Error ? err.message : String(err),
        },
      ],
      durationMs: Number((performance.now() - t0).toFixed(1)),
      error: err instanceof Error ? err.message : String(err),
    };
  }
};
