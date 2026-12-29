import { OpticalAnalyzer, SAMPLE_ICONS } from "../../../entities/icon/index.js";
import { initGlobalDropZone } from "../../../features/batch-import/index.js";
import { initWelcomeModal } from "../../../features/onboarding/index.js";
import {
  createToastController,
  initTooltipSystem,
} from "../../../shared/ui/index.js";
import {
  assetsSidebarTemplate,
  initAssetsSidebar,
} from "../../../widgets/assets-sidebar/index.js";
import {
  canvasViewportTemplate,
  initCanvasViewport,
} from "../../../widgets/canvas-viewport/index.js";
import {
  initInspectorSidebar,
  inspectorSidebarTemplate,
} from "../../../widgets/inspector-sidebar/index.js";
import {
  initMatrixDashboard,
  matrixDashboardTemplate,
} from "../../../widgets/matrix-dashboard/index.js";
import {
  initOptimizeDashboard,
  optimizeDashboardTemplate,
} from "../../../widgets/optimize-dashboard/index.js";
import {
  initRenameDashboard,
  renameDashboardTemplate,
} from "../../../widgets/rename-dashboard/index.js";
import {
  initWorkspaceHeader,
  workspaceHeaderTemplate,
} from "../../../widgets/workspace-header/index.js";

/**
 * StudioPage — Composes all 5 widgets and wires cross-widget events via callback inversion.
 */
