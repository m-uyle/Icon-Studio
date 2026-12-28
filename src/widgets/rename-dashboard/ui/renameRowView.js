import { getColoredArtworkMarkup } from "../../../entities/icon/index.js";
import { escapeHtml, stripSvgExtension } from "../../../shared/lib/index.js";
import { renderCheckbox, renderIcon } from "../../../shared/ui/index.js";

const buildPreviewMarkup = (item) => {
  const inner = getColoredArtworkMarkup(item, "theme", "currentColor");
  const viewBox = escapeHtml(item.viewBox || "0 0 24 24");
  return `<svg class="rename-preview-svg" viewBox="${viewBox}" aria-hidden="true">${inner}</svg>`;
};

/**
 * Updates row state classes and status cell HTML (skipping DOM replacement when unchanged).
 */
export const syncRowVisualState = (
  row,
  item,
  { baseline, isIncluded, isManual, isDuplicate }
) => {
  const nextBase = stripSvgExtension(item.name);
  const isModified = nextBase !== baseline;

  row.classList.toggle("is-excluded", !(isIncluded || isManual));
  row.classList.toggle("is-duplicate", isDuplicate);

  const statusCell = row.querySelector(".rename-status-cell");
  if (!statusCell) {
    return;
  }

  let statusKey = "same";
  if (isDuplicate) {
    statusKey = "dup";
  } else if (isManual) {
    statusKey = "manual";
  } else if (isModified) {
    statusKey = "changed";
  }
  const hasRevert = isModified || isManual;
  const sig = `${statusKey}:${hasRevert ? item.name : ""}`;
  if (statusCell.dataset.statusSig === sig) {
    return;
  }
  statusCell.dataset.statusSig = sig;

  let badgeHtml = '<span class="rename-status-unchanged">Same</span>';
  if (isDuplicate) {
    badgeHtml = `<span class="ui-tag rename-tag-danger">${renderIcon("alert")}<span>Duplicate</span></span>`;
  } else if (isManual) {
    badgeHtml = '<span class="ui-tag">Manual</span>';
  } else if (isModified) {
    badgeHtml = '<span class="ui-tag rename-tag-modified">Changed</span>';
  }

  const revertBtn = hasRevert
    ? `<button type="button" class="rename-revert-btn" data-action="revert-row" data-tooltip="Revert &amp; exclude from batch" aria-label="Revert ${escapeHtml(item.name)}">${renderIcon("revert")}</button>`
    : "";
  statusCell.innerHTML = `<div class="rename-status-wrap">${badgeHtml}${revertBtn}</div>`;
};

/**
 * Updates an existing row DOM element in place without rebuilding its SVG preview.
 */
export const updateRowInPlace = (
  row,
  item,
  { index, baseline, isIncluded, isManual, isDuplicate, showDragHandle }
) => {
  const nextBase = stripSvgExtension(item.name);

  const numCell = row.querySelector(".rename-td-num");
  if (numCell) {
    numCell.textContent = String(index).padStart(2, "0");
  }

  const dragCell = row.querySelector(".rename-td-drag");
  if (dragCell) {
    const existingHandle = dragCell.querySelector(".ui-reorder-handle");
    if (showDragHandle && !existingHandle) {
      dragCell.innerHTML = `<button type="button" class="ui-reorder-handle" aria-label="Reorder ${escapeHtml(item.name)}. Drag or press Alt+Up/Down" data-tooltip="Drag to reorder (Alt+↑/↓)">${renderIcon("grip")}</button>`;
    } else if (!showDragHandle && existingHandle) {
      dragCell.innerHTML = "";
    }
  }

  const chk = row.querySelector(".ui-checkbox__input");
  if (chk && chk.checked !== isIncluded) {
    chk.checked = isIncluded;
  }

  const wrap = row.querySelector(".rename-next-field");
  wrap?.classList.toggle("is-invalid", isDuplicate);
  wrap?.classList.toggle("is-manual", isManual);

  const input = row.querySelector(".rename-row-input");
  if (input && document.activeElement !== input && input.value !== nextBase) {
    input.value = nextBase;
  }

  syncRowVisualState(row, item, {
    baseline,
    isIncluded,
    isManual,
    isDuplicate,
  });
};

/**
 * Creates a fresh `<tr>` element for an icon row.
 */
export const createRenameRow = (
  item,
  { index, baseline, isIncluded, isManual, isDuplicate, showDragHandle }
) => {
  const nextBase = stripSvgExtension(item.name);
  const tr = document.createElement("tr");
  tr.className = "ui-reorder-item rename-row";
  tr.dataset.rowId = item.id;

  const checkboxHtml = renderCheckbox({
    id: `renameChk-${item.id}`,
    name: `renameChk-${item.id}`,
    ariaLabel: `Include ${baseline}.svg in batch rename`,
    checked: isIncluded,
    className: "rename-row-checkbox",
  });
  const dragHandleHtml = showDragHandle
    ? `<button type="button" class="ui-reorder-handle" aria-label="Reorder ${escapeHtml(item.name)}. Drag or press Alt+Up/Down" data-tooltip="Drag to reorder (Alt+↑/↓)">${renderIcon("grip")}</button>`
    : "";

  tr.innerHTML = `
    <td class="rename-td-drag">${dragHandleHtml}</td>
    <td class="rename-td-center">${checkboxHtml}</td>
    <td class="rename-td-num tnum">${String(index).padStart(2, "0")}</td>
    <td class="rename-td-preview">
      <div class="rename-preview-box">${buildPreviewMarkup(item)}</div>
    </td>
    <td class="rename-td-orig">
      <span class="rename-orig-name truncate" title="${escapeHtml(baseline)}.svg">${escapeHtml(baseline)}</span>
    </td>
    <td class="rename-td-arrow">${renderIcon("arrowRight")}</td>
    <td class="rename-td-next">
      <div class="ui-field-surface rename-next-field${isDuplicate ? " is-invalid" : ""}${isManual ? " is-manual" : ""}">
        <input
          aria-label="New filename for ${escapeHtml(baseline)}"
          autocomplete="off"
          class="ui-inline-input rename-row-input"
          data-row-id="${escapeHtml(item.id)}"
          id="renameRowInput-${escapeHtml(item.id)}"
          name="renameRowInput-${escapeHtml(item.id)}"
          spellcheck="false"
          type="text"
          value="${escapeHtml(nextBase)}"
        >
        <span class="ui-meta-label ui-ext-suffix" aria-hidden="true">.svg</span>
      </div>
    </td>
    <td class="rename-status-cell"></td>
  `;

  syncRowVisualState(tr, item, {
    baseline,
    isIncluded,
    isManual,
    isDuplicate,
  });
  return tr;
};
