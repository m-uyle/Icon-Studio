import { reorderBatchQueue } from "../../../entities/icon/index.js";
import {
  applyRenamePipeline,
  compileFindPattern,
  DEFAULT_RENAME_RULES,
  findDuplicateBaseNames,
  resolveDuplicateBaseNames,
} from "../../../features/batch-rename/index.js";
import {
  createImeEnterGuard,
  createListReorderController,
  ensureSvgExtension,
  stripSvgExtension,
} from "../../../shared/lib/index.js";
import { createDropdown, setButtonDisabled } from "../../../shared/ui/index.js";
import {
  createInitialOrderComparator,
  sortQueueWithSelection,
} from "../model/renameSession.js";
import { getSortComparator, SORT_OPTIONS } from "../model/renameSort.js";
import {
  createRenameRow,
  syncRowVisualState,
  updateRowInPlace,
} from "./renameRowView.js";

/**
 * Embedded Rename Workspace Widget: Non-destructive session baseline,
 * rule-based rename table, manual per-row overrides, sorting, and conflict badges.
 */
export const initRenameDashboard = (
  rootEl,
  {
    getState,
    onNamesChanged,
    onStatusChanged,
    onLoadSamples,
    onReset,
    showToast,
  } = {}
) => {
  if (!rootEl) {
    return {
      enterSession: () => {},
      leaveSession: () => {},
      applyRules: () => {},
      resetAll: () => {},
      fixDuplicates: () => {},
      syncExternalRename: () => {},
      render: () => {},
      destroy: () => {},
    };
  }

  const ac = new AbortController();
  const { signal } = ac;
  const imeGuard = createImeEnterGuard();

  const emptyBanner = rootEl.querySelector("#renameEmptyBanner");
  const container = rootEl.querySelector("#renameContainer");
  const btnLoadSamples = rootEl.querySelector("#btnRenameLoadSamples");
  const selectionSummary = rootEl.querySelector("#renameSelectionSummary");
  const conflictTag = rootEl.querySelector("#renameConflictTag");
  const headerToggleAll = rootEl.querySelector("#renameHeaderToggleAll");
  const btnSelectAll = rootEl.querySelector("#btnRenameSelectAll");
  const btnSelectNone = rootEl.querySelector("#btnRenameSelectNone");
  const sortDropdownHost = rootEl.querySelector("#renameSortDropdown");
  const btnSortReset = rootEl.querySelector("#btnRenameSortReset");
  const btnReset = rootEl.querySelector("#btnRenameReset");
  const tableBody = rootEl.querySelector("#renameTableBody");
  const liveRegionEl = rootEl.querySelector("#renameLiveRegion");

  const baselineMap = new Map();
  const manualOverrides = new Map();
  const includedIds = new Set();
  let initialOrder = [];
  let isOrderModified = false;
  let sortDir = "custom";
  let currentRules = { ...DEFAULT_RENAME_RULES };
  let sessionActive = false;

  const sortDropdown = createDropdown(sortDropdownHost, {
    options: SORT_OPTIONS,
    value: sortDir,
    ariaLabel: "Sort order",
    menuWidth: 140,
    signal,
    onChange: (nextDir) => {
      sortDir = nextDir;
      const comparator = getSortComparator(nextDir);
      if (comparator && sortQueueInPlace(comparator)) {
        computeAndCommitNames();
        onNamesChanged?.();
        render();
      }
    },
  });

  const syncSortToggleUI = () => {
    sortDropdown.setValue(sortDir);
  };

  const clearSessionState = () => {
    baselineMap.clear();
    manualOverrides.clear();
    includedIds.clear();
    initialOrder = [];
    isOrderModified = false;
    sortDir = "custom";
    syncSortToggleUI();
    currentRules = { ...DEFAULT_RENAME_RULES };
  };

  const ensureBaselineCoverage = () => {
    const { batchQueue } = getState();
    const aliveIds = new Set();
    for (const item of batchQueue) {
      aliveIds.add(item.id);
      if (!baselineMap.has(item.id)) {
        baselineMap.set(item.id, stripSvgExtension(item.name));
        includedIds.add(item.id);
        initialOrder.push(item.id);
      }
    }
    for (const id of baselineMap.keys()) {
      if (!aliveIds.has(id)) {
        baselineMap.delete(id);
        manualOverrides.delete(id);
        includedIds.delete(id);
      }
    }
    initialOrder = initialOrder.filter((id) => aliveIds.has(id));
  };

  const computeAndCommitNames = () => {
    const state = getState();
    const compiled = compileFindPattern(
      currentRules.find,
      currentRules.useRegex,
      currentRules.caseSensitive
    );
    let selectionIdx = 0;
    let changedAny = false;

    for (const item of state.batchQueue) {
      const base = baselineMap.get(item.id) ?? stripSvgExtension(item.name);
      let nextBase = base;

      if (manualOverrides.has(item.id)) {
        nextBase = manualOverrides.get(item.id);
        if (includedIds.has(item.id)) {
          selectionIdx += 1;
        }
      } else if (includedIds.has(item.id)) {
        nextBase = applyRenamePipeline(
          base,
          selectionIdx,
          currentRules,
          compiled
        );
        selectionIdx += 1;
      }

      const nextFilename =
        ensureSvgExtension(nextBase) || ensureSvgExtension(base);
      if (item.name !== nextFilename) {
        item.name = nextFilename;
        changedAny = true;
      }
    }

    if (changedAny) {
      onNamesChanged?.();
    }
  };

  const updateToolbarAndStatus = () => {
    const state = getState();
    const total = state.batchQueue.length;
    const selectedCount = state.batchQueue.filter((item) =>
      includedIds.has(item.id)
    ).length;
    const duplicates = findDuplicateBaseNames(state.batchQueue);

    if (selectionSummary) {
      selectionSummary.textContent = `${selectedCount} / ${total} selected`;
    }
    if (headerToggleAll) {
      headerToggleAll.checked = total > 0 && selectedCount === total;
      headerToggleAll.indeterminate =
        selectedCount > 0 && selectedCount < total;
      headerToggleAll.disabled = total === 0;
    }
    if (conflictTag) {
      const dupCount = duplicates.size;
      conflictTag.textContent =
        dupCount === 1 ? "1 duplicate name" : `${dupCount} duplicate names`;
      conflictTag.classList.toggle("is-hidden", dupCount === 0);
    }
    btnSortReset?.classList.toggle("is-hidden", !isOrderModified);
    setButtonDisabled(btnReset, total === 0);

    onStatusChanged?.({
      duplicateCount: duplicates.size,
      hasItems: total > 0,
    });
    return duplicates;
  };

  const getRowViewState = (item, index, duplicates, showDragHandle) => ({
    index,
    baseline: baselineMap.get(item.id) ?? stripSvgExtension(item.name),
    isIncluded: includedIds.has(item.id),
    isManual: manualOverrides.has(item.id),
    isDuplicate: duplicates.has(stripSvgExtension(item.name).toLowerCase()),
    showDragHandle,
  });

  const canPatchRowsInPlace = (batchQueue) => {
    if (!tableBody) {
      return false;
    }
    const existingRows = tableBody.children;
    if (existingRows.length !== batchQueue.length) {
      return false;
    }
    for (let i = 0; i < batchQueue.length; i += 1) {
      if (existingRows[i].dataset.rowId !== batchQueue[i].id) {
        return false;
      }
    }
    return true;
  };

  const render = () => {
    const state = getState();
    const { batchQueue } = state;
    const hasItems = batchQueue.length > 0;
    emptyBanner?.classList.toggle("is-hidden", hasItems);
    container?.classList.toggle("is-hidden", !hasItems);

    if (!(hasItems && tableBody)) {
      if (tableBody) {
        tableBody.innerHTML = "";
      }
      updateToolbarAndStatus();
      return;
    }

    ensureBaselineCoverage();
    const duplicates = updateToolbarAndStatus();
    const showDragHandle = batchQueue.length >= 2;

    if (canPatchRowsInPlace(batchQueue)) {
      for (let i = 0; i < batchQueue.length; i += 1) {
        const item = batchQueue[i];
        updateRowInPlace(
          tableBody.children[i],
          item,
          getRowViewState(item, i + 1, duplicates, showDragHandle)
        );
      }
      return;
    }

    const activeFocusId =
      document.activeElement?.closest?.("[data-row-id]")?.dataset?.rowId ??
      null;
    const isEditingInput =
      document.activeElement?.classList?.contains("rename-row-input") ?? false;
    const selStart = isEditingInput
      ? document.activeElement.selectionStart
      : null;
    const selEnd = isEditingInput ? document.activeElement.selectionEnd : null;

    const fragment = document.createDocumentFragment();
    let idx = 0;
    for (const item of batchQueue) {
      idx += 1;
      fragment.appendChild(
        createRenameRow(
          item,
          getRowViewState(item, idx, duplicates, showDragHandle)
        )
      );
    }

    tableBody.innerHTML = "";
    tableBody.appendChild(fragment);

    if (activeFocusId && isEditingInput) {
      const nextInput = tableBody.querySelector(
        `.rename-row-input[data-row-id="${CSS.escape(activeFocusId)}"]`
      );
      if (nextInput) {
        nextInput.focus({ preventScroll: true });
        if (selStart !== null && selEnd !== null) {
          nextInput.setSelectionRange(selStart, selEnd);
        }
      }
    }
  };

  const syncOrderModified = () => {
    const { batchQueue } = getState();
    isOrderModified = batchQueue.some(
      (item, idx) => item.id !== initialOrder[idx]
    );
  };

  const sortQueueInPlace = (comparator) => {
    const sorted = sortQueueWithSelection(getState(), comparator);
    if (sorted) {
      syncOrderModified();
    }
    return sorted;
  };

  const reapplyActiveSort = () => {
    const comparator = getSortComparator(sortDir);
    return comparator ? sortQueueInPlace(comparator) : false;
  };

  const updateRowLiveStatusOnly = () => {
    const state = getState();
    const duplicates = updateToolbarAndStatus();
    for (const item of state.batchQueue) {
      const row = tableBody?.querySelector(
        `tr[data-row-id="${CSS.escape(item.id)}"]`
      );
      if (!row) {
        continue;
      }
      const nextBase = stripSvgExtension(item.name);
      const isDuplicate = duplicates.has(nextBase.toLowerCase());
      const isManual = manualOverrides.has(item.id);
      syncRowVisualState(row, item, {
        baseline: baselineMap.get(item.id) ?? nextBase,
        isIncluded: includedIds.has(item.id),
        isManual,
        isDuplicate,
      });
      const wrap = row.querySelector(".rename-next-field");
      wrap?.classList.toggle("is-invalid", isDuplicate);
      wrap?.classList.toggle("is-manual", isManual);
    }
  };

  const setAllIncluded = (shouldInclude) => {
    const { batchQueue } = getState();
    includedIds.clear();
    if (shouldInclude) {
      for (const item of batchQueue) {
        includedIds.add(item.id);
      }
    }
    computeAndCommitNames();
    render();
  };

  tableBody?.addEventListener(
    "change",
    (event) => {
      const input = event.target;
      if (!input?.classList?.contains("ui-checkbox__input")) {
        return;
      }
      const rowId = input.closest("[data-row-id]")?.dataset?.rowId;
      if (!rowId) {
        return;
      }
      if (input.checked) {
        includedIds.add(rowId);
      } else {
        includedIds.delete(rowId);
      }
      computeAndCommitNames();
      render();
    },
    { signal }
  );

  tableBody?.addEventListener(
    "compositionend",
    (event) => {
      if (event.target?.classList?.contains("rename-row-input")) {
        imeGuard.markCompositionEnd(event);
      }
    },
    { signal }
  );

  tableBody?.addEventListener(
    "input",
    (event) => {
      const input = event.target;
      if (!input?.classList?.contains("rename-row-input")) {
        return;
      }
      const rowId = input.dataset.rowId;
      if (!rowId) {
        return;
      }
      const nextRaw = stripSvgExtension(input.value);
      const item = getState().batchQueue.find((entry) => entry.id === rowId);
      if (!item) {
        return;
      }
      if (!nextRaw) {
        updateRowLiveStatusOnly();
        return;
      }
      const filename = ensureSvgExtension(nextRaw);
      if (!filename) {
        return;
      }
      manualOverrides.set(rowId, stripSvgExtension(filename));
      item.name = filename;
      onNamesChanged?.();
      updateRowLiveStatusOnly();
    },
    { signal }
  );

  tableBody?.addEventListener(
    "keydown",
    (event) => {
      const input = event.target;
      if (!input?.classList?.contains("rename-row-input")) {
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (imeGuard.isComposingEnter(event)) {
          return;
        }
        input.blur();
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const rowId = input.dataset.rowId;
        const item = getState().batchQueue.find((entry) => entry.id === rowId);
        if (item) {
          input.value = stripSvgExtension(item.name);
        }
        input.blur();
      }
    },
    { signal }
  );

  tableBody?.addEventListener(
    "focusout",
    (event) => {
      const input = event.target;
      if (!input?.classList?.contains("rename-row-input")) {
        return;
      }
      // Skip validation toast when focus moves straight to the row's Revert button.
      if (event.relatedTarget?.closest?.('[data-action="revert-row"]')) {
        return;
      }
      const rowId = input.dataset.rowId;
      const item = getState().batchQueue.find((entry) => entry.id === rowId);
      if (!item) {
        return;
      }
      const sanitized = ensureSvgExtension(input.value);
      if (!sanitized) {
        input.value = stripSvgExtension(item.name);
        showToast?.("Name cannot be empty");
        return;
      }
      const cleanBase = stripSvgExtension(sanitized);
      if (input.value !== cleanBase) {
        input.value = cleanBase;
      }
      item.name = sanitized;
      manualOverrides.set(rowId, cleanBase);
      const resorted = reapplyActiveSort();
      onNamesChanged?.();
      if (resorted) {
        render();
      } else {
        updateRowLiveStatusOnly();
      }
    },
    { signal }
  );

  tableBody?.addEventListener(
    "click",
    (event) => {
      const btn = event.target.closest?.('[data-action="revert-row"]');
      if (!btn) {
        return;
      }
      const rowId = btn.closest("[data-row-id]")?.dataset?.rowId;
      if (!rowId) {
        return;
      }
      manualOverrides.delete(rowId);
      const baseline = baselineMap.get(rowId);
      const item = getState().batchQueue.find((entry) => entry.id === rowId);
      if (item && baseline) {
        item.name = ensureSvgExtension(baseline);
      }
      includedIds.delete(rowId);
      reapplyActiveSort();
      onNamesChanged?.();
      render();
    },
    { signal }
  );

  headerToggleAll?.addEventListener(
    "change",
    (event) => setAllIncluded(event.target.checked),
    { signal }
  );
  btnSelectAll?.addEventListener("click", () => setAllIncluded(true), {
    signal,
  });
  btnSelectNone?.addEventListener("click", () => setAllIncluded(false), {
    signal,
  });
  btnSortReset?.addEventListener(
    "click",
    () => {
      sortDir = "custom";
      syncSortToggleUI();
      if (sortQueueInPlace(createInitialOrderComparator(initialOrder))) {
        computeAndCommitNames();
        onNamesChanged?.();
        render();
      }
    },
    { signal }
  );
  btnReset?.addEventListener("click", () => onReset?.(), { signal });
  btnLoadSamples?.addEventListener("click", () => onLoadSamples?.(), {
    signal,
  });

  const enterSession = () => {
    sessionActive = true;
    clearSessionState();
    for (const item of getState().batchQueue) {
      baselineMap.set(item.id, stripSvgExtension(item.name));
      includedIds.add(item.id);
      initialOrder.push(item.id);
    }
    render();
  };

  const leaveSession = () => {
    sessionActive = false;
    clearSessionState();
  };

  const applyRules = (nextRules) => {
    currentRules = { ...DEFAULT_RENAME_RULES, ...nextRules };
    if (!sessionActive) {
      return;
    }
    ensureBaselineCoverage();
    computeAndCommitNames();
    reapplyActiveSort();
    render();
  };

  const resetAll = () => {
    const state = getState();
    manualOverrides.clear();
    currentRules = { ...DEFAULT_RENAME_RULES };
    includedIds.clear();

    for (const item of state.batchQueue) {
      const baseline = baselineMap.get(item.id);
      if (baseline) {
        item.name = ensureSvgExtension(baseline);
      }
      includedIds.add(item.id);
    }
    if (isOrderModified) {
      sortQueueWithSelection(state, createInitialOrderComparator(initialOrder));
      isOrderModified = false;
      sortDir = "custom";
      syncSortToggleUI();
    }
    onNamesChanged?.();
    render();
    showToast?.("Names reset to session baseline");
  };

  const fixDuplicates = () => {
    const state = getState();
    const updates = resolveDuplicateBaseNames(state.batchQueue);
    if (updates.size === 0) {
      return;
    }
    for (const item of state.batchQueue) {
      const nextBase = updates.get(item.id);
      if (nextBase) {
        manualOverrides.set(item.id, nextBase);
        item.name = ensureSvgExtension(nextBase);
      }
    }
    onNamesChanged?.();
    render();
    showToast?.(
      `Resolved ${updates.size} duplicate${updates.size > 1 ? "s" : ""}`
    );
  };

  const syncExternalRename = (itemId, nextFilename) => {
    if (!sessionActive) {
      return;
    }
    const cleanBase = stripSvgExtension(nextFilename);
    if (!cleanBase) {
      return;
    }
    manualOverrides.set(itemId, cleanBase);
    reapplyActiveSort();
    render();
  };

  const rowReorder = createListReorderController(tableBody, {
    itemSelector: ".rename-row",
    handleSelector: ".ui-reorder-handle",
    scrollContainerEl: rootEl,
    liveRegionEl,
    getItemLabel: (idx) => getState().batchQueue[idx]?.name ?? "Icon",
    onMove: (fromIdx, toIdx) => {
      if (!reorderBatchQueue(getState(), fromIdx, toIdx)) {
        return;
      }
      sortDir = "custom";
      syncSortToggleUI();
      syncOrderModified();
      computeAndCommitNames();
      onNamesChanged?.();
      render();
    },
  });

  const destroy = () => {
    sortDropdown.destroy();
    rowReorder.destroy();
    ac.abort();
  };

  return {
    enterSession,
    leaveSession,
    applyRules,
    resetAll,
    fixDuplicates,
    syncExternalRename,
    render,
    destroy,
  };
};
