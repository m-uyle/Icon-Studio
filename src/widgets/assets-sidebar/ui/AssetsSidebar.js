import {
  getCompareGridCols,
  getSelectedIconsForDisplay,
  OpticalAnalyzer,
} from "../../../entities/icon/index.js";
import {
  parseSvgToIconItem,
  readSvgFiles,
} from "../../../features/batch-import/index.js";
import { escapeHtml } from "../../../shared/lib/index.js";
import { renderIcon, syncSegmentedButtons } from "../../../shared/ui/index.js";
import {
  createQueueReorderController,
  startInlineRename,
} from "../model/queueInteractions.js";
import { initExportSection } from "./exportSection.js";

const REMOVE_ICON_SVG = renderIcon("close");
const GRIP_ICON_SVG = renderIcon("grip");

/**
 * Left Panel Widget: Laconic Assets Queue (Input) & Production Export (Output)
 * with progressive disclosure for multi-icon compare and disabled empty-queue ZIP state.
 */
export function initAssetsSidebar(
  rootEl,
  {
    getState,
    onBatchChanged,
    onFitModeChanged,
    onTransformArtwork,
    onCompareChanged,
    onItemRenamed,
    onRevertOptimize,
    showToast,
  }
) {
  const ac = new AbortController();
  const { signal } = ac;

  const dropZone = rootEl.querySelector("#dropZone");
  const dropTextLabel = rootEl.querySelector("#dropTextLabel");
  const fileInput = rootEl.querySelector("#fileInput");
  const btnClearSvg = rootEl.querySelector("#btnClearSvg");
  const assetsCountBadge = rootEl.querySelector("#assetsCountBadge");

  const artworkToolbar = rootEl.querySelector("#artworkToolbar");
  const btnFitCanvas = rootEl.querySelector("#btnFitCanvas");
  const btnFitSafe = rootEl.querySelector("#btnFitSafe");
  const btnGridCols = rootEl.querySelector("#btnGridCols");
  const btnRotateArtwork = rootEl.querySelector("#btnRotateArtwork");
  const btnFlipArtwork = rootEl.querySelector("#btnFlipArtwork");

  const batchListCol = rootEl.querySelector("#batchListCol");
  const batchListHeader = rootEl.querySelector("#batchListHeader");
  const batchItemsList = rootEl.querySelector("#batchItemsList");
  const queueLiveRegion = rootEl.querySelector("#queueLiveRegion");
  const batchCompareActions = rootEl.querySelector("#batchCompareActions");
  let cancelActiveRename = null;
  const btnCompareAll = rootEl.querySelector("#btnCompareAll");
  const btnCompareReset = rootEl.querySelector("#btnCompareReset");

  const fitModeButtons = [
    { el: btnFitCanvas, value: "canvas" },
    { el: btnFitSafe, value: "safe" },
  ];
  const exportSection = initExportSection(rootEl, { getState, showToast });
  const syncExportControls = exportSection.sync;

  function appendSvgString(raw, filename, shouldNotify = true) {
    const state = getState();
    const item = parseSvgToIconItem(raw, filename, state.width, state.height);
    if (!item) {
      if (shouldNotify) {
        showToast("Invalid SVG content");
      }
      return false;
    }
    const wasEmpty = state.batchQueue.length === 0;
    state.batchQueue.push(item);
    if (shouldNotify) {
      if (wasEmpty && state.exportTarget === "guides") {
        state.exportTarget = "clean";
      }
      state.batchIndex = state.batchQueue.length - 1;
      syncBatchUI();
      onBatchChanged(true);
    }
    return true;
  }

  async function handleIncomingFiles(files) {
    const items = await readSvgFiles(files);
    if (!items.length) {
      return;
    }
    const prevLen = getState().batchQueue.length;
    let added = 0;
    items.forEach((item) => {
      if (appendSvgString(item.raw, item.name, false)) {
        added++;
      }
    });
    if (added > 0) {
      const state = getState();
      if (prevLen === 0 && state.exportTarget === "guides") {
        state.exportTarget = "clean";
      }
      state.batchIndex = prevLen;
      syncBatchUI();
      onBatchChanged(true);
    } else {
      showToast("No valid SVG files found");
    }
  }

  function syncActiveBadge() {
    const state = getState();
    const total = state.batchQueue.length;
    const hasItems = total > 0;
    const compareCount = state.selectedCompareIndices.size;
    const isComparing = compareCount >= 2;
    if (assetsCountBadge) {
      if (!hasItems) {
        assetsCountBadge.textContent = "";
      } else if (isComparing) {
        assetsCountBadge.textContent = `${compareCount} / ${total} compared`;
      } else {
        assetsCountBadge.textContent = `${state.batchIndex + 1} / ${total}`;
      }
      assetsCountBadge.classList.toggle("is-hidden", !hasItems);
      assetsCountBadge.classList.toggle("is-comparing", isComparing);
    }
  }

  function switchBatchIndex(newIdx) {
    const state = getState();
    if (!state.batchQueue.length) {
      return;
    }
    let target = newIdx;
    if (target < 0) {
      target = state.batchQueue.length - 1;
    }
    if (target >= state.batchQueue.length) {
      target = 0;
    }
    if (state.batchIndex === target) {
      return;
    }
    state.batchIndex = target;
    state.artRotation = 0;
    state.artFlipH = false;

    // Update active state in place so native `dblclick` and focus are never lost.
    if (batchItemsList) {
      const rows = batchItemsList.querySelectorAll(".batch-item");
      rows.forEach((row, idx) => {
        row.classList.toggle("is-active", idx === target);
      });
      rows[target]?.scrollIntoView({ block: "nearest" });
    }
    syncActiveBadge();
    onBatchChanged(false);
  }

  function removeIconFromBatch(idx) {
    const state = getState();
    if (idx < 0 || idx >= state.batchQueue.length) {
      return;
    }
    const wasMulti = state.selectedCompareIndices.size >= 2;
    state.batchQueue.splice(idx, 1);

    const nextSet = new Set();
    state.selectedCompareIndices.forEach((i) => {
      if (i < idx) {
        nextSet.add(i);
      } else if (i > idx) {
        nextSet.add(i - 1);
      }
    });
    state.selectedCompareIndices = nextSet;

    if (state.batchIndex >= state.batchQueue.length) {
      state.batchIndex = Math.max(0, state.batchQueue.length - 1);
    }
    syncBatchUI();
    const isNowMulti = state.selectedCompareIndices.size >= 2;
    onBatchChanged(wasMulti !== isNowMulti);
  }

  function syncBatchUI() {
    const state = getState();
    const total = state.batchQueue.length;
    const hasItems = total > 0;
    const canCompare = total >= 2;

    dropZone?.classList.toggle("is-compact", hasItems);
    if (dropTextLabel) {
      dropTextLabel.textContent = hasItems
        ? "Add SVGs (or Paste)"
        : "Drop, Select or Paste SVGs";
    }

    artworkToolbar?.classList.toggle("is-hidden", !hasItems);
    batchListCol?.classList.toggle("is-hidden", !hasItems);
    btnClearSvg?.classList.toggle("is-hidden", !hasItems);
    batchListHeader?.classList.toggle("is-hidden", !canCompare);
    batchCompareActions?.classList.toggle("is-hidden", !canCompare);

    const compareCount = state.selectedCompareIndices.size;
    const isComparing = compareCount >= 2;
    syncActiveBadge();

    if (btnGridCols) {
      btnGridCols.classList.toggle("is-hidden", !isComparing);
      if (isComparing) {
        const cols = getCompareGridCols(compareCount, state.compareCols);
        const rows = Math.ceil(compareCount / cols);
        btnGridCols.textContent =
          state.compareCols === "auto"
            ? `Auto ${cols}×${rows}`
            : `${cols}×${rows}`;
        btnGridCols.classList.toggle("is-active", state.compareCols !== "auto");
      }
    }

    if (!hasItems && state.exportTarget !== "guides") {
      state.exportTarget = "guides";
    }

    syncExportControls();

    if (hasItems && batchItemsList) {
      batchItemsList.innerHTML = "";
      state.batchQueue.forEach((item, idx) => {
        const isActive = idx === state.batchIndex;
        const isCompared = state.selectedCompareIndices.has(idx);

        const itemEl = document.createElement("div");
        itemEl.className = `ui-reorder-item batch-item${isActive ? " is-active" : ""}`;
        itemEl.dataset.itemId = item.id;
        const checkboxHtml = canCompare
          ? `<input type="checkbox" class="chk-compare-icon" id="chkCompare-${escapeHtml(item.id)}" name="chkCompare-${escapeHtml(item.id)}" data-index="${idx}" aria-label="Compare ${escapeHtml(item.name)}" ${isCompared ? "checked" : ""}>`
          : "";
        const handleHtml = canCompare
          ? `<button type="button" class="ui-reorder-handle" aria-label="Reorder ${escapeHtml(item.name)}. Drag or press Alt+Up/Down" data-tooltip="Drag to reorder (Alt+↑/↓)">${GRIP_ICON_SVG}</button>`
          : "";
        const isOptMode = state.workspaceView === "optimize";
        const optBadgeHtml =
          isOptMode && item.optimized
            ? `<button type="button" class="batch-item__opt-badge" aria-label="Revert optimization for ${escapeHtml(item.name)}" data-tooltip="Optimized — click to revert">Opt</button>`
            : "";
        itemEl.innerHTML = `
          <div class="ui-lead">
            ${handleHtml}
            ${checkboxHtml}
            <span class="ui-meta-label tnum">${(idx + 1).toString().padStart(2, "0")}</span>
            <span class="batch-item__name truncate" title="Double-click to rename">${escapeHtml(item.name)}</span>
          </div>
          <div class="batch-item__end">
            ${optBadgeHtml}
            <button type="button" class="batch-item__remove" aria-label="Remove ${escapeHtml(item.name)}" data-tooltip="Remove icon (Delete)">${REMOVE_ICON_SVG}</button>
          </div>
        `;

        const optBadgeBtn = itemEl.querySelector(".batch-item__opt-badge");
        optBadgeBtn?.addEventListener("click", (e) => {
          e.stopPropagation();
          onRevertOptimize?.(idx);
        });

        const chk = itemEl.querySelector(".chk-compare-icon");
        if (chk) {
          chk.addEventListener("click", (e) => e.stopPropagation());
          chk.addEventListener("change", (e) => {
            if (e.target.checked) {
              state.selectedCompareIndices.add(idx);
            } else {
              state.selectedCompareIndices.delete(idx);
            }
            syncBatchUI();
            onCompareChanged();
          });
        }

        const dragHandle = itemEl.querySelector(".ui-reorder-handle");
        dragHandle?.addEventListener("click", (e) => e.stopPropagation());

        const nameEl = itemEl.querySelector(".batch-item__name");
        nameEl?.addEventListener("dblclick", (e) => {
          e.stopPropagation();
          cancelActiveRename?.();
          cancelActiveRename = startInlineRename(itemEl, {
            item,
            allItems: state.batchQueue,
            onCommit: (nextFilename) => {
              cancelActiveRename = null;
              item.name = nextFilename;
              syncBatchUI();
              onItemRenamed?.(item.id, nextFilename);
              onBatchChanged(false);
            },
            onCancel: () => {
              cancelActiveRename = null;
            },
            showToast,
          });
        });

        itemEl.addEventListener("click", () => {
          if (itemEl.classList.contains("is-renaming")) {
            return;
          }
          switchBatchIndex(idx);
        });
        itemEl
          .querySelector(".batch-item__remove")
          .addEventListener("click", (e) => {
            e.stopPropagation();
            removeIconFromBatch(idx);
          });

        batchItemsList.appendChild(itemEl);
      });
      batchItemsList
        .querySelector(".batch-item.is-active")
        ?.scrollIntoView({ block: "nearest" });
    } else {
      if (batchItemsList) {
        batchItemsList.innerHTML = "";
      }
      state.selectedCompareIndices.clear();
    }
  }

  function syncFitMode() {
    syncSegmentedButtons(fitModeButtons, getState().artFitMode, "aria-checked");
  }

  btnFitCanvas?.addEventListener(
    "click",
    () => {
      getState().artFitMode = "canvas";
      OpticalAnalyzer.clearCache();
      syncFitMode();
      onFitModeChanged();
    },
    { signal }
  );

  btnFitSafe?.addEventListener(
    "click",
    () => {
      getState().artFitMode = "safe";
      OpticalAnalyzer.clearCache();
      syncFitMode();
      onFitModeChanged();
    },
    { signal }
  );

  dropZone?.addEventListener("click", () => fileInput?.click(), { signal });
  dropZone?.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput?.click();
      }
    },
    { signal }
  );

  fileInput?.addEventListener(
    "change",
    (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = "";
      if (files.length) {
        handleIncomingFiles(files);
      }
    },
    { signal }
  );

  ["dragover", "dragenter"].forEach((ev) => {
    dropZone?.addEventListener(
      ev,
      (e) => {
        e.preventDefault();
        dropZone.classList.add("is-dragover");
      },
      { signal }
    );
  });

  ["dragleave", "drop"].forEach((ev) => {
    dropZone?.addEventListener(
      ev,
      (e) => {
        e.preventDefault();
        dropZone.classList.remove("is-dragover");
      },
      { signal }
    );
  });

  dropZone?.addEventListener(
    "drop",
    (e) => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) {
        handleIncomingFiles(files);
      }
    },
    { signal }
  );

  btnGridCols?.addEventListener(
    "click",
    () => {
      const state = getState();
      const count = getSelectedIconsForDisplay(state).length;
      if (count < 2) {
        return;
      }
      const maxCols = Math.min(count, 4);
      const cycle = ["auto"];
      for (let c = 1; c <= maxCols; c++) {
        cycle.push(String(c));
      }
      const idx = cycle.indexOf(String(state.compareCols));
      state.compareCols = cycle[(idx + 1) % cycle.length];
      syncBatchUI();
      onCompareChanged();
      const cols = getCompareGridCols(count, state.compareCols);
      const rows = Math.ceil(count / cols);
      showToast(
        state.compareCols === "auto"
          ? `Layout: Auto (${cols}×${rows})`
          : `Layout: ${cols}×${rows}`
      );
    },
    { signal }
  );

  btnRotateArtwork?.addEventListener(
    "click",
    () => {
      const state = getState();
      state.artRotation = (state.artRotation + 90) % 360;
      OpticalAnalyzer.clearCache();
      onTransformArtwork();
    },
    { signal }
  );

  btnFlipArtwork?.addEventListener(
    "click",
    () => {
      const state = getState();
      state.artFlipH = !state.artFlipH;
      OpticalAnalyzer.clearCache();
      onTransformArtwork();
    },
    { signal }
  );

  btnCompareAll?.addEventListener(
    "click",
    () => {
      const state = getState();
      state.batchQueue.forEach((_, idx) =>
        state.selectedCompareIndices.add(idx)
      );
      syncBatchUI();
      onCompareChanged();
    },
    { signal }
  );

  btnCompareReset?.addEventListener(
    "click",
    () => {
      const state = getState();
      state.selectedCompareIndices.clear();
      syncBatchUI();
      onCompareChanged();
    },
    { signal }
  );

  btnClearSvg?.addEventListener(
    "click",
    () => {
      const state = getState();
      const wasMulti = state.selectedCompareIndices.size >= 2;
      state.batchQueue = [];
      state.batchIndex = 0;
      state.selectedCompareIndices.clear();
      if (fileInput) {
        fileInput.value = "";
      }
      syncBatchUI();
      onBatchChanged(wasMulti);
    },
    { signal }
  );

  const queueReorder = createQueueReorderController(batchItemsList, {
    getState,
    liveRegionEl: queueLiveRegion,
    isRenaming: () => Boolean(cancelActiveRename),
    onReorder: () => {
      syncBatchUI();
      onBatchChanged(false);
    },
  });

  function destroy() {
    cancelActiveRename?.();
    queueReorder.destroy();
    exportSection.destroy();
    ac.abort();
  }

  return {
    appendSvgString,
    handleIncomingFiles,
    switchBatchIndex,
    removeIconFromBatch,
    syncBatchUI,
    syncFitMode,
    syncExportControls,
    triggerFilePicker: () => fileInput?.click(),
    destroy,
  };
}
