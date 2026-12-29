import { parseSvgDoc, parseViewBox } from "./geometryParser.js";

const DIFF_SIZE = 256;
const DIFF_HIGHLIGHT_RGB = [239, 68, 68];
const DIFF_THRESHOLDS = {
  strict: 2,
  normal: 8,
  relaxed: 20,
};

const clampDiffSize = (size) =>
  Number.isFinite(size) && size >= 8 && size <= 1024
    ? Math.round(size)
    : DIFF_SIZE;

const ensureRasterizableSvg = (svgStr) => {
  const parsed = parseSvgDoc(svgStr);
  if (!parsed) {
    return svgStr;
  }
  const { root } = parsed;
  const { w, h } = parseViewBox(root);
  if (!root.hasAttribute("width")) {
    root.setAttribute("width", String(w));
  }
  if (!root.hasAttribute("height")) {
    root.setAttribute("height", String(h));
  }
  if (!root.hasAttribute("xmlns")) {
    root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  return new XMLSerializer().serializeToString(root);
};

const loadSvgToImage = (svgStr) =>
  new Promise((resolve, reject) => {
    const normalized = ensureRasterizableSvg(svgStr);
    const blob = new Blob([normalized], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });

const rasterizeImageToData = (img, diffSize) => {
  const canvas = document.createElement("canvas");
  canvas.width = diffSize;
  canvas.height = diffSize;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, diffSize, diffSize);
  return ctx.getImageData(0, 0, diffSize, diffSize).data;
};

const drawImageToCanvas = (canvasEl, img, diffSize) => {
  if (!canvasEl) {
    return;
  }
  canvasEl.width = diffSize;
  canvasEl.height = diffSize;
  const targetCtx = canvasEl.getContext("2d");
  if (targetCtx) {
    targetCtx.clearRect(0, 0, diffSize, diffSize);
    targetCtx.drawImage(img, 0, 0, diffSize, diffSize);
  }
};

export const renderRasterizedSvg = async (
  canvasEls,
  svgStr,
  size = DIFF_SIZE
) => {
  const targets = canvasEls.filter(Boolean);
  if (!(svgStr && targets.length)) {
    return;
  }
  const diffSize = clampDiffSize(size);
  try {
    const img = await loadSvgToImage(svgStr);
    for (const canvasEl of targets) {
      drawImageToCanvas(canvasEl, img, diffSize);
    }
  } catch {
    for (const canvasEl of targets) {
      const targetCtx = canvasEl.getContext("2d");
      targetCtx?.clearRect(0, 0, diffSize, diffSize);
    }
  }
};

export const renderCanvasDiff = async (
  canvasEl,
  origSvg,
  optSvg,
  { sensitivity = "normal", size = DIFF_SIZE, sourceCanvasEl = null } = {}
) => {
  if (!(canvasEl && origSvg && optSvg)) {
    return { matchPct: 100, deltaPct: 0 };
  }
  const diffSize = clampDiffSize(size);
  const threshold = DIFF_THRESHOLDS[sensitivity] ?? DIFF_THRESHOLDS.normal;
  canvasEl.width = diffSize;
  canvasEl.height = diffSize;
  const ctx = canvasEl.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { matchPct: 100, deltaPct: 0 };
  }
  ctx.clearRect(0, 0, diffSize, diffSize);

  try {
    const [imgA, imgB] = await Promise.all([
      loadSvgToImage(origSvg),
      loadSvgToImage(optSvg),
    ]);

    drawImageToCanvas(sourceCanvasEl, imgA, diffSize);

    const dataA = rasterizeImageToData(imgA, diffSize);
    const dataB = rasterizeImageToData(imgB, diffSize);

    const out = ctx.createImageData(diffSize, diffSize);
    let diffPixels = 0;
    const totalPixels = diffSize * diffSize;

    for (let p = 0; p < dataA.length; p += 4) {
      const dr = Math.abs(dataA[p] - dataB[p]);
      const dg = Math.abs(dataA[p + 1] - dataB[p + 1]);
      const db = Math.abs(dataA[p + 2] - dataB[p + 2]);
      const da = Math.abs(dataA[p + 3] - dataB[p + 3]);
      const maxDiff = Math.max(dr, dg, db, da);

      if (maxDiff > threshold) {
        diffPixels++;
        out.data[p] = DIFF_HIGHLIGHT_RGB[0];
        out.data[p + 1] = DIFF_HIGHLIGHT_RGB[1];
        out.data[p + 2] = DIFF_HIGHLIGHT_RGB[2];
        out.data[p + 3] = Math.min(255, 210 + maxDiff);
      } else {
        out.data[p] = dataB[p];
        out.data[p + 1] = dataB[p + 1];
        out.data[p + 2] = dataB[p + 2];
        out.data[p + 3] = Math.round(dataB[p + 3] * 0.72);
      }
    }

    ctx.putImageData(out, 0, 0);
    const deltaPct = (diffPixels / totalPixels) * 100;
    return {
      matchPct: Number((100 - deltaPct).toFixed(2)),
      deltaPct: Number(deltaPct.toFixed(2)),
    };
  } catch {
    ctx.clearRect(0, 0, diffSize, diffSize);
    return { matchPct: 0, deltaPct: 100 };
  }
};