export function mountStudioPage(
  rootEl,
  { getState, setState, subscribe, resetState } = {}
) {
  if (!rootEl) {
    return { unmount: () => {} };
  }

  const ac = new AbortController();
  const { signal } = ac;

  if (!rootEl.querySelector(".studio-shell")) {
    rootEl.innerHTML = `
      <div class="studio-shell">
        ${assetsSidebarTemplate}
        <main class="ui-panel studio-main">
          ${workspaceHeaderTemplate}
          ${canvasViewportTemplate}
          ${matrixDashboardTemplate}
          ${renameDashboardTemplate}
          ${optimizeDashboardTemplate}
        </main>
        ${inspectorSidebarTemplate}
      </div>
      <div aria-live="polite" class="ui-toast" id="toast" role="status">
        <span id="toastMsg">Ready</span>
      </div>
    `;
  }
  const toast = createToastController(
    rootEl.querySelector("#toast"),
    rootEl.querySelector("#toastMsg")
  );
  const tooltip = initTooltipSystem();

  const viewportArea = rootEl.querySelector("#viewportArea");
  const matrixArea = rootEl.querySelector("#matrixArea");
  const renameArea = rootEl.querySelector("#renameArea");
  const optimizeArea = rootEl.querySelector("#optimizeArea");

  let assetsSidebar;
  let workspaceHeader;
  let canvasViewport;
  let matrixDashboard;
  let renameDashboard;
  let optimizeDashboard;
  let inspectorSidebar;
  let preViewTab = null;

  function renderActiveWorkspace() {
    const state = getState();
    inspectorSidebar.updateQaHealthStrip();
    if (state.workspaceView === "matrix") {
      matrixDashboard.render();
    } else if (state.workspaceView === "rename") {
      renameDashboard.render();
    } else if (state.workspaceView === "optimize") {
      optimizeDashboard.render();
    } else {
      canvasViewport.render();
    }
  }

  function syncWorkspaceViewUI(viewMode) {
    const isCanvas = viewMode === "canvas";
    const isMatrix = viewMode === "matrix";
    const isRename = viewMode === "rename";
    const isOptimize = viewMode === "optimize";
    viewportArea?.classList.toggle("is-hidden", !isCanvas);
    matrixArea?.classList.toggle("is-hidden", !isMatrix);
    renameArea?.classList.toggle("is-hidden", !isRename);
    optimizeArea?.classList.toggle("is-hidden", !isOptimize);
    const inspEl = rootEl.querySelector("#inspectorSidebar");
    inspEl?.classList.toggle("is-matrix-mode", isMatrix);
    inspectorSidebar?.setRenameMode(isRename);
    inspectorSidebar?.setOptimizeMode(isOptimize);
    assetsSidebar?.syncBatchUI();
    workspaceHeader?.sync();
  }

  function setWorkspaceView(viewMode) {
    const state = getState();
    const prevView = state.workspaceView;
    if (prevView === viewMode) {
      return;
    }

    if (prevView === "rename") {
      renameDashboard.leaveSession();
      inspectorSidebar.resetRenameRules();
    }

    if (prevView === "canvas" && viewMode !== "canvas") {
      preViewTab = state.activeTab;
    }

    if (viewMode === "matrix" && state.activeTab !== "inspection") {
      inspectorSidebar.switchTab("inspection");
    } else if (viewMode === "canvas" && preViewTab) {
      if (state.activeTab !== preViewTab) {
        inspectorSidebar.switchTab(preViewTab);
      }
      preViewTab = null;
    }

    if (viewMode === "rename") {
      inspectorSidebar.resetRenameRules();
      renameDashboard.enterSession();
    }

    if (setState) {
      setState({ workspaceView: viewMode });
    } else {
      state.workspaceView = viewMode;
      syncWorkspaceViewUI(viewMode);
      renderActiveWorkspace();
    }
  }

  function setTheme(newTheme) {
    const state = getState();
    for (const item of state.batchQueue) {
      item.cachedColorMarkups = {};
      item.subpixelReport = null;
      item.opticalMetrics = null;
    }
    OpticalAnalyzer.clearCache();
    if (setState) {
      setState({ theme: newTheme });
    } else {
      state.theme = newTheme;
      document.documentElement.setAttribute("data-theme", newTheme);
      workspaceHeader.sync();
      renderActiveWorkspace();
    }
  }

  function handleResetAll() {
    resetState();
    OpticalAnalyzer.clearCache();
    canvasViewport.fitToScreen(true);
    canvasViewport.resetPromptDismissed?.();
    setWorkspaceView("canvas");
    toast.show("Settings reset to 24 × 24 px");
  }

  function handleLoadSampleIcons() {
    let added = 0;
    for (const sample of SAMPLE_ICONS) {
      if (assetsSidebar.appendSvgString(sample.raw, sample.name, false)) {
        added++;
      }
    }
    if (added > 0) {
      assetsSidebar.switchBatchIndex(0);
      assetsSidebar.syncBatchUI();
      renderActiveWorkspace();
      toast.show(`Loaded ${added} demo icons`);
    }
  }

  const welcomeModal = initWelcomeModal({
    onLoadSamples: handleLoadSampleIcons,
  });
  welcomeModal.maybeAutoOpen();

  canvasViewport = initCanvasViewport(viewportArea, {
    getState,
    showToast: toast.show,
    inspectorEl: rootEl.querySelector("#inspectorSidebar"),
  });

  matrixDashboard = initMatrixDashboard(matrixArea, {
    getState,
    onLoadSamples: handleLoadSampleIcons,
  });

  renameDashboard = initRenameDashboard(renameArea, {
    getState,
    onNamesChanged: () => {
      assetsSidebar?.syncBatchUI();
    },
    onStatusChanged: (status) => {
      inspectorSidebar?.syncRenameStatus(status);
    },
    onLoadSamples: handleLoadSampleIcons,
    onReset: () => {
      inspectorSidebar.resetRenameRules();
      renameDashboard.resetAll();
    },
    showToast: toast.show,
  });

  optimizeDashboard = initOptimizeDashboard(optimizeArea, {
    getState,
    onBatchUpdated: () => {
      assetsSidebar?.syncBatchUI();
    },
    onLoadSamples: handleLoadSampleIcons,
    showToast: toast.show,
  });

  workspaceHeader = initWorkspaceHeader(
    rootEl.querySelector("#workspaceHeader"),
    {
      getState,
      onWorkspaceViewChange: setWorkspaceView,
      onThemeChange: setTheme,
      onResetAll: handleResetAll,
      onOpenHelp: () => welcomeModal.open(),
    }
  );

  inspectorSidebar = initInspectorSidebar(
    rootEl.querySelector("#inspectorSidebar"),
    {
      getState,
      onGeometryChange: (isDimChange) => {
        if (isDimChange) {
          canvasViewport.syncZoomOnDimensionChange();
        }
        renderActiveWorkspace();
      },
      onPresetApplied: () => {
        canvasViewport.syncZoomOnDimensionChange();
        renderActiveWorkspace();
      },
      onLayerChange: () => {
        renderActiveWorkspace();
      },
      onTabChange: () => {
        renderActiveWorkspace();
      },
      onQaMetricsReady: () => {
        if (getState().workspaceView === "canvas") {
          canvasViewport.refreshQaOverlaysOnly();
        }
      },
      onRenameRulesChange: (rules) => {
        renameDashboard.applyRules(rules);
      },
      onRenameFixDuplicates: () => {
        renameDashboard.fixDuplicates();
      },
      onOptimizeOptionsChange: (nextOptions) => {
        getState().optimizeOptions = nextOptions;
        if (getState().workspaceView === "optimize") {
          optimizeDashboard.render();
        }
      },
      onOptimizeActive: async () => {
        inspectorSidebar.setOptimizeBusy(true);
        try {
          await optimizeDashboard.optimizeActive();
        } finally {
          inspectorSidebar.setOptimizeBusy(false);
        }
      },
      onOptimizeSelected: async () => {
        inspectorSidebar.setOptimizeBusy(true);
        try {
          await optimizeDashboard.optimizeSelected();
        } finally {
          inspectorSidebar.setOptimizeBusy(false);
        }
      },
      onOptimizeAll: async () => {
        inspectorSidebar.setOptimizeBusy(true);
        try {
          await optimizeDashboard.optimizeAll();
        } finally {
          inspectorSidebar.setOptimizeBusy(false);
        }
      },
      showToast: toast.show,
    }
  );

  assetsSidebar = initAssetsSidebar(rootEl.querySelector("#assetsSidebar"), {
    getState,
    onBatchChanged: (shouldRefit) => {
      if (shouldRefit && getState().zoomMode === "fit") {
        canvasViewport.fitToScreen(false);
      }
      if (getState().workspaceView === "optimize") {
        inspectorSidebar.syncOptimizeRules();
      }
      renderActiveWorkspace();
    },
    onFitModeChanged: () => {
      renderActiveWorkspace();
    },
    onTransformArtwork: () => {
      renderActiveWorkspace();
    },
    onCompareChanged: () => {
      if (getState().zoomMode === "fit") {
        canvasViewport.fitToScreen(false);
      }
      if (getState().workspaceView === "optimize") {
        inspectorSidebar.syncOptimizeRules();
      }
      renderActiveWorkspace();
    },
    onItemRenamed: (itemId, nextFilename) => {
      renameDashboard?.syncExternalRename(itemId, nextFilename);
    },
    onRevertOptimize: (idx) => {
      const state = getState();
      const item = state.batchQueue[idx];
      if (!item) {
        return;
      }
      item.optimized = null;
      assetsSidebar.syncBatchUI();
      if (state.workspaceView === "optimize") {
        optimizeDashboard.render();
      }
      toast.show(`Reverted optimization for ${item.name}`);
    },
    showToast: toast.show,
  });

  window.addEventListener(
    "keydown",
    (e) => {
      const isDialogOpen = Boolean(document.querySelector("dialog[open]"));
      if (isDialogOpen) {
        return;
      }

      const state = getState();
      const target = e.target;
      const isInteractive =
        ["INPUT", "BUTTON", "SELECT", "TEXTAREA"].includes(target?.tagName) ||
        target?.isContentEditable ||
        Boolean(
          target?.closest(
            '[role="button"], [role="slider"], [role="textbox"], .dim-scrubber, .precision-scrubber'
          )
        );

      if (
        e.key === "Escape" &&
        !isInteractive &&
        (state.workspaceView === "matrix" ||
          state.workspaceView === "rename" ||
          state.workspaceView === "optimize")
      ) {
        e.preventDefault();
        setWorkspaceView("canvas");
        return;
      }

      if (
        e.code === "Space" &&
        !state.isSpaceDown &&
        !isInteractive &&
        state.workspaceView === "canvas"
      ) {
        e.preventDefault();
        state.isSpaceDown = true;
      }

      if (
        state.batchQueue.length > 1 &&
        !isInteractive &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        if (e.key === "[") {
          assetsSidebar.switchBatchIndex(state.batchIndex - 1);
        }
        if (e.key === "]") {
          assetsSidebar.switchBatchIndex(state.batchIndex + 1);
        }
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        !isInteractive &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        state.batchQueue.length > 0
      ) {
        e.preventDefault();
        assetsSidebar.removeIconFromBatch(state.batchIndex);
        toast.show("Icon deleted from queue");
      }

      if (e.key === "?" && !isInteractive) {
        e.preventDefault();
        welcomeModal.open();
      }
    },
    { signal }
  );

  window.addEventListener(
    "keyup",
    (e) => {
      if (e.code === "Space") {
        getState().isSpaceDown = false;
      }
    },
    { signal }
  );

  const globalDropZone = initGlobalDropZone({
    container: rootEl,
    onImportFiles: async (svgFiles) => {
      const fileTexts = await Promise.all(
        svgFiles.map(async (file) => ({
          name: file.name,
          text: await file.text(),
        }))
      );
      let added = 0;
      for (const item of fileTexts) {
        if (assetsSidebar.appendSvgString(item.text, item.name, false)) {
          added++;
        }
      }
      if (added > 0) {
        assetsSidebar.syncBatchUI();
        renderActiveWorkspace();
        toast.show(`Imported ${added} SVG${added > 1 ? "s" : ""}`);
      }
    },
    onImportSvgString: (svgMarkup, filename) => {
      assetsSidebar.appendSvgString(svgMarkup, filename, true);
    },
    onNotify: (msg) => toast.show(msg),
  });

  window.addEventListener(
    "resize",
    () => {
      const state = getState();
      if (state.workspaceView !== "canvas") {
        return;
      }
      if (state.zoomMode === "fit") {
        canvasViewport.fitToScreen(false);
      } else {
        canvasViewport.updateTransform();
      }
    },
    { signal }
  );

  window.addEventListener(
    "beforeunload",
    (e) => {
      if (getState().batchQueue.length > 0) {
        e.preventDefault();
        e.returnValue = "";
      }
    },
    { signal }
  );

  const unsubStore = subscribe?.((_state, changedKeys) => {
    if (changedKeys.includes("theme")) {
      document.documentElement.setAttribute("data-theme", getState().theme);
      workspaceHeader.sync();
    }
    if (changedKeys.includes("workspaceView")) {
      syncWorkspaceViewUI(getState().workspaceView);
    }
    if (
      changedKeys.includes("width") ||
      changedKeys.includes("height") ||
      changedKeys.includes("padding") ||
      changedKeys.includes("radius") ||
      changedKeys.includes("aspectLocked")
    ) {
      inspectorSidebar.syncAll();
      canvasViewport.syncZoomOnDimensionChange();
    }
    if (
      changedKeys.includes("artFitMode") ||
      changedKeys.includes("batchQueue") ||
      changedKeys.includes("batchIndex") ||
      changedKeys.includes("exportCodeFormat")
    ) {
      assetsSidebar.syncFitMode();
      assetsSidebar.syncExportControls();
      assetsSidebar.syncBatchUI();
    }
    renderActiveWorkspace();
  });

  inspectorSidebar.syncAll();
  assetsSidebar.syncFitMode();
  assetsSidebar.syncExportControls();
  assetsSidebar.syncBatchUI();
  setTheme(getState().theme);
  canvasViewport.fitToScreen(true);
  renderActiveWorkspace();

  function unmount() {
    unsubStore?.();
    ac.abort();
    welcomeModal.destroy();
    globalDropZone.destroy();
    workspaceHeader.destroy();
    canvasViewport.destroy();
    matrixDashboard.destroy();
    renameDashboard.destroy();
    optimizeDashboard.destroy();
    inspectorSidebar.destroy();
    assetsSidebar.destroy();
    toast.destroy();
    tooltip.destroy();
  }

  return { unmount };
}
