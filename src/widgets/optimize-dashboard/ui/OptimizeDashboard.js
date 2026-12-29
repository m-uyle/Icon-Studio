import {
  buildBoundsOverlayMarkup,
  buildNodesOverlayMarkup,
  buildOutlineMarkup,
  buildSizesMatrixMarkup,
  detectSmartStageBg,
  formatBytes,
  getIconSourceSvg,
  initCodeEditorPane,
  optimizeSvg,
  parseViewBoxString,
  renderCanvasDiff,
  renderRasterizedSvg,
  sanitizeSvgForPreview,
} from "../../../features/svg-optimizer/index.js";
import { createDropdown } from "../../../shared/ui/index.js";
import { createStageViewport } from "../model/stageViewport.js";

const DEFAULT_PIXEL_SIZE = 24;

const BG_OPTIONS = [
  { value: "auto", label: "Auto", shortLabel: "BG: Auto" },
  { value: "grid", label: "Grid", shortLabel: "BG: Grid" },
  { value: "white", label: "White", shortLabel: "BG: White" },
  { value: "dark", label: "Dark", shortLabel: "BG: Dark" },
  { value: "black", label: "Black", shortLabel: "BG: Black" },
  { value: "gray", label: "Gray", shortLabel: "BG: Gray" },
  { value: "custom", label: "Custom", shortLabel: "BG: Custom" },
];

const DIFF_SIZE_OPTIONS = [
  { value: "16", label: "16px" },
  { value: "24", label: "24px" },
  { value: "32", label: "32px" },
  { value: "48", label: "48px" },
  { value: "64", label: "64px" },
  { value: "256", label: "256px" },
];

const PREVIEW_RES_OPTIONS = [
  { value: "vector", label: "Vector" },
  ...DIFF_SIZE_OPTIONS,
];

const parseAssetDimensions = (iconItem) => {
  const parsed = parseViewBoxString(iconItem?.viewBox);
  return parsed
    ? { w: parsed.w, h: parsed.h }
    : { w: DEFAULT_PIXEL_SIZE, h: DEFAULT_PIXEL_SIZE };
};

