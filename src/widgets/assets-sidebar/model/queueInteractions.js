import { reorderBatchQueue } from "../../../entities/icon/index.js";
import {
  createImeEnterGuard,
  createListReorderController,
  ensureSvgExtension,
  stripSvgExtension,
} from "../../../shared/lib/index.js";

/**
 * Activates inline base-name editing (`.svg` extension fixed) inside a queue row.
 */
export const startInlineRename = (
  itemEl,
  { item, allItems, onCommit, onCancel, showToast }
) => {
  if (!itemEl || itemEl.classList.contains("is-renaming")) {
    return () => {};
  }

  const nameEl = itemEl.querySelector(".batch-item__name");
  if (!nameEl) {
    return () => {};
  }

  const originalBase = stripSvgExtension(item.name);
  const imeGuard = createImeEnterGuard();

  itemEl.classList.add("is-renaming");

  const editorWrap = document.createElement("span");
  editorWrap.className = "ui-lead batch-item__rename-wrap";

  const input = document.createElement("input");
  input.type = "text";
  input.id = "inlineRenameInput";
  input.name = "inlineRenameInput";
  input.className = "ui-inline-input";
  input.value = originalBase;
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", `Rename ${item.name}`);

  const extEl = document.createElement("span");
  extEl.className = "ui-meta-label ui-ext-suffix";
  extEl.setAttribute("aria-hidden", "true");
  extEl.textContent = ".svg";

  editorWrap.append(input, extEl);
  nameEl.classList.add("is-hidden");
  nameEl.after(editorWrap);

  let settled = false;

  const cleanup = () => {
    editorWrap.remove();
    nameEl.classList.remove("is-hidden");
    itemEl.classList.remove("is-renaming");
  };

  const finishCancel = () => {
    if (settled) {
      return;
    }
    settled = true;
    cleanup();
    onCancel?.();
  };

  const finishCommit = () => {
    if (settled) {
      return;
    }
    settled = true;

    const nextFilename = ensureSvgExtension(input.value);
    cleanup();

    if (!nextFilename) {
      showToast?.("Name cannot be empty");
      onCancel?.();
      return;
    }

    const nextLower = nextFilename.toLowerCase();
    const hasDuplicate = allItems.some(
      (entry) => entry.id !== item.id && entry.name.toLowerCase() === nextLower
    );
    if (hasDuplicate) {
      showToast?.(`Duplicate name: ${nextFilename}`);
    }

    if (nextFilename === item.name) {
      onCancel?.();
    } else {
      onCommit?.(nextFilename);
    }
  };

  input.addEventListener("click", (event) => event.stopPropagation());
  input.addEventListener("dblclick", (event) => event.stopPropagation());
  input.addEventListener("pointerdown", (event) => event.stopPropagation());
  input.addEventListener("compositionend", (event) =>
    imeGuard.markCompositionEnd(event)
  );
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      if (imeGuard.isComposingEnter(event)) {
        return;
      }
      finishCommit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      finishCancel();
    }
  });
  input.addEventListener("blur", finishCommit, { once: true });

  input.focus();
  input.select();

  return finishCancel;
};

/**
 * Wires the shared list reorder controller to `state.batchQueue`.
 */
export const createQueueReorderController = (
  listEl,
  { getState, onReorder, liveRegionEl, isRenaming }
) =>
  createListReorderController(listEl, {
    itemSelector: ".batch-item",
    handleSelector: ".ui-reorder-handle",
    liveRegionEl,
    isDisabled: isRenaming,
    getItemLabel: (idx) => getState().batchQueue[idx]?.name ?? "Icon",
    onMove: (fromIdx, toIdx) => {
      if (reorderBatchQueue(getState(), fromIdx, toIdx)) {
        onReorder?.();
      }
    },
  });
