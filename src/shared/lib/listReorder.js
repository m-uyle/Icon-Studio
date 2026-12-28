/**
 * Shared single-axis DOM list reordering controller:
 * pointer capture, single pointerId tracking, layout midpoint drop index,
 * CSS-var drop marker, edge auto-scroll, `moveBefore()` with fallback,
 * FLIP animations (`prefers-reduced-motion`), Escape cancel, and Alt+Arrow keys.
 */

const EDGE_SCROLL_MAX_PX_PER_SEC = 520;
const ANNOUNCE_DELAY_MS = 120;
const FLIP_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

const moveDomNode = (container, item, referenceNode) => {
  if (
    "moveBefore" in Element.prototype &&
    typeof container.moveBefore === "function"
  ) {
    container.moveBefore(item, referenceNode);
    return;
  }
  if (referenceNode) {
    referenceNode.before(item);
  } else {
    container.append(item);
  }
};

const recordRects = (elements) => {
  const map = new Map();
  for (const el of elements) {
    map.set(el, el.getBoundingClientRect());
  }
  return map;
};

const animateFlip = (prevRects, duration = 180) => {
  if (prefersReducedMotion()) {
    return;
  }
  for (const [el, prev] of prevRects) {
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
      continue;
    }
    el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
      duration,
      easing: FLIP_EASING,
    });
  }
};

const computeDropIndex = (containerEl, items, clientY) => {
  const rect = containerEl.getBoundingClientRect();
  const clampedY = Math.max(rect.top, Math.min(rect.bottom, clientY));
  const pointerInContainer =
    clampedY - rect.top - containerEl.clientTop + containerEl.scrollTop;

  for (let i = 0; i < items.length; i += 1) {
    const el = items[i];
    const mid = el.offsetTop + el.offsetHeight / 2;
    if (pointerInContainer < mid) {
      return i;
    }
  }
  return items.length;
};