export const initOptimizeDashboard = (
  rootEl,
  { getState, onBatchUpdated, onLoadSamples, showToast } = {}
) => {
  if (!rootEl) {
    return {
      render: () => {},
      optimizeActive: async () => {},
      optimizeSelected: async () => {},
      optimizeAll: async () => {},
      revertAll: () => {},
      destroy: () => {},
    };
  }

  const ac = new AbortController();
  const { signal } = ac;

  const emptyState = rootEl.querySelector("#optEmptyState");
  const workspace = rootEl.querySelector("#optWorkspace");
  const btnLoadSamples = rootEl.querySelector("#btnOptLoadSamples");

  const metricOrig = rootEl.querySelector("#optMetricOrig");
  const metricOpt = rootEl.querySelector("#optMetricOpt");
  const metricSaved = rootEl.querySelector("#optMetricSaved");
  const metricElementsOrig = rootEl.querySelector("#optMetricElementsOrig");
  const metricElementsOpt = rootEl.querySelector("#optMetricElementsOpt");
  const metricNodesOrig = rootEl.querySelector("#optMetricNodesOrig");
  const metricNodesOpt = rootEl.querySelector("#optMetricNodesOpt");
  const metricPathsOrig = rootEl.querySelector("#optMetricPathsOrig");
  const metricPathsOpt = rootEl.querySelector("#optMetricPathsOpt");

  const bgDropdownHost = rootEl.querySelector("#optBgDropdown");
  const diffSizeWrap = rootEl.querySelector("#optDiffSizeWrap");
  const diffSizeDropdownHost = rootEl.querySelector("#optDiffSizeDropdown");
  const customBgWrap = rootEl.querySelector("#optCustomBgWrap");
  const customBgInput = rootEl.querySelector("#optCustomBgInput");
  const btnZoomPct = rootEl.querySelector("#btnOptZoomPct");
  const btnZoomFit = rootEl.querySelector("#btnOptZoomFit");
  const toggleButtons = Array.from(rootEl.querySelectorAll(".opt-toggle-btn"));

  const stageSource = rootEl.querySelector("#optStageSource");
  const stageResult = rootEl.querySelector("#optStageResult");
  const transformSource = rootEl.querySelector("#optTransformSource");
  const transformResult = rootEl.querySelector("#optTransformResult");
  const previewSource = rootEl.querySelector("#optPreviewSource");
  const previewResult = rootEl.querySelector("#optPreviewResult");
  const overlaySource = rootEl.querySelector("#optOverlaySource");
  const overlayResult = rootEl.querySelector("#optOverlayResult");
  const sourceDiffCanvas = rootEl.querySelector("#optSourceDiffCanvas");
  const diffCanvas = rootEl.querySelector("#optDiffCanvas");
  const diffBadge = rootEl.querySelector("#optDiffBadge");
  const resultLabel = rootEl.querySelector("#optResultLabel");
  const btnPeekSource = rootEl.querySelector("#btnOptPeekSource");
  const peekEyeIcon = btnPeekSource?.querySelector(".opt-peek-btn__eye");
  const peekEyeOffIcon = btnPeekSource?.querySelector(".opt-peek-btn__eye-off");

  let activeMode = null;
  let renderResolution = "vector";
  let diffSize = DEFAULT_PIXEL_SIZE;
  let isPeeking = false;
  let activeRunId = 0;
  let activeDiffId = 0;
  let lastResult = null;
  let lastSource = "";

  const getEffectiveBaseSize = () => {
    const state = getState();
    if (
      activeMode === "sizes" ||
      activeMode === "outline" ||
      renderResolution === "vector"
    ) {
      return parseAssetDimensions(state.batchQueue[state.batchIndex]);
    }
    const px = Number.parseInt(renderResolution, 10) || diffSize;
    return { w: px, h: px };
  };

  let viewport = null;

  const applyZoom = () => {
    const isSizes = activeMode === "sizes";
    const { is100, isFit, realPct } = viewport.getRenderedMetrics();
    for (const stage of [stageSource, stageResult]) {
      stage?.classList.toggle("is-zoom-100", is100);
    }
    if (btnZoomPct) {
      btnZoomPct.disabled = isSizes;
      btnZoomPct.textContent = isSizes ? "100%" : `${realPct}%`;
      btnZoomPct.classList.toggle("active", !isSizes && is100);
    }
    if (btnZoomFit) {
      btnZoomFit.disabled = isSizes;
      btnZoomFit.classList.toggle("active", !isSizes && isFit);
    }
    viewport.applyTransform();
  };

  viewport = createStageViewport({
    stages: [stageSource, stageResult],
    transforms: [transformSource, transformResult],
    overlays: [overlaySource, overlayResult],
    getBaseSize: getEffectiveBaseSize,
    getZoomMode: () => getState().optimizeZoomMode || "fit",
    setZoomMode: (mode) => {
      getState().optimizeZoomMode = mode;
    },
    isSizesMode: () => activeMode === "sizes",
    onZoomChange: applyZoom,
    signal,
  });

  let editorSource;
  let editorResult;

  const syncCodeCollapse = (collapsed) => {
    editorSource?.setCollapsed(collapsed);
    editorResult?.setCollapsed(collapsed);
  };

  editorSource = initCodeEditorPane(rootEl.querySelector("#optEditorSource"), {
    editable: true,
    enableFind: true,
    onChange: (nextCode) => {
      const state = getState();
      const item = state.batchQueue[state.batchIndex];
      if (!item) {
        return;
      }
      item.rawSource = nextCode;
      void runPreviewOptimization(false, { syncSourceEditor: false });
    },
    onToggleCollapse: syncCodeCollapse,
    onNotify: (msg) => showToast?.(msg),
  });

  editorResult = initCodeEditorPane(rootEl.querySelector("#optEditorResult"), {
    editable: false,
    enableFind: false,
    onToggleCollapse: syncCodeCollapse,
    onNotify: (msg) => showToast?.(msg),
  });

  const bgDropdown = createDropdown(bgDropdownHost, {
    options: BG_OPTIONS,
    value: getState()?.optimizeBg || "auto",
    ariaLabel: "Preview background",
    signal,
    onChange: (nextBg) => {
      getState().optimizeBg = nextBg;
      applyStageBackground();
    },
  });

  const resolutionDropdown = createDropdown(diffSizeDropdownHost, {
    options: PREVIEW_RES_OPTIONS,
    value: renderResolution,
    ariaLabel: "Preview resolution",
    signal,
    onChange: (nextVal) => {
      if (nextVal === "vector") {
        renderResolution = "vector";
      } else {
        const parsed = Number.parseInt(nextVal, 10) || DEFAULT_PIXEL_SIZE;
        diffSize = parsed;
        renderResolution = String(parsed);
      }
      void renderPreviews();
    },
  });

  const syncResolutionSelector = () => {
    const hideSelector = activeMode === "sizes" || activeMode === "outline";
    const isDiff = activeMode === "diff";
    diffSizeWrap?.classList.toggle("is-hidden", hideSelector);
    if (isDiff) {
      if (renderResolution === "vector") {
        diffSize = DEFAULT_PIXEL_SIZE;
        renderResolution = String(DEFAULT_PIXEL_SIZE);
      }
      resolutionDropdown.setOptions(DIFF_SIZE_OPTIONS, String(diffSize));
    } else if (!hideSelector) {
      resolutionDropdown.setOptions(PREVIEW_RES_OPTIONS, renderResolution);
    }
  };

  const applyStageBackground = () => {
    const state = getState();
    const bg = state.optimizeBg || "auto";
    const isCustom = bg === "custom";
    const isAuto = bg === "auto";
    bgDropdown.setValue(bg);
    customBgWrap?.classList.toggle("is-hidden", !isCustom);
    const optCode = lastResult?.code || lastSource;
    const stages = [
      { el: stageSource, svg: lastSource },
      { el: stageResult, svg: isPeeking ? lastSource : optCode },
    ];
    for (const { el: stage, svg } of stages) {
      if (!stage) {
        continue;
      }
      stage.dataset.bg = isAuto ? detectSmartStageBg(svg) : bg;
      if (isCustom) {
        stage.style.setProperty(
          "--opt-custom-bg",
          state.optimizeCustomBg || "var(--optimize-preview-light)"
        );
      } else {
        stage.style.removeProperty("--opt-custom-bg");
      }
    }
  };

  const syncToggleButtons = () => {
    for (const btn of toggleButtons) {
      const active = activeMode === btn.dataset.optToggle;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.classList.toggle("is-active", active);
    }
  };

  const updateMetrics = (res) => {
    if (!res) {
      return;
    }
    if (metricOrig) {
      metricOrig.textContent = `${formatBytes(res.origBytes)} (gzip ${formatBytes(res.origGzip)})`;
    }
    if (metricOpt) {
      metricOpt.textContent = `${formatBytes(res.optBytes)} (gzip ${formatBytes(res.optGzip)})`;
    }
    if (metricSaved) {
      const pct = res.savedPct;
      let sign = "";
      if (pct > 0) {
        sign = "-";
      } else if (pct < 0) {
        sign = "+";
      }
      metricSaved.textContent = `(${sign}${Math.abs(pct).toFixed(1)}%)`;
      metricSaved.classList.toggle("is-positive", pct > 0);
      metricSaved.classList.toggle("is-negative", pct < 0);
    }
    if (metricElementsOrig) {
      metricElementsOrig.textContent = String(res.origStructure.elements);
    }
    if (metricElementsOpt) {
      metricElementsOpt.textContent = String(res.optStructure.elements);
    }
    if (metricNodesOrig) {
      metricNodesOrig.textContent = String(res.origStructure.nodes);
    }
    if (metricNodesOpt) {
      metricNodesOpt.textContent = String(res.optStructure.nodes);
    }
    if (metricPathsOrig) {
      metricPathsOrig.textContent = String(res.origStructure.paths);
    }
    if (metricPathsOpt) {
      metricPathsOpt.textContent = String(res.optStructure.paths);
    }
  };

  const renderPreviews = async () => {
    syncToggleButtons();
    syncResolutionSelector();
    applyStageBackground();
    const optCode = lastResult?.code || lastSource;
    const rightSvg = isPeeking ? lastSource : optCode;

    if (resultLabel) {
      resultLabel.textContent = isPeeking ? "Source" : "Optimized";
    }
    if (overlaySource) {
      overlaySource.innerHTML = "";
    }
    if (overlayResult) {
      overlayResult.innerHTML = "";
    }
    sourceDiffCanvas?.classList.add("is-hidden");
    diffCanvas?.classList.add("is-hidden");
    diffBadge?.classList.add("is-hidden");

    if (activeMode === "sizes") {
      viewport.reset();
      applyZoom();
      if (previewSource) {
        previewSource.innerHTML = buildSizesMatrixMarkup(lastSource);
      }
      if (previewResult) {
        previewResult.innerHTML = buildSizesMatrixMarkup(rightSvg);
      }
      return;
    }

    applyZoom();

    const useRaster =
      renderResolution !== "vector" &&
      activeMode !== "diff" &&
      activeMode !== "outline";

    if (activeMode === "outline") {
      if (previewSource) {
        previewSource.innerHTML = buildOutlineMarkup(lastSource);
      }
      if (previewResult) {
        previewResult.innerHTML = buildOutlineMarkup(rightSvg);
      }
    } else if (activeMode !== "diff") {
      if (previewSource) {
        previewSource.innerHTML = useRaster
          ? ""
          : sanitizeSvgForPreview(lastSource);
      }
      if (previewResult) {
        previewResult.innerHTML = useRaster
          ? ""
          : sanitizeSvgForPreview(rightSvg);
      }
    }

    if (useRaster) {
      const px = Number.parseInt(renderResolution, 10) || DEFAULT_PIXEL_SIZE;
      sourceDiffCanvas?.classList.remove("is-hidden");
      diffCanvas?.classList.remove("is-hidden");
      await Promise.all([
        renderRasterizedSvg([sourceDiffCanvas], lastSource, px),
        renderRasterizedSvg([diffCanvas], rightSvg, px),
      ]);
    }

    const srcOverlayParts = [];
    const resOverlayParts = [];

    if (activeMode === "outline") {
      srcOverlayParts.push(buildNodesOverlayMarkup(lastSource));
      resOverlayParts.push(buildNodesOverlayMarkup(rightSvg));
    }
    if (activeMode === "bounds") {
      srcOverlayParts.push(buildBoundsOverlayMarkup());
      resOverlayParts.push(buildBoundsOverlayMarkup());
    }

    if (overlaySource) {
      overlaySource.innerHTML = srcOverlayParts.join("");
    }
    if (overlayResult) {
      overlayResult.innerHTML = resOverlayParts.join("");
    }
    if (activeMode === "outline") {
      viewport.syncOverlays();
    }

    if (activeMode === "diff") {
      const diffId = ++activeDiffId;
      sourceDiffCanvas?.classList.remove("is-hidden");
      diffCanvas?.classList.remove("is-hidden");
      if (previewSource) {
        previewSource.innerHTML = "";
      }
      if (previewResult) {
        previewResult.innerHTML = "";
      }
      if (isPeeking) {
        await renderRasterizedSvg(
          [sourceDiffCanvas, diffCanvas],
          lastSource,
          diffSize
        );
        return;
      }
      const { matchPct } = await renderCanvasDiff(
        diffCanvas,
        lastSource,
        optCode,
        {
          sensitivity: "normal",
          size: diffSize,
          sourceCanvasEl: sourceDiffCanvas,
        }
      );
      if (diffId !== activeDiffId || activeMode !== "diff" || isPeeking) {
        return;
      }
      if (diffBadge) {
        diffBadge.textContent = `${matchPct}%`;
        diffBadge.title = "Pixel match at selected resolution";
        diffBadge.classList.remove("is-hidden");
      }
    }
  };

  const runPreviewOptimization = async (
    commitToItem = false,
    { syncSourceEditor = true } = {}
  ) => {
    const state = getState();
    const item = state.batchQueue[state.batchIndex];
    if (!item) {
      return;
    }
    const runId = ++activeRunId;
    const rawSvg = getIconSourceSvg(item);
    lastSource = rawSvg;

    const result = await optimizeSvg(rawSvg, state.optimizeOptions, {
      fileName: item.name,
    });
    if (runId !== activeRunId) {
      return;
    }

    lastResult = result;
    if (commitToItem && !result.error) {
      item.optimized = result;
      onBatchUpdated?.();
    }

    if (syncSourceEditor) {
      editorSource.setCode(rawSvg);
    }
    editorResult.setCode(result.code);
    updateMetrics(result);
    await renderPreviews();
  };

  const optimizeSingleItem = async (item) => {
    const state = getState();
    const rawSvg = getIconSourceSvg(item);
    const result = await optimizeSvg(rawSvg, state.optimizeOptions, {
      fileName: item.name,
    });
    if (!result.error) {
      item.optimized = result;
    }
    return result;
  };

  const optimizeActive = async () => {
    const state = getState();
    const item = state.batchQueue[state.batchIndex];
    if (!item) {
      return;
    }
    await runPreviewOptimization(true);
    showToast?.(`Optimized ${item.name}`);
  };

  const optimizeSelected = async () => {
    const state = getState();
    const indices =
      state.selectedCompareIndices.size > 0
        ? Array.from(state.selectedCompareIndices)
        : [state.batchIndex];
    const targets = indices.map((idx) => state.batchQueue[idx]).filter(Boolean);
    await Promise.all(targets.map((item) => optimizeSingleItem(item)));
    onBatchUpdated?.();
    await runPreviewOptimization(false);
    showToast?.(
      `Optimized ${targets.length} icon${targets.length === 1 ? "" : "s"}`
    );
  };

  const optimizeAll = async () => {
    const state = getState();
    await Promise.all(state.batchQueue.map((item) => optimizeSingleItem(item)));
    onBatchUpdated?.();
    await runPreviewOptimization(false);
    showToast?.(`Optimized all ${state.batchQueue.length} icons`);
  };

  const revertAll = () => {
    const state = getState();
    for (const item of state.batchQueue) {
      item.optimized = null;
    }
    onBatchUpdated?.();
    showToast?.("Reverted optimization for all icons");
  };

  const render = () => {
    const state = getState();
    const hasItems = state.batchQueue.length > 0;
    emptyState?.classList.toggle("is-hidden", hasItems);
    workspace?.classList.toggle("is-hidden", !hasItems);
    applyStageBackground();
    applyZoom();
    if (hasItems) {
      void runPreviewOptimization(false);
    }
  };

  const syncPeekIcon = () => {
    peekEyeIcon?.classList.toggle("is-hidden", isPeeking);
    peekEyeOffIcon?.classList.toggle("is-hidden", !isPeeking);
  };
  const startPeek = (e) => {
    e.stopPropagation();
    if (isPeeking) {
      return;
    }
    isPeeking = true;
    btnPeekSource?.classList.add("is-active");
    syncPeekIcon();
    void renderPreviews();
  };
  const stopPeek = () => {
    if (!isPeeking) {
      return;
    }
    isPeeking = false;
    btnPeekSource?.classList.remove("is-active");
    syncPeekIcon();
    void renderPreviews();
  };
  btnPeekSource?.addEventListener("pointerdown", startPeek, { signal });
  btnPeekSource?.addEventListener("pointerup", stopPeek, { signal });
  btnPeekSource?.addEventListener("pointerleave", stopPeek, { signal });
  btnPeekSource?.addEventListener("pointercancel", stopPeek, { signal });

  btnLoadSamples?.addEventListener("click", () => onLoadSamples?.(), {
    signal,
  });

  customBgInput?.addEventListener(
    "input",
    () => {
      const state = getState();
      state.optimizeCustomBg = customBgInput.value;
      state.optimizeBg = "custom";
      applyStageBackground();
    },
    { signal }
  );

  const handleToggle = (key) => {
    activeMode = activeMode === key ? null : key;
    void renderPreviews();
  };

  for (const btn of toggleButtons) {
    const key = btn.dataset.optToggle;
    btn.addEventListener("click", () => handleToggle(key), { signal });
  }

  btnZoomPct?.addEventListener(
    "click",
    () => {
      getState().optimizeZoomMode = "100";
      viewport.reset();
      applyZoom();
    },
    { signal }
  );

  btnZoomFit?.addEventListener(
    "click",
    () => {
      getState().optimizeZoomMode = "fit";
      viewport.reset();
      applyZoom();
    },
    { signal }
  );

  const destroy = () => {
    bgDropdown.destroy();
    resolutionDropdown.destroy();
    editorSource.destroy();
    editorResult.destroy();
    ac.abort();
  };

  return {
    render,
    optimizeActive,
    optimizeSelected,
    optimizeAll,
    revertAll,
    destroy,
  };
};
