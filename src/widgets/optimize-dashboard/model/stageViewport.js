const MIN_PAN_ZOOM = 0.25;
const MAX_PAN_ZOOM = 16;
const ZOOM_STEP = 1.15;
const FIT_BASE_PX = 224;
const DEFAULT_SIZE = 24;

const syncNodesOverlayScale = (containers, renderedSize) => {
  const size = renderedSize > 0 ? renderedSize : FIT_BASE_PX;
  const anchorPx = Math.min(4.25, Math.max(1.75, size * 0.019));
  const handlePx = Math.min(2.5, Math.max(1.1, size * 0.011));
  for (const container of containers) {
    const svg = container?.querySelector(".opt-nodes-svg");
    if (!svg) {
      continue;
    }
    const vbMax = Number.parseFloat(svg.dataset.vbMax || "") || DEFAULT_SIZE;
    const unitPerPx = vbMax / size;
    const anchorR = String(anchorPx * unitPerPx);
    const handleR = String(handlePx * unitPerPx);
    for (const el of svg.querySelectorAll(".opt-node-anchor")) {
      el.setAttribute("r", anchorR);
    }
    for (const el of svg.querySelectorAll(".opt-node-handle")) {
      el.setAttribute("r", handleR);
    }
  }
};

export const createStageViewport = ({
  stages,
  transforms,
  overlays,
  getBaseSize,
  getZoomMode,
  setZoomMode,
  isSizesMode,
  onZoomChange,
  signal,
}) => {
  let panX = 0;
  let panY = 0;
  let scale = 1;
  let lastRenderedSize = FIT_BASE_PX;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragOriginX = 0;
  let dragOriginY = 0;

  const getRenderedMetrics = () => {
    const mode = getZoomMode() || "fit";
    const { w, h } = getBaseSize();
    const is100 = mode === "100";
    const isFit = mode === "fit";
    const nativeMax = Math.max(w, h) || DEFAULT_SIZE;
    const renderedSize = is100 ? nativeMax * scale : FIT_BASE_PX * scale;
    const aspect = w / h || 1;
    const artW = aspect >= 1 ? renderedSize : renderedSize * aspect;
    const artH = aspect >= 1 ? renderedSize / aspect : renderedSize;
    const realPct = Math.round((renderedSize / nativeMax) * 100);
    return { is100, isFit, renderedSize, artW, artH, realPct };
  };

  const applyTransform = () => {
    const { renderedSize, artW, artH } = getRenderedMetrics();
    lastRenderedSize = renderedSize;
    const tf = `translate(${panX}px, ${panY}px)`;
    for (const el of transforms) {
      if (el) {
        el.style.transform = tf;
        el.style.setProperty("--opt-art-w", `${artW}px`);
        el.style.setProperty("--opt-art-h", `${artH}px`);
        el.style.setProperty("--opt-zoom", String(scale));
      }
    }
    syncNodesOverlayScale(overlays, renderedSize);
  };

  const reset = () => {
    panX = 0;
    panY = 0;
    scale = 1;
    applyTransform();
  };

  const bindStage = (stageEl) => {
    if (!stageEl) {
      return;
    }
    stageEl.addEventListener(
      "pointerdown",
      (e) => {
        if (isSizesMode() || e.button !== 0 || e.target.closest("button")) {
          return;
        }
        isDragging = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragOriginX = panX;
        dragOriginY = panY;
        stageEl.setPointerCapture?.(e.pointerId);
        for (const s of stages) {
          s?.classList.add("is-dragging");
        }
      },
      { signal }
    );
    stageEl.addEventListener(
      "pointermove",
      (e) => {
        if (!isDragging) {
          return;
        }
        panX = dragOriginX + (e.clientX - dragStartX);
        panY = dragOriginY + (e.clientY - dragStartY);
        applyTransform();
      },
      { signal }
    );
    const endDrag = () => {
      if (!isDragging) {
        return;
      }
      isDragging = false;
      for (const s of stages) {
        s?.classList.remove("is-dragging");
      }
    };
    stageEl.addEventListener("pointerup", endDrag, { signal });
    stageEl.addEventListener("pointercancel", endDrag, { signal });
    stageEl.addEventListener(
      "dblclick",
      (e) => {
        if (e.target.closest("button, .ui-segmented")) {
          return;
        }
        reset();
        setZoomMode("fit");
        onZoomChange?.();
      },
      { signal }
    );
    stageEl.addEventListener(
      "wheel",
      (e) => {
        if (isSizesMode()) {
          return;
        }
        e.preventDefault();
        const factor = e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
        scale = Math.min(MAX_PAN_ZOOM, Math.max(MIN_PAN_ZOOM, scale * factor));
        setZoomMode("manual");
        applyTransform();
        onZoomChange?.();
      },
      { passive: false, signal }
    );
  };

  for (const stage of stages) {
    bindStage(stage);
  }

  return {
    applyTransform,
    reset,
    getRenderedMetrics,
    syncOverlays: () => syncNodesOverlayScale(overlays, lastRenderedSize),
  };
};