export const createListReorderController = (
  listEl,
  {
    itemSelector,
    handleSelector,
    scrollContainerEl = listEl,
    liveRegionEl = null,
    isDisabled = () => false,
    getItemLabel = (_idx) => "Item",
    onMove,
  }
) => {
  if (!listEl) {
    return { destroy: () => {} };
  }

  const ac = new AbortController();
  const { signal } = ac;

  let activeDrag = null;
  let scrollRafId = 0;
  let lastFrameTime = 0;
  let announceTimer = 0;

  const announce = (message) => {
    if (!liveRegionEl) {
      return;
    }
    window.clearTimeout(announceTimer);
    liveRegionEl.textContent = "";
    announceTimer = window.setTimeout(() => {
      liveRegionEl.textContent = message;
    }, ANNOUNCE_DELAY_MS);
  };

  const getItems = () => Array.from(listEl.querySelectorAll(itemSelector));

  const clearDropMarker = () => {
    delete listEl.dataset.drop;
    listEl.style.removeProperty("--drop-x");
    listEl.style.removeProperty("--drop-y");
    listEl.style.removeProperty("--drop-w");
    listEl.style.removeProperty("--drop-h");
  };

  const updateDropMarker = (items, draggedItem, targetIdx) => {
    const currentIdx = items.indexOf(draggedItem);
    if (
      targetIdx === -1 ||
      targetIdx === currentIdx ||
      targetIdx === currentIdx + 1
    ) {
      clearDropMarker();
      return;
    }

    const listRect = listEl.getBoundingClientRect();
    let markerY = listRect.top;

    if (targetIdx === 0) {
      markerY = items[0].getBoundingClientRect().top;
    } else if (targetIdx >= items.length) {
      markerY = items.at(-1).getBoundingClientRect().bottom;
    } else {
      const prevRect = items[targetIdx - 1].getBoundingClientRect();
      const nextRect = items[targetIdx].getBoundingClientRect();
      markerY = (prevRect.bottom + nextRect.top) / 2;
    }

    listEl.dataset.drop = "true";
    listEl.style.setProperty("--drop-x", `${listRect.left}px`);
    listEl.style.setProperty("--drop-y", `${markerY}px`);
    listEl.style.setProperty("--drop-w", `${listRect.width}px`);
    listEl.style.setProperty("--drop-h", "2px");
  };

  const updateDraggedItemOffset = () => {
    if (!activeDrag) {
      return;
    }
    const scrollDelta = scrollContainerEl.scrollTop - activeDrag.startScrollTop;
    const offsetY =
      activeDrag.lastClientY - activeDrag.startClientY + scrollDelta;
    activeDrag.item.style.setProperty("--drag-y", `${offsetY}px`);
  };

  const stopAutoScroll = () => {
    if (scrollRafId) {
      cancelAnimationFrame(scrollRafId);
      scrollRafId = 0;
    }
  };

  const runAutoScroll = (now) => {
    if (!activeDrag) {
      scrollRafId = 0;
      return;
    }
    const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0;
    lastFrameTime = now;

    const scrollRect = scrollContainerEl.getBoundingClientRect();
    const zone = Math.min(activeDrag.item.offsetHeight, scrollRect.height / 3);

    let speed = 0;
    const distTop = activeDrag.lastClientY - scrollRect.top;
    const distBottom = scrollRect.bottom - activeDrag.lastClientY;

    if (distTop < zone) {
      const factor = Math.min(1.5, (zone - distTop) / Math.max(1, zone));
      speed = -EDGE_SCROLL_MAX_PX_PER_SEC * factor;
    } else if (distBottom < zone) {
      const factor = Math.min(1.5, (zone - distBottom) / Math.max(1, zone));
      speed = EDGE_SCROLL_MAX_PX_PER_SEC * factor;
    }

    if (speed !== 0 && dt > 0) {
      const prevTop = scrollContainerEl.scrollTop;
      scrollContainerEl.scrollTop += speed * dt;
      if (scrollContainerEl.scrollTop !== prevTop) {
        updateDraggedItemOffset();
        const items = getItems();
        activeDrag.targetIdx = computeDropIndex(
          listEl,
          items,
          activeDrag.lastClientY
        );
        updateDropMarker(items, activeDrag.item, activeDrag.targetIdx);
      }
    }

    scrollRafId = requestAnimationFrame(runAutoScroll);
  };

  const finishDrag = (commit) => {
    if (!activeDrag) {
      return;
    }
    const drag = activeDrag;
    activeDrag = null;
    stopAutoScroll();
    clearDropMarker();

    document.documentElement.classList.remove("is-queue-dragging");
    const releasedRect = drag.item.getBoundingClientRect();
    drag.item.classList.remove("is-dragging");
    drag.item.style.removeProperty("--drag-y");

    try {
      if (drag.handle.hasPointerCapture(drag.pointerId)) {
        drag.handle.releasePointerCapture(drag.pointerId);
      }
    } catch {
      // Capture may already be released
    }

    if (!commit) {
      if (!prefersReducedMotion()) {
        const finalRect = drag.item.getBoundingClientRect();
        drag.item.animate(
          [
            { translate: `0 ${releasedRect.top - finalRect.top}px` },
            { translate: "0 0" },
          ],
          { duration: 160, easing: FLIP_EASING }
        );
      }
      announce("Reorder cancelled");
      return;
    }

    const items = getItems();
    const fromIdx = items.indexOf(drag.item);
    let toIdx = drag.targetIdx;
    if (toIdx > fromIdx) {
      toIdx -= 1;
    }

    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) {
      return;
    }

    const prevRects = recordRects(items);
    const refNode =
      drag.targetIdx < items.length ? items[drag.targetIdx] : null;
    const movedLabel = getItemLabel(fromIdx);
    moveDomNode(listEl, drag.item, refNode);
    prevRects.set(drag.item, releasedRect);
    drag.item.scrollIntoView({ block: "nearest", inline: "nearest" });
    onMove?.(fromIdx, toIdx);
    animateFlip(prevRects);
    announce(`Moved ${movedLabel} to position ${toIdx + 1}`);
  };

  listEl.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || activeDrag || isDisabled()) {
        return;
      }
      const handle = event.target.closest?.(handleSelector);
      if (!handle) {
        return;
      }
      const item = handle.closest(itemSelector);
      if (!item || getItems().length < 2) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      handle.focus({ preventScroll: true });

      activeDrag = {
        pointerId: event.pointerId,
        handle,
        item,
        startClientY: event.clientY,
        lastClientY: event.clientY,
        startScrollTop: scrollContainerEl.scrollTop,
        targetIdx: getItems().indexOf(item),
      };

      item.classList.add("is-dragging");
      document.documentElement.classList.add("is-queue-dragging");
      handle.setPointerCapture(event.pointerId);
      lastFrameTime = 0;
      scrollRafId = requestAnimationFrame(runAutoScroll);
    },
    { signal }
  );

  document.addEventListener(
    "pointermove",
    (event) => {
      if (!activeDrag || event.pointerId !== activeDrag.pointerId) {
        return;
      }
      activeDrag.lastClientY = event.clientY;
      updateDraggedItemOffset();
      const items = getItems();
      activeDrag.targetIdx = computeDropIndex(listEl, items, event.clientY);
      updateDropMarker(items, activeDrag.item, activeDrag.targetIdx);
    },
    { signal }
  );

  document.addEventListener(
    "pointerup",
    (event) => {
      if (activeDrag && event.pointerId === activeDrag.pointerId) {
        finishDrag(true);
      }
    },
    { signal }
  );

  document.addEventListener(
    "pointercancel",
    (event) => {
      if (activeDrag && event.pointerId === activeDrag.pointerId) {
        finishDrag(false);
      }
    },
    { signal }
  );

  listEl.addEventListener(
    "lostpointercapture",
    (event) => {
      if (activeDrag && event.pointerId === activeDrag.pointerId) {
        finishDrag(false);
      }
    },
    { signal }
  );

  window.addEventListener(
    "keydown",
    (event) => {
      if (activeDrag && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        finishDrag(false);
      }
    },
    { signal }
  );

  listEl.addEventListener(
    "keydown",
    (event) => {
      if (
        !event.altKey ||
        (event.key !== "ArrowUp" && event.key !== "ArrowDown")
      ) {
        return;
      }
      const handle = event.target.closest?.(handleSelector);
      if (!handle) {
        return;
      }
      const item = handle.closest(itemSelector);
      const items = getItems();
      const fromIdx = items.indexOf(item);
      if (fromIdx === -1) {
        return;
      }

      const delta = event.key === "ArrowUp" ? -1 : 1;
      const toIdx = fromIdx + delta;
      if (toIdx < 0 || toIdx >= items.length) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const prevRects = recordRects(items);
      const movedLabel = getItemLabel(fromIdx);
      onMove?.(fromIdx, toIdx);

      const nextItem = getItems()[toIdx];
      if (nextItem) {
        nextItem.scrollIntoView({ block: "nearest", inline: "nearest" });
        nextItem.querySelector(handleSelector)?.focus({ preventScroll: true });
      }
      animateFlip(prevRects);
      announce(`Moved ${movedLabel} to position ${toIdx + 1}`);
    },
    { signal }
  );

  return {
    destroy: () => {
      stopAutoScroll();
      window.clearTimeout(announceTimer);
      if (activeDrag) {
        finishDrag(false);
      }
      ac.abort();
    },
  };
};
